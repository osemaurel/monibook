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
  add column classified_at timestamptz;

create index ads_watch_idx on public.ads (source, market, kind) where relevant is not false and not stopped;
create index ads_niche_idx on public.ads (niche_id) where niche_id is not null;
create index ads_unsorted_idx on public.ads (first_collected_at) where classified_at is null;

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
