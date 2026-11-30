-- Phase 7: administration, payments, support, notifications, e-mails and monitoring.

-- 1. Blocked accounts --------------------------------------------------------------------------
-- A blocked account loses access at once (has_access() and create_job), whatever it paid, and can
-- no longer sign in. Unblocking restores what it had.

alter table public.profiles
  add column blocked_at timestamptz,
  add column blocked_reason text check (blocked_reason is null or char_length(btrim(blocked_reason)) between 3 and 500);

create or replace function public.has_access()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select p.has_access and p.blocked_at is null from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

-- 2. Modules that can be switched off ----------------------------------------------------------

create function private.job_module(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind like 'ebook\_%' then 'ebook'
    when p_kind = 'ad_visuals' then 'visuals'
    when p_kind like 'copy\_%' then 'copy'
    when p_kind = 'ad_analysis' then 'competition'
    when p_kind in ('video_script', 'video_motion', 'video_avatar', 'avatar_create', 'voice_clone') then 'videos'
  end;
$$;

create or replace function public.create_job(
  p_user_id uuid,
  p_project_id uuid,
  p_kind text,
  p_input jsonb default '{}'::jsonb
)
returns public.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_has_access boolean;
  v_cost integer;
  v_available bigint;
  v_job public.jobs;
begin
  -- Serializes credit reservations per user.
  select p.has_access and p.blocked_at is null into v_has_access
  from public.profiles p
  where p.id = p_user_id
  for update;

  if not found then
    raise exception 'profile_not_found';
  end if;

  if not v_has_access then
    raise exception 'access_denied';
  end if;

  if coalesce((select (s.value ->> private.job_module(p_kind))::boolean
               from public.settings s where s.key = 'modules'), true) is false then
    raise exception 'module_disabled';
  end if;

  perform 1 from public.projects
  where id = p_project_id and user_id = p_user_id and deleted_at is null;
  if not found then
    raise exception 'project_not_found';
  end if;

  select (s.value ->> p_kind)::numeric::integer into v_cost
  from public.settings s
  where s.key = 'credit_costs';

  if v_cost is null then
    raise exception 'unknown_job_kind';
  end if;

  select coalesce(sum(t.amount), 0) into v_available
  from public.credit_transactions t
  where t.user_id = p_user_id;

  if v_available < v_cost then
    raise exception 'insufficient_credits';
  end if;

  insert into public.jobs (user_id, project_id, kind, credits_reserved, input)
  values (p_user_id, p_project_id, p_kind, v_cost, coalesce(p_input, '{}'::jsonb))
  returning * into v_job;

  insert into public.credit_transactions (user_id, kind, amount, job_id)
  values (p_user_id, 'reservation', -v_cost, v_job.id);

  insert into public.audit_log (actor_id, user_id, action, entity_type, entity_id, details)
  values (p_user_id, p_user_id, 'credits.reserved', 'job', v_job.id,
          jsonb_build_object('amount', v_cost, 'kind', p_kind));

  return v_job;
end;
$$;

-- 3. Settings edited from the back-office ------------------------------------------------------

-- Adapters each service offers; kept equal to the code's registries by a test.
create function private.provider_catalog()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select '{
    "text": ["simulation"],
    "image": ["simulation"],
    "video": ["simulation"],
    "voice": ["simulation"],
    "ads": ["simulation", "searchapi"],
    "payment": ["saspay"],
    "email": ["resend"]
  }'::jsonb;
$$;

create function private.valid_offers(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
    and p ->> 'currency' in ('XOF', 'XAF')
    and jsonb_typeof(p -> 'access') = 'object'
    and jsonb_typeof(p -> 'access' -> 'price_fcfa') = 'number'
    and (p -> 'access' ->> 'price_fcfa')::numeric between 100 and 10000000
    and (p -> 'access' ->> 'price_fcfa')::numeric = floor((p -> 'access' ->> 'price_fcfa')::numeric)
    and jsonb_typeof(p -> 'access' -> 'credits') = 'number'
    and (p -> 'access' ->> 'credits')::numeric between 0 and 100000
    and (p -> 'access' ->> 'credits')::numeric = floor((p -> 'access' ->> 'credits')::numeric)
    and jsonb_typeof(p -> 'packs') = 'array'
    and jsonb_array_length(p -> 'packs') <= 6
    and not exists (
      select 1 from jsonb_array_elements(p -> 'packs') k
      where coalesce(k ->> 'id', '') !~ '^[a-z0-9-]{1,30}$'
         or char_length(btrim(coalesce(k ->> 'label', ''))) not between 1 and 40
         or jsonb_typeof(k -> 'credits') <> 'number'
         or (k ->> 'credits')::numeric not between 1 and 100000
         or (k ->> 'credits')::numeric <> floor((k ->> 'credits')::numeric)
         or jsonb_typeof(k -> 'price_fcfa') <> 'number'
         or (k ->> 'price_fcfa')::numeric not between 100 and 10000000
         or (k ->> 'price_fcfa')::numeric <> floor((k ->> 'price_fcfa')::numeric)
    )
    and (select count(distinct k ->> 'id') = count(*) from jsonb_array_elements(p -> 'packs') k);
$$;

create function private.valid_legal(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
    and not exists (
      select 1 from jsonb_each(p) e
      where e.key not in ('company', 'legal_form', 'address', 'registration', 'tax_id', 'director', 'email', 'phone', 'host')
         or jsonb_typeof(e.value) <> 'string'
         or char_length(e.value #>> '{}') > 300
    );
$$;

create function private.valid_modules(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
    and not exists (
      select 1 from jsonb_each(p) e
      where e.key not in ('ebook', 'visuals', 'videos', 'copy', 'competition', 'niches')
         or jsonb_typeof(e.value) <> 'boolean'
    );
$$;

-- Payment and e-mail providers sit in their own key: the generation workers read "providers" with a
-- closed list of services.
alter table public.settings add constraint settings_channels_shape check (
  key <> 'channels'
  or (
    jsonb_typeof(value) = 'object'
    and not jsonb_path_exists(value, '$.keyvalue() ? (!(@.key like_regex "^(payment|email)$") || @.value.type() != "string")')
  )
);
alter table public.settings add constraint settings_offers_shape check (key <> 'offers' or private.valid_offers(value));
alter table public.settings add constraint settings_legal_shape check (key <> 'legal' or private.valid_legal(value));
alter table public.settings add constraint settings_modules_shape check (key <> 'modules' or private.valid_modules(value));

insert into public.settings (key, value, is_public)
values ('modules', '{"ebook": true, "visuals": true, "videos": true, "copy": true, "competition": true, "niches": true}', true)
on conflict (key) do nothing;

-- Visitors (landing, prices, legal pages) read the public settings too.
create policy settings_select_public_anon on public.settings for select to anon using (is_public);
grant select on table public.settings to anon;

-- The only way the back-office changes settings: admins only, checked, audited by the settings trigger.
create function public.admin_update_setting(p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if p_key not in ('credit_costs', 'offers', 'modules', 'providers', 'channels', 'legal') then
    raise exception 'invalid_setting';
  end if;
  if p_key in ('providers', 'channels') and exists (
    select 1 from jsonb_each_text(p_value) e
    where not coalesce(private.provider_catalog() -> e.key ? e.value, false)
  ) then
    raise exception 'unknown_provider';
  end if;

  insert into public.settings (key, value, is_public)
  values (p_key, p_value, p_key not in ('providers', 'channels'))
  on conflict (key) do update set value = excluded.value;
  return p_value;
exception
  when check_violation then
    raise exception 'invalid_setting';
end;
$$;

create function public.admin_provider_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  return jsonb_build_object(
    'catalog', private.provider_catalog(),
    'active', coalesce((select value from public.settings where key = 'providers'), '{}'::jsonb)
           || coalesce((select value from public.settings where key = 'channels'), '{}'::jsonb)
  );
end;
$$;

-- 4. Credit ledger: purchases and manual adjustments ------------------------------------------

alter table public.credit_transactions
  add column payment_id uuid,
  add column idempotency_key uuid;

create unique index credit_transactions_payment_key on public.credit_transactions (payment_id) where payment_id is not null;
create unique index credit_transactions_idempotency_key on public.credit_transactions (idempotency_key) where idempotency_key is not null;

alter table public.credit_transactions drop constraint credit_transactions_kind_shape;
alter table public.credit_transactions add constraint credit_transactions_kind_shape check (
  (kind = 'grant' and amount > 0 and job_id is null and payment_id is null)
  or (kind = 'reservation' and amount < 0 and job_id is not null and payment_id is null)
  or (kind = 'release' and amount > 0 and job_id is not null and payment_id is null)
  or (kind = 'debit' and amount < 0 and job_id is not null and payment_id is null)
  or (kind = 'purchase' and amount > 0 and job_id is null and payment_id is not null)
  or (kind = 'adjustment' and amount <> 0 and job_id is null and payment_id is null and idempotency_key is not null)
);

-- 5. Users, seen and managed by admins ---------------------------------------------------------

create function public.admin_list_users(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid,
  email text,
  display_name text,
  has_access boolean,
  blocked_at timestamptz,
  blocked_reason text,
  is_admin boolean,
  available bigint,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  total bigint
)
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
  select p.id, u.email::text, p.display_name, p.has_access, p.blocked_at, p.blocked_reason,
         exists (select 1 from public.admins a where a.user_id = p.id),
         coalesce((select sum(t.amount) from public.credit_transactions t where t.user_id = p.id), 0)::bigint,
         p.created_at, u.last_sign_in_at,
         count(*) over ()
  from public.profiles p
  join auth.users u on u.id = p.id
  where p_search is null or btrim(p_search) = ''
     or u.email ilike '%' || btrim(p_search) || '%'
     or p.display_name ilike '%' || btrim(p_search) || '%'
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create function private.require_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_reason is null or char_length(btrim(p_reason)) < 5 or char_length(p_reason) > 500 then
    raise exception 'reason_required';
  end if;
  return btrim(p_reason);
end;
$$;

-- Admins can neither block themselves nor another admin.
create function public.admin_set_blocked(p_user_id uuid, p_blocked boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := private.require_reason(p_reason);
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if p_user_id = auth.uid() or exists (select 1 from public.admins a where a.user_id = p_user_id) then
    raise exception 'cannot_block_admin';
  end if;

  update public.profiles
  set blocked_at = case when p_blocked then coalesce(blocked_at, now()) end,
      blocked_reason = case when p_blocked then v_reason end
  where id = p_user_id;
  if not found then
    raise exception 'profile_not_found';
  end if;

  -- No new session either; tokens already issued stop working at their next check (has_access()).
  update auth.users set banned_until = case when p_blocked then 'infinity'::timestamptz end where id = p_user_id;

  insert into public.audit_log (actor_id, user_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_user_id, case when p_blocked then 'account.blocked' else 'account.unblocked' end,
          'profile', p_user_id, jsonb_build_object('reason', v_reason));
end;
$$;

-- Access granted or withdrawn by hand (an offline payment, a refund), always with its reason.
create function public.admin_set_access(p_user_id uuid, p_has_access boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := private.require_reason(p_reason);
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  update public.profiles set has_access = p_has_access where id = p_user_id;
  if not found then
    raise exception 'profile_not_found';
  end if;
  insert into public.audit_log (actor_id, user_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_user_id, 'access.manual', 'profile', p_user_id,
          jsonb_build_object('has_access', p_has_access, 'reason', v_reason));
end;
$$;

-- Manual balance adjustment: mandatory reason, idempotent by key, never below zero, audited.
create function public.admin_adjust_credits(p_user_id uuid, p_amount integer, p_reason text, p_idempotency_key uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := private.require_reason(p_reason);
  v_existing public.credit_transactions;
  v_available bigint;
  v_id bigint;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if p_idempotency_key is null then
    raise exception 'idempotency_key_required';
  end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 100000 then
    raise exception 'invalid_amount';
  end if;

  -- Serializes with job reservations of the same user.
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

  select * into v_existing from public.credit_transactions where idempotency_key = p_idempotency_key;
  if found then
    if v_existing.user_id <> p_user_id or v_existing.amount <> p_amount then
      raise exception 'idempotency_conflict';
    end if;
    return v_existing.id;
  end if;

  select coalesce(sum(amount), 0) into v_available from public.credit_transactions where user_id = p_user_id;
  if v_available + p_amount < 0 then
    raise exception 'insufficient_credits';
  end if;

  insert into public.credit_transactions (user_id, kind, amount, idempotency_key)
  values (p_user_id, 'adjustment', p_amount, p_idempotency_key)
  returning id into v_id;

  insert into public.audit_log (actor_id, user_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_user_id, 'credits.adjusted', 'profile', p_user_id,
          jsonb_build_object('amount', p_amount, 'reason', v_reason, 'transaction_id', v_id,
                             'idempotency_key', p_idempotency_key, 'balance_after', v_available + p_amount));

  perform private.notify(p_user_id, 'credits', 'Votre solde de crédits a été ajusté',
    case when p_amount > 0 then '+' else '' end || p_amount || ' crédits : ' || v_reason, '/credits');
  return v_id;
end;
$$;

-- 6. Notifications and e-mails -----------------------------------------------------------------

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z_]{2,30}$'),
  title text not null check (char_length(title) between 1 and 160),
  body text check (char_length(body) <= 600),
  link text check (link ~ '^/[A-Za-z0-9/_?=&%.-]*$'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications for select to authenticated using (user_id = (select auth.uid()));
revoke all on table public.notifications from anon, authenticated, service_role;
grant select on table public.notifications to authenticated;
grant select, insert, update on table public.notifications to service_role;

create function private.notify(p_user_id uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user_id, p_kind, left(p_title, 160), left(p_body, 600), p_link);
$$;

-- Marks the caller's own notifications as read (all of them when no id is given).
create function public.mark_notifications_read(p_ids bigint[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create type public.email_status as enum ('pending', 'sending', 'sent', 'failed');

-- Transactional e-mails wait here until the e-mail service sends them: nothing is lost while the
-- service is not configured, and each e-mail is sent once (dedupe_key).
create table public.email_outbox (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  to_email text not null check (to_email ~ '^[^@\s]+@[^@\s]+$'),
  template text not null check (template ~ '^[a-z_]{2,40}$'),
  data jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  status public.email_status not null default 'pending',
  attempts integer not null default 0,
  last_error text,
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_outbox_pending_idx on public.email_outbox (created_at) where status in ('pending', 'sending');
alter table public.email_outbox enable row level security;
revoke all on table public.email_outbox from anon, authenticated, service_role;
grant select, update on table public.email_outbox to service_role;

create function private.queue_email(p_user_id uuid, p_template text, p_data jsonb, p_dedupe_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  select u.email into v_email from auth.users u where u.id = p_user_id;
  if v_email is null then
    return;
  end if;
  insert into public.email_outbox (user_id, to_email, template, data, dedupe_key)
  values (p_user_id, v_email, p_template, coalesce(p_data, '{}'::jsonb), p_dedupe_key)
  on conflict (dedupe_key) do nothing;
end;
$$;

-- Taken by the e-mail sender; an e-mail stuck in "sending" is taken again after 10 minutes.
create function public.claim_emails(p_limit integer)
returns setof public.email_outbox
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox o
  set status = 'sending', attempts = o.attempts + 1, claimed_at = now()
  from (
    select q.id from public.email_outbox q
    where (q.status = 'pending' or (q.status = 'sending' and q.claimed_at < now() - interval '10 minutes'))
      and q.attempts < 5
    order by q.created_at
    limit least(greatest(p_limit, 1), 50)
    for update skip locked
  ) c
  where o.id = c.id
  returning o.*;
$$;

create function public.finish_email(p_id bigint, p_sent boolean, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox
  set status = case when p_sent then 'sent'::public.email_status
                    when attempts >= 5 then 'failed'::public.email_status
                    else 'pending'::public.email_status end,
      sent_at = case when p_sent then now() end,
      last_error = case when p_sent then null else left(p_error, 500) end
  where id = p_id and status = 'sending';
$$;

-- Wakes the e-mail sender when something waits; it sits next to job-run.
create function private.dispatch_email_sender()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (
    select 1 from public.email_outbox
    where (status = 'pending' or (status = 'sending' and claimed_at < now() - interval '10 minutes')) and attempts < 5
  ) then
    return;
  end if;
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'job_runner_url';
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'job_runner_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/job-run/?$', '/email-send'),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-runner-secret', v_secret),
    timeout_milliseconds := 5000
  );
end;
$$;

select cron.schedule('email-dispatch', '* * * * *', 'select private.dispatch_email_sender()');

-- What tells the user something happened while they were away.
create function private.on_job_settled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'failed' then
    perform private.notify(new.user_id, 'job_failed', 'Une génération n''a pas abouti',
      coalesce(new.error_message, 'La génération n''a pas abouti.') || ' Vos crédits vous ont été restitués.',
      '/projets/' || new.project_id || '/generations/' || new.id);
  elsif new.status = 'done' and new.kind in (
    'ebook_write_short', 'ebook_write_standard', 'ebook_write_complete', 'ad_visuals',
    'video_motion', 'video_avatar', 'avatar_create', 'voice_clone'
  ) then
    perform private.notify(new.user_id, 'job_done', 'Votre génération est prête', null,
      '/projets/' || new.project_id || '/generations/' || new.id);
  end if;
  return new;
end;
$$;

create trigger jobs_notify_settled
  after update of status on public.jobs
  for each row
  when (old.status is distinct from new.status and new.status in ('done', 'failed'))
  execute function private.on_job_settled();

create function private.on_access_granted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(new.id, 'access', 'Bienvenue sur Monibook', 'Votre accès est actif.', '/');
  perform private.queue_email(new.id, 'access_granted', '{}'::jsonb, 'access_granted:' || new.id || ':' || extract(epoch from now())::bigint);
  return new;
end;
$$;

create trigger profiles_notify_access
  after update of has_access on public.profiles
  for each row
  when (new.has_access and not old.has_access)
  execute function private.on_access_granted();

-- 7. Payments ----------------------------------------------------------------------------------
-- A payment is created before the customer leaves for the payment page, with the price read here
-- from settings. It is confirmed only by the payment webhook once the provider's own API says it
-- is paid, for the right amount: never by the browser coming back.

create type public.payment_status as enum ('pending', 'paid', 'failed', 'cancelled');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  idempotency_key uuid not null,
  offer text not null check (offer ~ '^(access|pack:[a-z0-9-]{1,30})$'),
  label text not null check (char_length(label) between 1 and 80),
  amount_fcfa integer not null check (amount_fcfa > 0),
  currency text not null check (currency in ('XOF', 'XAF')),
  credits integer not null check (credits >= 0),
  grants_access boolean not null,
  provider text not null check (provider ~ '^[a-z0-9-]{1,40}$'),
  provider_session text unique,
  checkout_url text check (checkout_url ~ '^https://'),
  provider_transaction text,
  status public.payment_status not null default 'pending',
  failure_reason text check (char_length(failure_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (user_id, idempotency_key)
);
create index payments_pending_idx on public.payments (provider, created_at desc) where status = 'pending';
create trigger payments_set_updated_at before update on public.payments for each row execute function public.set_updated_at();
alter table public.payments enable row level security;
create policy payments_select_own on public.payments for select to authenticated using (user_id = (select auth.uid()));
revoke all on table public.payments from anon, authenticated, service_role;
grant select (id, offer, label, amount_fcfa, currency, credits, grants_access, status, failure_reason, created_at, paid_at)
  on table public.payments to authenticated;
grant select, update on table public.payments to service_role;

alter table public.credit_transactions
  add constraint credit_transactions_payment_fkey foreign key (payment_id) references public.payments (id);

-- Every webhook call, kept for the monitoring and for disputes.
create table public.payment_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event text,
  verified boolean not null,
  outcome text not null check (char_length(outcome) <= 300),
  received_at timestamptz not null default now()
);
create index payment_events_received_idx on public.payment_events (received_at desc);
alter table public.payment_events enable row level security;
revoke all on table public.payment_events from anon, authenticated, service_role;
grant select, insert on table public.payment_events to service_role;

-- Creates the payment (or returns the one this key already created). "created" tells the caller
-- whether it must open the provider's checkout: only the first call does.
create function public.start_payment(p_user_id uuid, p_offer text, p_idempotency_key uuid, p_provider text)
returns table (payment public.payments, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_offers jsonb;
  v_pack jsonb;
  v_existing public.payments;
  v_new public.payments;
begin
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found';
  end if;
  if v_profile.blocked_at is not null then
    raise exception 'access_denied';
  end if;

  select * into v_existing from public.payments where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.offer <> p_offer then
      raise exception 'idempotency_conflict';
    end if;
    return query select v_existing, false;
    return;
  end if;

  select value into v_offers from public.settings where key = 'offers';
  if v_offers is null then
    raise exception 'offer_unavailable';
  end if;

  if p_offer = 'access' then
    if v_profile.has_access then
      raise exception 'already_has_access';
    end if;
    insert into public.payments (user_id, idempotency_key, offer, label, amount_fcfa, currency, credits, grants_access, provider)
    values (p_user_id, p_idempotency_key, 'access', 'Accès à Monibook',
            (v_offers -> 'access' ->> 'price_fcfa')::integer, v_offers ->> 'currency',
            (v_offers -> 'access' ->> 'credits')::integer, true, p_provider)
    returning * into v_new;
  else
    if not v_profile.has_access then
      raise exception 'access_required';
    end if;
    select k into v_pack from jsonb_array_elements(v_offers -> 'packs') k where 'pack:' || (k ->> 'id') = p_offer;
    if v_pack is null then
      raise exception 'offer_unavailable';
    end if;
    insert into public.payments (user_id, idempotency_key, offer, label, amount_fcfa, currency, credits, grants_access, provider)
    values (p_user_id, p_idempotency_key, p_offer, 'Pack ' || (v_pack ->> 'label'),
            (v_pack ->> 'price_fcfa')::integer, v_offers ->> 'currency', (v_pack ->> 'credits')::integer, false, p_provider)
    returning * into v_new;
  end if;

  insert into public.audit_log (actor_id, user_id, action, entity_type, entity_id, details)
  values (p_user_id, p_user_id, 'payment.started', 'payment', v_new.id,
          jsonb_build_object('offer', v_new.offer, 'amount_fcfa', v_new.amount_fcfa, 'provider', p_provider));
  return query select v_new, true;
end;
$$;

create function public.attach_payment_session(p_payment_id uuid, p_session text, p_checkout_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.payments set provider_session = p_session, checkout_url = p_checkout_url
  where id = p_payment_id and status = 'pending' and provider_session is null;
  if not found then
    raise exception 'payment_not_pending';
  end if;
end;
$$;

-- The provider's API confirmed the payment: grants what was bought, once, atomically.
create function public.confirm_payment(p_payment_id uuid, p_amount_fcfa integer, p_currency text, p_transaction text)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found';
  end if;
  if v_payment.status = 'paid' then
    return v_payment;
  end if;

  if p_amount_fcfa is distinct from v_payment.amount_fcfa or p_currency is distinct from v_payment.currency then
    update public.payments set status = 'failed', failure_reason = 'amount_mismatch' where id = p_payment_id
    returning * into v_payment;
    insert into public.audit_log (user_id, action, entity_type, entity_id, details)
    values (v_payment.user_id, 'payment.mismatch', 'payment', p_payment_id,
            jsonb_build_object('expected', v_payment.amount_fcfa, 'received', p_amount_fcfa,
                               'currency', p_currency, 'transaction', p_transaction));
    return v_payment;
  end if;

  update public.payments
  set status = 'paid', paid_at = now(), provider_transaction = p_transaction, failure_reason = null
  where id = p_payment_id
  returning * into v_payment;

  if v_payment.grants_access then
    update public.profiles set has_access = true where id = v_payment.user_id and not has_access;
  end if;
  if v_payment.credits > 0 then
    insert into public.credit_transactions (user_id, kind, amount, payment_id)
    values (v_payment.user_id, 'purchase', v_payment.credits, v_payment.id);
  end if;

  insert into public.audit_log (user_id, action, entity_type, entity_id, details)
  values (v_payment.user_id, 'payment.confirmed', 'payment', v_payment.id,
          jsonb_build_object('offer', v_payment.offer, 'amount_fcfa', v_payment.amount_fcfa,
                             'credits', v_payment.credits, 'transaction', p_transaction));
  perform private.notify(v_payment.user_id, 'payment', 'Paiement confirmé',
    v_payment.label || ' : ' || v_payment.amount_fcfa || ' ' || v_payment.currency, '/credits');
  perform private.queue_email(v_payment.user_id, 'payment_confirmed',
    jsonb_build_object('label', v_payment.label, 'amount_fcfa', v_payment.amount_fcfa,
                       'currency', v_payment.currency, 'credits', v_payment.credits,
                       'payment_id', v_payment.id, 'paid_at', v_payment.paid_at),
    'payment_confirmed:' || v_payment.id);
  return v_payment;
end;
$$;

-- The provider says the payment will not happen (expired, cancelled).
create function public.close_payment(p_payment_id uuid, p_status public.payment_status, p_reason text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payments set status = p_status, failure_reason = left(p_reason, 300)
  where id = p_payment_id and status = 'pending' and p_status in ('failed', 'cancelled');
$$;

-- 8. Support tickets ---------------------------------------------------------------------------
-- The author is always the signed-in user (auth.uid()), never a value sent by the browser.

create type public.ticket_status as enum ('open', 'answered', 'closed');

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 3 and 120),
  status public.ticket_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index support_tickets_user_idx on public.support_tickets (user_id, last_message_at desc);
create index support_tickets_status_idx on public.support_tickets (status, last_message_at desc);
create trigger support_tickets_set_updated_at before update on public.support_tickets for each row execute function public.set_updated_at();

create table public.support_messages (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  from_staff boolean not null,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
create policy support_tickets_select on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy support_messages_select on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id
                 and (t.user_id = (select auth.uid()) or (select public.is_admin()))));
revoke all on table public.support_tickets from anon, authenticated, service_role;
revoke all on table public.support_messages from anon, authenticated, service_role;
grant select on table public.support_tickets, public.support_messages to authenticated;
grant select on table public.support_tickets, public.support_messages to service_role;

create function private.check_support_rate(p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.support_messages m
      where m.author_id = p_user_id and not m.from_staff and m.created_at > now() - interval '1 day') >= 30 then
    raise exception 'too_many_messages';
  end if;
end;
$$;

create function public.open_ticket(p_subject text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_ticket uuid;
begin
  if v_user is null or exists (select 1 from public.profiles where id = v_user and blocked_at is not null) then
    raise exception 'not_authenticated';
  end if;
  perform private.check_support_rate(v_user);
  if (select count(*) from public.support_tickets where user_id = v_user and status <> 'closed') >= 5 then
    raise exception 'too_many_tickets';
  end if;
  insert into public.support_tickets (user_id, subject) values (v_user, btrim(p_subject)) returning id into v_ticket;
  insert into public.support_messages (ticket_id, author_id, from_staff, body) values (v_ticket, v_user, false, btrim(p_body));
  return v_ticket;
end;
$$;

create function public.reply_ticket(p_ticket_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or exists (select 1 from public.profiles where id = v_user and blocked_at is not null) then
    raise exception 'not_authenticated';
  end if;
  perform 1 from public.support_tickets where id = p_ticket_id and user_id = v_user for update;
  if not found then
    raise exception 'ticket_not_found';
  end if;
  perform private.check_support_rate(v_user);
  insert into public.support_messages (ticket_id, author_id, from_staff, body) values (p_ticket_id, v_user, false, btrim(p_body));
  update public.support_tickets set status = 'open', last_message_at = now() where id = p_ticket_id;
end;
$$;

create function public.close_ticket(p_ticket_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.support_tickets set status = 'closed'
  where id = p_ticket_id and (user_id = auth.uid() or public.is_admin());
  if not found then
    raise exception 'ticket_not_found';
  end if;
end;
$$;

create function public.admin_reply_ticket(p_ticket_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_tickets;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  update public.support_tickets set status = 'answered', last_message_at = now()
  where id = p_ticket_id returning * into v_ticket;
  if not found then
    raise exception 'ticket_not_found';
  end if;
  insert into public.support_messages (ticket_id, author_id, from_staff, body)
  values (p_ticket_id, auth.uid(), true, btrim(p_body));
  perform private.notify(v_ticket.user_id, 'support', 'Réponse du support', v_ticket.subject, '/support/' || v_ticket.id);
  perform private.queue_email(v_ticket.user_id, 'ticket_answered',
    jsonb_build_object('subject', v_ticket.subject, 'ticket_id', v_ticket.id),
    'ticket_answered:' || v_ticket.id || ':' || (select max(id) from public.support_messages where ticket_id = p_ticket_id));
end;
$$;

-- 9. Monitoring --------------------------------------------------------------------------------

create function private.monitoring_snapshot()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'failed_jobs_24h', (
      select coalesce(jsonb_agg(f order by f.count desc), '[]'::jsonb) from (
        select kind, error_code, count(*) as count, max(finished_at) as last_at
        from public.jobs where status = 'failed' and finished_at > now() - interval '24 hours'
        group by kind, error_code
      ) f),
    'jobs_24h', (
      select jsonb_build_object('done', count(*) filter (where status = 'done'), 'failed', count(*) filter (where status = 'failed'))
      from public.jobs where finished_at > now() - interval '24 hours'),
    'stuck_jobs', (
      select coalesce(jsonb_agg(s), '[]'::jsonb) from (
        select id, kind, status, run_after, heartbeat_at, created_at from public.jobs
        where (status = 'queued' and run_after < now() - interval '15 minutes')
           or (status = 'running' and heartbeat_at < now() - interval '15 minutes')
        order by created_at limit 20
      ) s),
    'crons', (
      select coalesce(jsonb_agg(c order by c.jobname), '[]'::jsonb) from (
        select j.jobname, j.schedule, j.active,
               (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid) as last_run,
               (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed'
                  and d.start_time > now() - interval '24 hours') as failures_24h,
               (select d.return_message from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed'
                  order by d.start_time desc limit 1) as last_error
        from cron.job j
      ) c),
    'payments', (
      select jsonb_build_object(
        'pending_over_1h', count(*) filter (where status = 'pending' and provider_session is not null and created_at < now() - interval '1 hour'),
        'paid_24h', count(*) filter (where status = 'paid' and paid_at > now() - interval '24 hours'),
        'failed_24h', count(*) filter (where status = 'failed' and updated_at > now() - interval '24 hours'))
      from public.payments),
    'webhooks_24h', (
      select jsonb_build_object('verified', count(*) filter (where verified), 'rejected', count(*) filter (where not verified),
                                'last_at', max(received_at))
      from public.payment_events where received_at > now() - interval '24 hours'),
    'emails', (
      select jsonb_build_object('waiting', count(*) filter (where status in ('pending', 'sending')),
                                'failed', count(*) filter (where status = 'failed'),
                                'oldest_waiting', min(created_at) filter (where status in ('pending', 'sending')))
      from public.email_outbox),
    'tickets_open', (select count(*) from public.support_tickets where status = 'open')
  );
$$;

create function public.admin_monitoring()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  return private.monitoring_snapshot();
end;
$$;

create table private.monitoring_alerts (
  key text not null,
  hour timestamptz not null,
  primary key (key, hour)
);

-- Every 15 minutes: an anomaly notifies the admins (once per hour and per kind of anomaly).
create function private.monitoring_check()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour timestamptz := date_trunc('hour', now());
  v_alert record;
begin
  for v_alert in
    select * from (values
      ('failed_jobs', (select count(*) from public.jobs where status = 'failed' and finished_at > now() - interval '1 hour') >= 3,
       'Des générations échouent', 'Au moins 3 générations en échec dans la dernière heure.'),
      ('stuck_jobs', exists (select 1 from public.jobs where (status = 'queued' and run_after < now() - interval '15 minutes')
                             or (status = 'running' and heartbeat_at < now() - interval '15 minutes')),
       'Des générations sont bloquées', 'Des générations attendent depuis plus de 15 minutes.'),
      ('cron_failures', exists (select 1 from cron.job_run_details d where d.status = 'failed' and d.start_time > now() - interval '1 hour'),
       'Une tâche planifiée échoue', 'Au moins une tâche planifiée a échoué dans la dernière heure.'),
      ('pending_payments', exists (select 1 from public.payments where status = 'pending' and provider_session is not null
                                   and created_at between now() - interval '24 hours' and now() - interval '1 hour'),
       'Des paiements restent en attente', 'Un paiement attend sa confirmation depuis plus d''une heure : vérifiez les webhooks.'),
      ('emails_failed', exists (select 1 from public.email_outbox where status = 'failed' and created_at > now() - interval '24 hours'),
       'Des e-mails ne partent pas', 'Au moins un e-mail transactionnel a échoué définitivement.')
    ) as a(key, firing, title, body)
    where firing
  loop
    insert into private.monitoring_alerts (key, hour) values (v_alert.key, v_hour) on conflict do nothing;
    if found then
      perform private.notify(a.user_id, 'monitoring', v_alert.title, v_alert.body, '/admin?onglet=supervision')
      from public.admins a;
      insert into public.email_outbox (user_id, to_email, template, data, dedupe_key)
      select a.user_id, u.email, 'monitoring_alert', jsonb_build_object('title', v_alert.title, 'body', v_alert.body),
             'monitoring:' || v_alert.key || ':' || extract(epoch from v_hour)::bigint || ':' || a.user_id
      from public.admins a join auth.users u on u.id = a.user_id
      where u.email is not null
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
  delete from private.monitoring_alerts where hour < now() - interval '7 days';
end;
$$;

select cron.schedule('monitoring-check', '*/15 * * * *', 'select private.monitoring_check()');

-- 10. Grants -----------------------------------------------------------------------------------

-- The shape checks stay callable by everyone: table constraints run them as the writing role.
revoke execute on function private.job_module(text), private.provider_catalog(), private.require_reason(text),
  private.notify(uuid, text, text, text, text), private.queue_email(uuid, text, jsonb, text),
  private.dispatch_email_sender(), private.on_job_settled(), private.on_access_granted(),
  private.check_support_rate(uuid), private.monitoring_snapshot(), private.monitoring_check() from public;

-- Service role only: payments and e-mails move through the Edge Functions.
revoke execute on function public.start_payment(uuid, text, uuid, text), public.attach_payment_session(uuid, text, text),
  public.confirm_payment(uuid, integer, text, text), public.close_payment(uuid, public.payment_status, text),
  public.claim_emails(integer), public.finish_email(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.start_payment(uuid, text, uuid, text), public.attach_payment_session(uuid, text, text),
  public.confirm_payment(uuid, integer, text, text), public.close_payment(uuid, public.payment_status, text),
  public.claim_emails(integer), public.finish_email(bigint, boolean, text) to service_role;

-- Signed-in users: each function checks auth.uid() (and is_admin() for the back-office).
revoke execute on function public.admin_update_setting(text, jsonb), public.admin_provider_settings(),
  public.admin_list_users(text, integer, integer), public.admin_set_blocked(uuid, boolean, text),
  public.admin_set_access(uuid, boolean, text), public.admin_adjust_credits(uuid, integer, text, uuid),
  public.admin_reply_ticket(uuid, text), public.admin_monitoring(), public.mark_notifications_read(bigint[]),
  public.open_ticket(text, text), public.reply_ticket(uuid, text), public.close_ticket(uuid) from public, anon;
grant execute on function public.admin_update_setting(text, jsonb), public.admin_provider_settings(),
  public.admin_list_users(text, integer, integer), public.admin_set_blocked(uuid, boolean, text),
  public.admin_set_access(uuid, boolean, text), public.admin_adjust_credits(uuid, integer, text, uuid),
  public.admin_reply_ticket(uuid, text), public.admin_monitoring(), public.mark_notifications_read(bigint[]),
  public.open_ticket(text, text), public.reply_ticket(uuid, text), public.close_ticket(uuid) to authenticated;
