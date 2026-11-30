-- The video module runs on its own worker, media-run: its jobs wait on renders and providers and come
-- back often; they never hold up the other generations. Each kind is routed to one worker.

create function private.job_worker(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind in ('video_script', 'video_motion', 'video_avatar', 'avatar_create', 'voice_clone') then 'media-run'
    else 'job-run'
  end;
$$;

drop function public.claim_jobs(integer);

create function public.claim_jobs(p_limit integer, p_worker text default 'job-run')
returns setof public.jobs
language sql
security definer
set search_path = ''
as $$
  update public.jobs j
  set status = 'running',
      attempts = case when j.continuation then j.attempts else j.attempts + 1 end,
      progress = case when j.continuation then j.progress else 0 end,
      step = case when j.continuation then j.step else null end,
      continuation = false,
      started_at = coalesce(j.started_at, now()),
      heartbeat_at = now()
  from (
    select q.id
    from public.jobs q
    where q.status = 'queued'
      and q.run_after <= now()
      and (q.continuation or q.attempts < q.max_attempts)
      and private.job_worker(q.kind) = p_worker
    order by q.run_after, q.created_at
    limit least(greatest(p_limit, 1), 20)
    for update skip locked
  ) claimed
  where j.id = claimed.id
  returning j.*;
$$;

revoke execute on function public.claim_jobs(integer, text) from public, anon, authenticated;
grant execute on function public.claim_jobs(integer, text) to service_role;

-- Calls each worker only when it has something to do. media-run sits next to job-run.
create or replace function private.dispatch_job_runner()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
  v_worker text;
begin
  select s.decrypted_secret into v_url
  from vault.decrypted_secrets s where s.name = 'job_runner_url';

  select s.decrypted_secret into v_secret
  from vault.decrypted_secrets s where s.name = 'job_runner_secret';

  for v_worker in
    select distinct private.job_worker(j.kind)
    from public.jobs j
    where (j.status = 'queued' and j.run_after <= now())
       or (j.status = 'running' and j.heartbeat_at < now() - private.job_stale_after())
  loop
    if v_url is null or v_secret is null then
      raise warning 'job runner is not configured (vault secrets job_runner_url / job_runner_secret)';
      return;
    end if;

    perform net.http_post(
      url := regexp_replace(v_url, '/job-run/?$', '/' || v_worker),
      body := '{}'::jsonb,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-job-runner-secret', v_secret
      ),
      timeout_milliseconds := 5000
    );
  end loop;
end;
$$;

revoke execute on function private.dispatch_job_runner() from public;
