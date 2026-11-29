-- Phase 5: market watch (collected ads, niches) and on-demand ad analysis.

-- Admins ----------------------------------------------------------------------

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Collection settings, piloted from the admin -----------------------------------

create table public.market_watch_config (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  -- A keyword is collected again once this many hours have passed.
  collect_every_hours integer not null default 24 check (collect_every_hours between 1 and 720),
  -- Bounds of one collection of one keyword.
  max_ads_per_keyword integer not null default 50 check (max_ads_per_keyword between 10 and 500),
  max_pages_per_keyword integer not null default 3 check (max_pages_per_keyword between 1 and 20),
  -- Stored ads not seen running for this long are looked up again (reconciliation).
  recheck_after_hours integer not null default 72 check (recheck_after_hours between 6 and 720),
  recheck_batch integer not null default 20 check (recheck_batch between 0 and 200),
  -- An ad that ran at least this many days counts as long-running.
  long_running_days integer not null default 30 check (long_running_days between 7 and 365),
  -- Videos larger than this are not copied; their preview image always is.
  video_max_mb integer not null default 25 check (video_max_mb between 0 and 200),
  -- Search trends of a niche are refreshed after this many hours.
  trends_every_hours integer not null default 168 check (trends_every_hours between 24 and 2160),
  -- Set by « Lancer maintenant » in the admin; cleared once everything was processed.
  run_requested_at timestamptz,
  -- Only one market-watch worker at a time.
  lease_until timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.market_watch_config default values;

create trigger market_watch_config_set_updated_at
  before update on public.market_watch_config
  for each row execute function public.set_updated_at();

alter table public.market_watch_config enable row level security;

create policy market_watch_config_admin_select on public.market_watch_config
  for select to authenticated using ((select public.is_admin()));
create policy market_watch_config_admin_update on public.market_watch_config
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on table public.market_watch_config from anon, authenticated, service_role;
grant select,
      update (enabled, collect_every_hours, max_ads_per_keyword, max_pages_per_keyword, recheck_after_hours,
              recheck_batch, long_running_days, video_max_mb, trends_every_hours)
  on table public.market_watch_config to authenticated;
grant select, update on table public.market_watch_config to service_role;

-- Niches (curated in the admin, enriched by the market watch) ---------------------

create table public.niches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text check (char_length(btrim(description)) between 1 and 2000),
  -- Market the niche targets (ISO country code). Trends are always asked for this market.
  market text not null check (market ~ '^[A-Z]{2}$'),
  language text not null default 'fr' check (language in ('fr', 'en')),
  keywords text[] not null check (cardinality(keywords) between 1 and 5 and private.texts_within(keywords, 80)),
  audience text check (char_length(btrim(audience)) between 1 and 500),
  angle text check (char_length(btrim(angle)) between 1 and 500),
  promise text check (char_length(btrim(promise)) between 1 and 300),
  price_min_fcfa integer check (price_min_fcfa between 0 and 100000000),
  price_max_fcfa integer check (price_max_fcfa between 0 and 100000000),
  published boolean not null default false,
  -- Written by the market watch only. Null means the source was never measured.
  ads_signal jsonb,
  trends_signal jsonb,
  trends_checked_at timestamptz,
  -- Null when a source is missing: the screens then show « à analyser », never a guessed number.
  score integer check (score between 0 and 100),
  score_reasons jsonb not null default '[]'::jsonb check (jsonb_typeof(score_reasons) = 'array'),
  missing_sources text[] not null default '{}',
  scored_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (price_min_fcfa is null or price_max_fcfa is null or price_min_fcfa <= price_max_fcfa)
);

create trigger niches_set_updated_at
  before update on public.niches
  for each row execute function public.set_updated_at();

alter table public.niches enable row level security;

create policy niches_select on public.niches
  for select to authenticated
  using ((published and (select public.has_access())) or (select public.is_admin()));
create policy niches_admin_insert on public.niches
  for insert to authenticated with check ((select public.is_admin()));
create policy niches_admin_update on public.niches
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy niches_admin_delete on public.niches
  for delete to authenticated using ((select public.is_admin()));

revoke all on table public.niches from anon, authenticated, service_role;
grant select, delete,
      insert (name, description, market, language, keywords, audience, angle, promise, price_min_fcfa,
              price_max_fcfa, published),
      update (name, description, market, language, keywords, audience, angle, promise, price_min_fcfa,
              price_max_fcfa, published)
  on table public.niches to authenticated;
grant select, insert, update, delete on table public.niches to service_role;

-- A project can be started from a niche.
alter table public.projects add column niche_id uuid references public.niches (id) on delete set null;
grant insert (niche_id) on table public.projects to authenticated;

-- Keywords watched in the ad library ------------------------------------------------

create table public.ad_watch_keywords (
  id uuid primary key default gen_random_uuid(),
  keyword text not null check (char_length(btrim(keyword)) between 2 and 80),
  country text not null check (country ~ '^[A-Z]{2}$'),
  active boolean not null default true,
  -- Set when the keyword was registered by a niche of the catalogue.
  niche_id uuid references public.niches (id) on delete set null,
  last_collected_at timestamptz,
  last_result_count integer,
  last_error text,
  created_at timestamptz not null default now()
);

create unique index ad_watch_keywords_unique on public.ad_watch_keywords (lower(btrim(keyword)), country);

alter table public.ad_watch_keywords enable row level security;

create policy ad_watch_keywords_admin_all on public.ad_watch_keywords
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on table public.ad_watch_keywords from anon, authenticated, service_role;
grant select, delete, insert (keyword, country, active), update (active)
  on table public.ad_watch_keywords to authenticated;
grant select, insert, update, delete on table public.ad_watch_keywords to service_role;

-- The keywords of a niche are watched in its market, without asking twice.
create function private.watch_niche_keywords()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ad_watch_keywords (keyword, country, niche_id)
  select btrim(k), new.market, new.id
  from unnest(new.keywords) as k
  on conflict (lower(btrim(keyword)), country) do nothing;
  return new;
end;
$$;

revoke execute on function private.watch_niche_keywords() from public;

create trigger niches_watch_keywords
  after insert or update of keywords, market on public.niches
  for each row execute function private.watch_niche_keywords();

-- Collected ads ------------------------------------------------------------------------

create type public.ad_media as enum ('image', 'video', 'carousel', 'text');

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  -- Deduplication key: the source's own reference of the ad.
  source text not null check (source ~ '^[a-z][a-z0-9_]{1,40}$'),
  source_ref text not null check (char_length(source_ref) between 1 and 200),
  advertiser_name text not null check (char_length(advertiser_name) between 1 and 300),
  advertiser_ref text,
  body text,
  title text,
  cta_text text,
  landing_url text,
  -- Public page of the ad, when the source has one.
  source_url text,
  platforms text[] not null default '{}',
  media public.ad_media not null default 'text',
  variants integer check (variants >= 1),
  -- First day of delivery and last day of delivery reported by the source.
  started_on date,
  last_shown_on date,
  -- Set when a collection saw the ad running; the screens say « vue active le … », never « active ».
  last_seen_active_at timestamptz,
  -- The source reported that the ad no longer runs.
  stopped boolean not null default false,
  country text check (country ~ '^[A-Z]{2}$'),
  keywords text[] not null default '{}',
  -- Copies in the ad-creatives bucket: [{kind, path, bytes}]. Source links expire, copies do not.
  creatives jsonb not null default '[]'::jsonb check (jsonb_typeof(creatives) = 'array'),
  creatives_status text not null default 'pending'
    check (creatives_status in ('pending', 'copied', 'partial', 'failed', 'none')),
  first_collected_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  unique (source, source_ref),
  check (last_shown_on is null or started_on is null or last_shown_on >= started_on)
);

create index ads_country_idx on public.ads (country, last_shown_on desc);
create index ads_keywords_idx on public.ads using gin (keywords);
create index ads_recheck_idx on public.ads (last_checked_at) where not stopped;

alter table public.ads enable row level security;

create policy ads_select_with_access on public.ads
  for select to authenticated using ((select public.has_access()));

revoke all on table public.ads from anon, authenticated, service_role;
grant select on table public.ads to authenticated;
grant select, insert, update on table public.ads to service_role;

-- Duration counted from the first to the last day of delivery reported by the source,
-- never up to today.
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

-- Collection runs, for the admin -------------------------------------------------------

create table public.ad_collection_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  trigger text not null check (trigger in ('schedule', 'admin')),
  -- Adapter used; the admin only says whether the data is real or a demonstration.
  source text not null,
  status text not null default 'running' check (status in ('running', 'done', 'partial', 'failed')),
  keywords_collected integer not null default 0,
  ads_new integer not null default 0,
  ads_updated integer not null default 0,
  ads_rechecked integer not null default 0,
  creatives_copied integer not null default 0,
  creatives_failed integer not null default 0,
  niches_refreshed integer not null default 0,
  error_message text
);

create index ad_collection_runs_started_idx on public.ad_collection_runs (started_at desc);

alter table public.ad_collection_runs enable row level security;

create policy ad_collection_runs_admin_select on public.ad_collection_runs
  for select to authenticated using ((select public.is_admin()));

revoke all on table public.ad_collection_runs from anon, authenticated, service_role;
grant select on table public.ad_collection_runs to authenticated;
grant select, insert, update on table public.ad_collection_runs to service_role;

-- On-demand analyses ----------------------------------------------------------------------

create table public.ad_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  project_id uuid not null,
  job_id uuid not null unique,
  source_kind text not null check (source_kind in ('link', 'upload', 'stored')),
  ad_id uuid references public.ads (id) on delete set null,
  source_url text,
  -- The creative sent to the model: bucket and path of the stored copy.
  creative_bucket text check (creative_bucket in ('assets', 'ad-creatives')),
  creative_path text,
  advertiser_name text,
  started_on date,
  last_shown_on date,
  stopped boolean,
  last_seen_active_at timestamptz,
  duration_days integer check (duration_days >= 1),
  report jsonb not null,
  created_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id),
  foreign key (job_id, project_id) references public.jobs (id, project_id)
);

create index ad_analyses_project_idx on public.ad_analyses (project_id, created_at desc);

alter table public.ad_analyses enable row level security;

create policy ad_analyses_select_own on public.ad_analyses
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.ad_analyses from anon, authenticated, service_role;
grant select on table public.ad_analyses to authenticated;
grant select, insert, update on table public.ad_analyses to service_role;

-- Storage ---------------------------------------------------------------------------------

insert into storage.buckets (id, name, public) values ('ad-creatives', 'ad-creatives', false);

-- Copies of collected creatives, written by the server, readable by members with access.
create policy ad_creatives_select_with_access on storage.objects
  for select to authenticated
  using (bucket_id = 'ad-creatives' and (select public.has_access()));

-- Screenshots to analyse, uploaded by the owner to {user_id}/{project_id}/competition/uploads/{file}.
create policy assets_objects_insert_own_competition_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'assets'
    and array_length(storage.foldername(name), 1) = 4
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[3] = 'competition'
    and (storage.foldername(name))[4] = 'uploads'
    and lower(storage.extension(name)) in ('webp', 'jpg', 'jpeg', 'png')
    and (select public.has_access())
    and exists (
      select 1
      from public.projects p
      where p.id::text = (storage.foldername(objects.name))[2]
        and p.user_id = (select auth.uid())
        and p.deleted_at is null
    )
  );

-- Scheduling --------------------------------------------------------------------------------

-- Calls market-watch only when something is due. Its URL sits next to job-run's.
create function private.dispatch_market_watch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_config public.market_watch_config;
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
  if v_config.run_requested_at is null
     and not exists (
       select 1 from public.ad_watch_keywords k
       where k.active
         and (k.last_collected_at is null
              or k.last_collected_at < now() - make_interval(hours => v_config.collect_every_hours))
     )
     and not exists (
       select 1 from public.ads a
       where not a.stopped and a.last_checked_at < now() - make_interval(hours => v_config.recheck_after_hours)
     )
     and not exists (
       select 1 from public.niches n
       where n.trends_checked_at is null
          or n.trends_checked_at < now() - make_interval(hours => v_config.trends_every_hours)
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

select cron.schedule('market-watch-dispatch', '*/15 * * * *', 'select private.dispatch_market_watch()');

-- « Lancer maintenant » in the admin: everything active is collected, without waiting.
create function public.request_market_watch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  update public.market_watch_config set run_requested_at = now() where id;
  perform private.dispatch_market_watch();
end;
$$;

revoke execute on function public.request_market_watch() from public, anon;
grant execute on function public.request_market_watch() to authenticated;

-- One worker at a time: market-watch takes a lease, hands it back when done.
create function public.claim_market_watch(p_seconds integer)
returns boolean
language sql
security definer
set search_path = ''
as $$
  update public.market_watch_config
  set lease_until = now() + make_interval(secs => p_seconds)
  where id and (lease_until is null or lease_until <= now())
  returning true
$$;

create function public.release_market_watch(p_all_done boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.market_watch_config
  set lease_until = null,
      run_requested_at = case when p_all_done then null else run_requested_at end
  where id
$$;

create function public.kick_market_watch()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.dispatch_market_watch();
$$;

revoke execute on function public.claim_market_watch(integer) from public, anon, authenticated;
revoke execute on function public.release_market_watch(boolean) from public, anon, authenticated;
revoke execute on function public.kick_market_watch() from public, anon, authenticated;
grant execute on function public.claim_market_watch(integer) to service_role;
grant execute on function public.release_market_watch(boolean) to service_role;
grant execute on function public.kick_market_watch() to service_role;

-- Price of an analysis (credits).
update public.settings
set value = value || '{"ad_analysis": 3}'::jsonb
where key = 'credit_costs';
