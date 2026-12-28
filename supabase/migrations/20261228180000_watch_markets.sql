-- Veille and niches, separated.
--
-- The watch (« Veille ») collects the ads of digital products and SaaS with target keywords chosen per
-- market: the sales platforms creators sell on (their shops' addresses), and the words of SaaS offers.
-- Each collected ad is then sorted by the text service: is it really a digital product or a SaaS, which
-- niche, which kind of product, which price. Niches are computed from those ads, then validated by an
-- admin before they are published.
--
-- Markets are groups of countries: fr_africa (Afrique francophone), en_africa (Afrique anglophone),
-- international.

-- 1. Target keywords ------------------------------------------------------------------------------

-- A keyword is searched in the whole library ('ALL') unless a country is set; its market and kind
-- (digital products or SaaS) are given to the ads it finds.
alter table public.ad_watch_keywords drop constraint ad_watch_keywords_country_check;
alter table public.ad_watch_keywords
  add constraint ad_watch_keywords_country_check check (country ~ '^([A-Z]{2}|ALL)$'),
  add column market text check (market in ('fr_africa', 'en_africa', 'international')),
  add column kind text not null default 'digital' check (kind in ('digital', 'saas'));

grant insert (market, kind) on table public.ad_watch_keywords to authenticated;

-- Niches no longer register their own keywords: they come from the ads.
drop trigger if exists niches_watch_keywords on public.niches;

-- The old keywords of the hand-made niches brought anything but digital products.
update public.ad_watch_keywords set active = false where market is null;

insert into public.ad_watch_keywords (keyword, country, market, kind) values
  ('mychariow', 'ALL', 'fr_africa', 'digital'),
  ('chariow', 'ALL', 'fr_africa', 'digital'),
  ('mymaketou', 'ALL', 'fr_africa', 'digital'),
  ('maketou', 'ALL', 'fr_africa', 'digital'),
  ('selar', 'ALL', 'en_africa', 'digital'),
  ('mainstack', 'ALL', 'en_africa', 'digital'),
  ('gumroad', 'ALL', 'international', 'digital'),
  ('stan.store', 'ALL', 'international', 'digital'),
  ('payhip', 'ALL', 'international', 'digital'),
  ('systeme.io', 'ALL', 'international', 'digital'),
  ('hotmart', 'ALL', 'international', 'digital'),
  ('kajabi', 'ALL', 'international', 'digital'),
  ('essai gratuit', 'ALL', 'international', 'saas'),
  ('free trial', 'ALL', 'international', 'saas'),
  ('sans carte bancaire', 'ALL', 'international', 'saas'),
  ('no credit card', 'ALL', 'international', 'saas')
on conflict do nothing;

-- 2. Ads ------------------------------------------------------------------------------------------

alter table public.ads
  add column market text check (market in ('fr_africa', 'en_africa', 'international')),
  add column kind text check (kind in ('digital', 'saas')),
  -- Written by the sorting step. relevant: null = not sorted yet, false = not a digital product nor a
  -- SaaS (hidden from the watch).
  add column relevant boolean,
  add column niche_id uuid references public.niches (id) on delete set null,
  add column product_type text
    check (product_type in ('ebook', 'formation', 'coaching', 'template', 'logiciel', 'abonnement', 'autre')),
  -- Only a price the ad states in FCFA; never a converted or guessed one.
  add column price_fcfa integer check (price_fcfa between 0 and 100000000),
  add column classified_at timestamptz,
  -- Tries of the sorting step; an ad is left aside after 3.
  add column sort_attempts smallint not null default 0;

create index ads_watch_idx on public.ads (source, market, kind) where relevant is not false and not stopped;
create index ads_niche_idx on public.ads (niche_id) where niche_id is not null;
-- Ads of the old niche keywords have no market: they are not part of the watch and are never sorted.
create index ads_unsorted_idx on public.ads (source, first_collected_at)
  where classified_at is null and market is not null and sort_attempts < 3;
create index ads_watch_active_idx on public.ads (niche_id, last_seen_active_at) where relevant;

-- One more try spent on these ads (the sorting answer left them out, or did not fit).
create function public.ads_sort_failed(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.ads set sort_attempts = sort_attempts + 1 where id = any (p_ids)
$$;

revoke execute on function public.ads_sort_failed(uuid[]) from public, anon, authenticated;
grant execute on function public.ads_sort_failed(uuid[]) to service_role;

-- The view lists the new columns (a view keeps the columns it had when it was created).
drop view public.ad_overview;
create view public.ad_overview
with (security_invoker = true)
as
select
  a.*,
  case when a.started_on is not null and a.last_shown_on is not null
    then (a.last_shown_on - a.started_on) + 1
  end as duration_days
from public.ads a;

revoke all on table public.ad_overview from anon, authenticated, service_role;
grant select on table public.ad_overview to authenticated, service_role;

-- 3. Niches ---------------------------------------------------------------------------------------

alter table public.niches
  -- Market the niche was found in; `market` stays the country its search trends are measured in.
  add column market_group text check (market_group in ('fr_africa', 'en_africa', 'international')),
  -- Measured on the ads of the niche: advertisers, ads, durable ads, new ads, product types, prices.
  add column watch_signal jsonb,
  -- An admin turned a proposed niche down: it is not proposed again.
  add column dismissed_at timestamptz;

create index niches_market_group_idx on public.niches (market_group, score desc) where published;
-- The sorting step finds a niche by its name within its market.
create unique index niches_group_name_unique on public.niches (market_group, lower(btrim(name)))
  where market_group is not null;

-- An admin publishes a proposed niche, or turns it down.
grant update (dismissed_at) on table public.niches to authenticated;
-- A niche turned down is never shown: publishing it again goes through « Remettre à valider ».
alter table public.niches
  add constraint niches_dismissed_unpublished check (dismissed_at is null or not published);

-- The hand-made niches are replaced by the niches of the watch.
update public.niches set published = false where market_group is null;

-- Changing the searches of a niche clears its trends and score until the next run; its ads still count.
create or replace function private.reset_niche_measures()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.keywords is distinct from old.keywords or new.market is distinct from old.market then
    new.ads_signal := null;
    new.trends_signal := null;
    new.trends_checked_at := null;
    new.score := null;
    new.score_reasons := '[]'::jsonb;
    new.missing_sources := array['trends'];
    new.scored_at := null;
  end if;
  return new;
end;
$$;

-- What each target keyword brings: ads found, ads kept by the sorting (source in use only).
create function public.admin_watch_keyword_stats()
returns table (keyword text, ads bigint, kept bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  return query
  select k.word, count(*), count(*) filter (where a.relevant)
  from public.ads a
  cross join lateral unnest(a.keywords) as k(word)
  where a.market is not null
    and a.source = (select c.current_source from public.market_watch_config c where c.id)
  group by k.word;
end;
$$;

revoke execute on function public.admin_watch_keyword_stats() from public, anon;
grant execute on function public.admin_watch_keyword_stats() to authenticated;

-- 4. Runs and scheduling ------------------------------------------------------------------------

alter table public.ad_collection_runs
  add column ads_sorted integer not null default 0,
  add column niches_proposed integer not null default 0;

-- The text service could not sort (no key, quota spent): no sorting before then.
alter table public.market_watch_config add column sort_paused_until timestamptz;

-- About 1 500 requests a month on the ads source: each keyword twice a week on 2 pages (about
-- 500 requests), searches of the niches weekly; looking every stored ad up again is off (one request
-- per ad). All three stay adjustable in /admin.
update public.market_watch_config
set collect_every_hours = 48, max_pages_per_keyword = 2, recheck_batch = 0
where id;

-- A worker is woken only for work it will do: the run's own conditions, mirrored.
create or replace function private.dispatch_market_watch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_config public.market_watch_config;
  v_source_ok boolean;
  v_url text;
  v_secret text;
begin
  select * into v_config from public.market_watch_config where id;
  if not found or not v_config.enabled then
    return;
  end if;
  if v_config.lease_until is not null and v_config.lease_until > now() then
    return;
  end if;
  -- The source refused more requests (quota spent): nothing that asks it before the pause ends,
  -- unless an admin asked for a run.
  v_source_ok := v_config.run_requested_at is not null
    or v_config.source_paused_until is null or v_config.source_paused_until <= now();

  if v_config.run_requested_at is null
     -- keywords to collect
     and not (v_source_ok and exists (
       select 1 from public.ad_watch_keywords k
       where k.active
         and (k.last_collected_at is null
              or k.last_collected_at < now() - make_interval(hours => v_config.collect_every_hours)
              or k.last_source is distinct from v_config.current_source)
     ))
     -- stored ads to look up again (off unless the admin sets a batch)
     and not (v_source_ok and v_config.recheck_batch > 0 and exists (
       select 1 from public.ads a
       where not a.stopped
         and a.last_checked_at < now() - make_interval(hours => v_config.recheck_after_hours)
         and (v_config.current_source is null or a.source = v_config.current_source)
     ))
     -- searches of the niches that have enough ads
     and not (v_source_ok and exists (
       select 1 from public.niches n
       where n.market_group is not null and n.dismissed_at is null
         and coalesce((n.watch_signal ->> 'ads')::integer, 0) >= 3
         and (n.trends_checked_at is null
              or n.trends_checked_at < now() - make_interval(hours => v_config.trends_every_hours)
              or (n.trends_signal ->> 'source') is distinct from v_config.current_source)
     ))
     -- ads to sort
     and not ((v_config.sort_paused_until is null or v_config.sort_paused_until <= now()) and exists (
       select 1 from public.ads a
       where a.classified_at is null and a.market is not null and a.sort_attempts < 3
         and (v_config.current_source is null or a.source = v_config.current_source)
     ))
     -- niches measured more than a day ago
     and not exists (
       select 1 from public.niches n
       where n.market_group is not null and n.dismissed_at is null
         and (n.scored_at is null or n.scored_at < now() - interval '24 hours')
     ) then
    return;
  end if;

  select regexp_replace(s.decrypted_secret, '/job-run/?$', '/market-watch') into v_url
  from vault.decrypted_secrets s where s.name = 'job_runner_url';
  select s.decrypted_secret into v_secret
  from vault.decrypted_secrets s where s.name = 'job_runner_secret';
  if v_url is null or v_secret is null then
    raise warning 'market watch is not configured (vault secrets job_runner_url / job_runner_secret)';
    return;
  end if;

  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-runner-secret', v_secret),
    timeout_milliseconds := 5000
  );
end;
$$;

revoke execute on function private.dispatch_market_watch() from public;
