-- Dictation: the creator speaks instead of typing, in the forms. The recording is turned into text
-- by the dictation Edge Function and forgotten; only the moment of each dictation is kept, for two
-- days, to bound how much one account can dictate (30 an hour, 150 a day). Free, no credits.

create table private.dictations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index dictations_user_time on private.dictations (user_id, created_at desc);

-- Checks access (a blocked account has none) and counts the dictation against the quota.
-- Answers 'ok', 'access_denied' or 'quota_exceeded'. Called by the Edge Function only.
create function public.claim_dictation(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_access boolean;
begin
  select p.has_access and p.blocked_at is null into v_access from public.profiles p where p.id = p_user_id;
  if v_access is not true then
    return 'access_denied';
  end if;

  -- Two dictations sent at once are counted one after the other, so neither slips past the quota.
  perform pg_advisory_xact_lock(hashtextextended('dictation:' || p_user_id::text, 0));

  delete from private.dictations where user_id = p_user_id and created_at < now() - interval '2 days';
  if (select count(*) from private.dictations
      where user_id = p_user_id and created_at > now() - interval '1 hour') >= 30
    or (select count(*) from private.dictations
      where user_id = p_user_id and created_at > now() - interval '1 day') >= 150 then
    return 'quota_exceeded';
  end if;

  insert into private.dictations (user_id) values (p_user_id);
  return 'ok';
end;
$$;

revoke execute on function public.claim_dictation(uuid) from public, anon, authenticated;
grant execute on function public.claim_dictation(uuid) to service_role;
