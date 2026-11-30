-- Videos: motion design rendered by our own animated templates (standard) and avatar videos made by
-- the video service (premium). Both run as jobs; a video is never lost when the browser is closed.

-- 1. Assets that exist before their file ---------------------------------------------------
-- A long generation gets its asset row first, with the reference of the render stored on it as
-- soon as it exists: a closed browser or a restarted worker resumes the same render instead of
-- losing it. The row is completed on the server, in the same transaction as the debit.

create type public.asset_status as enum ('pending', 'ready', 'failed');

alter table public.assets add column status public.asset_status not null default 'ready';

create unique index assets_one_pending_per_job on public.assets (job_id) where status = 'pending';

-- Returns the pending asset of the job, created on the first call (idempotent across retries).
create function public.begin_job_asset(
  p_job_id uuid,
  p_attempt integer,
  p_kind public.asset_kind,
  p_title text,
  p_storage_path text,
  p_content jsonb default '{}'::jsonb
)
returns public.assets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.jobs;
  v_asset public.assets;
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found or v_job.status <> 'running' or v_job.attempts <> p_attempt then
    raise exception 'job_not_active';
  end if;

  select * into v_asset from public.assets where job_id = p_job_id and status = 'pending';
  if found then
    return v_asset;
  end if;

  insert into public.assets (user_id, project_id, job_id, kind, title, storage_path, content, status)
  values (v_job.user_id, v_job.project_id, v_job.id, p_kind, p_title, p_storage_path,
          coalesce(p_content, '{}'::jsonb), 'pending')
  returning * into v_asset;
  return v_asset;
end;
$$;

-- Records what the server learned meanwhile (render reference, voice durations) on the pending asset.
create function public.set_job_asset_content(p_job_id uuid, p_attempt integer, p_content jsonb)
returns public.assets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset public.assets;
begin
  perform 1 from public.jobs where id = p_job_id and status = 'running' and attempts = p_attempt;
  if not found then
    raise exception 'job_not_active';
  end if;
  if jsonb_typeof(p_content) <> 'object' then
    raise exception 'invalid_content';
  end if;

  update public.assets
  set content = coalesce(content, '{}'::jsonb) || p_content
  where job_id = p_job_id and status = 'pending'
  returning * into v_asset;

  if not found then
    raise exception 'asset_not_found';
  end if;
  return v_asset;
end;
$$;

-- complete_job also completes the pending asset an element names by its id ("id"), with its file.
create or replace function public.complete_job(
  p_job_id uuid,
  p_attempt integer,
  p_output jsonb,
  p_assets jsonb default '[]'::jsonb
)
returns public.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.jobs;
  v_expected integer;
  v_completed integer;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if not found then
    raise exception 'job_not_found';
  end if;

  if v_job.status <> 'running' or v_job.attempts <> p_attempt then
    raise exception 'job_not_active';
  end if;

  if jsonb_typeof(coalesce(p_assets, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_assets';
  end if;

  update public.jobs
  set status = 'done',
      progress = 100,
      step = null,
      heartbeat_at = null,
      output = p_output,
      finished_at = now()
  where id = p_job_id
  returning * into v_job;

  select count(*) into v_expected
  from jsonb_array_elements(coalesce(p_assets, '[]'::jsonb)) a
  where a ? 'id';

  update public.assets t
  set status = 'ready',
      title = coalesce(a ->> 'title', t.title),
      storage_path = coalesce(a ->> 'storage_path', t.storage_path),
      mime_type = a ->> 'mime_type',
      size_bytes = (a ->> 'size_bytes')::bigint,
      content = coalesce(t.content, '{}'::jsonb) || coalesce(a -> 'content', '{}'::jsonb)
  from jsonb_array_elements(coalesce(p_assets, '[]'::jsonb)) a
  where a ? 'id'
    and t.id = (a ->> 'id')::uuid
    and t.job_id = v_job.id
    and t.status = 'pending';
  get diagnostics v_completed = row_count;

  if v_completed <> v_expected then
    raise exception 'asset_not_pending';
  end if;

  insert into public.assets (user_id, project_id, job_id, kind, title, storage_path, mime_type, size_bytes, content)
  select v_job.user_id, v_job.project_id, v_job.id,
         (a ->> 'kind')::public.asset_kind,
         a ->> 'title',
         a ->> 'storage_path',
         a ->> 'mime_type',
         (a ->> 'size_bytes')::bigint,
         a -> 'content'
  from jsonb_array_elements(coalesce(p_assets, '[]'::jsonb)) a
  where not (a ? 'id');

  insert into public.credit_transactions (user_id, kind, amount, job_id)
  values
    (v_job.user_id, 'release', v_job.credits_reserved, v_job.id),
    (v_job.user_id, 'debit', -v_job.credits_reserved, v_job.id);

  insert into public.audit_log (user_id, action, entity_type, entity_id, details)
  values (v_job.user_id, 'credits.debited', 'job', v_job.id,
          jsonb_build_object('amount', v_job.credits_reserved, 'kind', v_job.kind,
                             'attempts', v_job.attempts));

  return v_job;
end;
$$;

-- The final failure also closes the pending asset: nothing is shown as being made any more.
create or replace function private.release_failed_job(p_job_id uuid, p_error_code text, p_error_message text)
returns public.jobs
language plpgsql
set search_path = ''
as $$
declare
  v_job public.jobs;
begin
  update public.jobs
  set status = 'failed',
      error_code = p_error_code,
      error_message = p_error_message,
      step = null,
      heartbeat_at = null,
      finished_at = now()
  where id = p_job_id
  returning * into v_job;

  update public.assets set status = 'failed' where job_id = p_job_id and status = 'pending';

  insert into public.credit_transactions (user_id, kind, amount, job_id)
  values (v_job.user_id, 'release', v_job.credits_reserved, v_job.id);

  insert into public.audit_log (user_id, action, entity_type, entity_id, details)
  values (v_job.user_id, 'credits.released', 'job', v_job.id,
          jsonb_build_object('amount', v_job.credits_reserved, 'kind', v_job.kind,
                             'error_code', p_error_code, 'attempts', v_job.attempts));

  return v_job;
end;
$$;

-- A job waiting for a render comes back later instead of right away (at most 10 minutes).
drop function public.yield_job(uuid, integer);

create function public.yield_job(p_job_id uuid, p_attempt integer, p_delay_seconds integer default 0)
returns public.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.jobs;
begin
  update public.jobs
  set status = 'queued',
      continuation = true,
      run_after = now() + make_interval(secs => least(greatest(coalesce(p_delay_seconds, 0), 0), 600)),
      heartbeat_at = null
  where id = p_job_id
    and status = 'running'
    and attempts = p_attempt
  returning * into v_job;

  if not found then
    raise exception 'job_not_active';
  end if;
  return v_job;
end;
$$;

revoke execute on function public.begin_job_asset(uuid, integer, public.asset_kind, text, text, jsonb)
  from public, anon, authenticated;
revoke execute on function public.set_job_asset_content(uuid, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.yield_job(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.begin_job_asset(uuid, integer, public.asset_kind, text, text, jsonb) to service_role;
grant execute on function public.set_job_asset_content(uuid, integer, jsonb) to service_role;
grant execute on function public.yield_job(uuid, integer, integer) to service_role;

-- 2. Video scripts ---------------------------------------------------------------------------
-- Written from the validated summary of the project's ebook, then edited by the creator. One per
-- project: each scene has its on-screen text and what the voice says.

create function private.valid_video_scenes(p_scenes jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_typeof(p_scenes), '') = 'array'
     and jsonb_array_length(p_scenes) between 2 and 10
     and not exists (
       select 1
       from jsonb_array_elements(p_scenes) s
       where coalesce(jsonb_typeof(s), '') <> 'object'
          or coalesce(jsonb_typeof(s -> 'on_screen'), '') <> 'string'
          or coalesce(jsonb_typeof(s -> 'voiceover'), '') <> 'string'
          or char_length(btrim(s ->> 'on_screen')) not between 1 and 90
          or char_length(btrim(s ->> 'voiceover')) not between 1 and 500
     )
     -- About 80 seconds of speech: a video stays under 90 seconds.
     and (select sum(char_length(btrim(s ->> 'voiceover'))) from jsonb_array_elements(p_scenes) s) <= 1200;
$$;

create table public.video_scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  project_id uuid not null unique,
  -- Generation the script comes from.
  job_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  scenes jsonb not null check (private.valid_video_scenes(scenes)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id),
  foreign key (job_id, project_id) references public.jobs (id, project_id)
);

create trigger video_scripts_set_updated_at
  before update on public.video_scripts
  for each row execute function public.set_updated_at();

alter table public.video_scripts enable row level security;

create policy video_scripts_select_own on public.video_scripts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy video_scripts_update_own on public.video_scripts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select public.has_access()));

revoke all on table public.video_scripts from anon, authenticated, service_role;
grant select, update (title, scenes) on table public.video_scripts to authenticated;
grant select, insert, update, delete on table public.video_scripts to service_role;

-- 3. The creator's own avatars and voices ---------------------------------------------------
-- Made by a job from a photo or a voice sample; the reference at the service stays on the server.

create table public.video_avatars (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  photo_path text not null check (photo_path like user_id::text || '/%'),
  ref text not null check (char_length(ref) between 1 and 300),
  job_id uuid unique references public.jobs (id),
  created_at timestamptz not null default now()
);

create table public.voice_clones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  sample_path text not null check (sample_path like user_id::text || '/%'),
  ref text not null check (char_length(ref) between 1 and 300),
  job_id uuid unique references public.jobs (id),
  created_at timestamptz not null default now()
);

create index video_avatars_user_idx on public.video_avatars (user_id, created_at desc);
create index voice_clones_user_idx on public.voice_clones (user_id, created_at desc);

alter table public.video_avatars enable row level security;
alter table public.voice_clones enable row level security;

create policy video_avatars_select_own on public.video_avatars
  for select to authenticated using (user_id = (select auth.uid()));
create policy video_avatars_delete_own on public.video_avatars
  for delete to authenticated using (user_id = (select auth.uid()));
create policy voice_clones_select_own on public.voice_clones
  for select to authenticated using (user_id = (select auth.uid()));
create policy voice_clones_delete_own on public.voice_clones
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.video_avatars from anon, authenticated, service_role;
revoke all on table public.voice_clones from anon, authenticated, service_role;
grant select (id, user_id, name, photo_path, created_at), delete on table public.video_avatars to authenticated;
grant select (id, user_id, name, sample_path, created_at), delete on table public.voice_clones to authenticated;
grant select, insert, update, delete on table public.video_avatars to service_role;
grant select, insert, update, delete on table public.voice_clones to service_role;

-- 4. Files the creator sends for videos: a photo for an avatar, a voice sample -------------
create policy assets_objects_insert_own_video_source on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'assets'
    and array_length(storage.foldername(name), 1) = 4
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[3] = 'videos'
    and (storage.foldername(name))[4] = 'sources'
    and lower(storage.extension(name)) in ('webp', 'jpg', 'jpeg', 'png', 'webm', 'ogg', 'mp3', 'm4a', 'wav')
    and (select public.has_access())
    and exists (
      select 1
      from public.projects p
      where p.id::text = (storage.foldername(objects.name))[2]
        and p.user_id = (select auth.uid())
        and p.deleted_at is null
    )
  );

-- 5. Prices (credits): motion design costs us almost nothing; avatars are premium.
update public.settings
set value = value || '{
  "video_script": 1,
  "video_motion": 4,
  "video_avatar": 40,
  "avatar_create": 10,
  "voice_clone": 10
}'::jsonb
where key = 'credit_costs';
