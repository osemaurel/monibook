-- The data of one source never counts for another: demonstration ads never feed a real score,
-- and the screens only list the ads of the source in use.

-- Source of the last collection of a keyword: a keyword collected by another source is due again,
-- and its ads only count for the source that collected them.
alter table public.ad_watch_keywords add column last_source text;

-- Source used by the latest market-watch run. Neutral keys of our own ('ad_library', 'simulation'),
-- never the name of a provider.
alter table public.market_watch_config add column current_source text;

create function public.current_ad_source()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select c.current_source
  from public.market_watch_config c
  where (select public.has_access()) or (select public.is_admin());
$$;

revoke execute on function public.current_ad_source() from public, anon;
grant execute on function public.current_ad_source() to authenticated, service_role;

-- The scheduler only wakes the worker for work of the source in use: stale demonstration ads do
-- not trigger empty runs once the real source is plugged in.
create or replace function private.dispatch_market_watch()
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
       where not a.stopped
         and a.last_checked_at < now() - make_interval(hours => v_config.recheck_after_hours)
         and (v_config.current_source is null or a.source = v_config.current_source)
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
