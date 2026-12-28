-- When the ad source refuses more requests (quota spent, too many calls), the collection waits
-- instead of asking again every quarter of an hour: market-watch records the end of the pause, the
-- scheduler does not wake a worker before it. An admin's « run now » still goes through.

alter table public.market_watch_config add column source_paused_until timestamptz;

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
  -- The source refused more requests (quota spent): no worker before the pause ends, unless an
  -- admin asked for a run.
  if v_config.source_paused_until is not null and v_config.source_paused_until > now()
     and v_config.run_requested_at is null then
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
