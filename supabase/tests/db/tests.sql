\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'

create schema test;
grant usage on schema test to anon, authenticated, service_role;
create function test.expect_error(p_sql text, p_pattern text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm !~ p_pattern then
      raise exception 'WRONG ERROR for [%]: got "%", expected /%/', p_sql, sqlerrm, p_pattern;
    end if;
    raise notice 'ok (refused): % -> %', left(p_sql, 70), sqlerrm;
    return;
  end;
  raise exception 'EXPECTED ERROR /%/ for [%] but it succeeded', p_pattern, p_sql;
end $$;
grant execute on function test.expect_error(text, text) to anon, authenticated, service_role;
create function test.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAILED: %', p_label; end if;
  raise notice 'ok: %', p_label;
end $$;
grant execute on function test.check(boolean, text) to anon, authenticated, service_role;
-- Simulates time passing for a job (owner only).
create function test.make_due(p_job uuid) returns void language sql as $$
  update public.jobs set run_after = now() where id = p_job
$$;

-- ===== Signup and access
insert into auth.users (id) values (:'A'), (:'B');
select test.check((select count(*) from public.profiles) = 2, 'signup trigger creates profiles');

-- The signup name becomes the display name; nothing else is read from the user-written metadata.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', '{"display_name": "  Awa\n  Diallo ", "has_access": true}'),
  ('00000000-0000-0000-0000-0000000000c2', jsonb_build_object('display_name', repeat('x', 300))),
  ('00000000-0000-0000-0000-0000000000c3', '{"display_name": "   "}');
select test.check(
  (select display_name = 'Awa Diallo' and not has_access from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'),
  'signup name is cleaned and access is not taken from metadata');
select test.check(
  (select char_length(display_name) = 100 from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'),
  'an oversized signup name is capped instead of failing the signup');
select test.check(
  (select display_name is null from public.profiles where id = '00000000-0000-0000-0000-0000000000c3'),
  'a blank signup name leaves no display name');
delete from auth.users where id::text like '00000000-0000-0000-0000-0000000000c%';

set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check((select count(*) from public.profiles) = 1, 'A sees only own profile');
update public.profiles set display_name = 'Awa' where id = :'A';
select test.expect_error($$update public.profiles set has_access = true$$, 'permission denied');
select test.expect_error($$insert into public.projects (name) values ('P1')$$, 'row-level security');
select test.expect_error($$select * from public.audit_log$$, 'permission denied');
select test.expect_error(format($$select public.create_job(%L, gen_random_uuid(), 'engine_test')$$, :'A'), 'permission denied');
select test.expect_error($$select public.claim_jobs(1)$$, 'permission denied');
select test.expect_error($$select public.recover_stale_jobs('x_y', 'm')$$, 'permission denied');
select test.expect_error($$select public.verify_job_runner_secret('x')$$, 'permission denied');
select test.expect_error(format($$select public.grant_credits(%L, 1000, 'self')$$, :'A'), 'permission denied');
select test.expect_error($$select private.requeue_job(gen_random_uuid(), interval '0')$$, 'permission denied');

-- Settings visibility
select test.check((select value ->> 'engine_test' from public.settings where key = 'credit_costs') = '5', 'authenticated reads credit_costs');
select test.check((select count(*) from public.settings where key = 'providers') = 0, 'providers setting is hidden from clients');
select test.expect_error($$update public.settings set value = '{"engine_test": 1}' where key = 'credit_costs'$$, 'permission denied');

reset role;
set role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
update public.profiles set has_access = true where id = :'A';
select test.check((select count(*) from public.audit_log where action = 'access.granted') = 1, 'access grant is audited');

-- Settings validation and audit
select test.expect_error($$update public.settings set value = '{"engine_test": -1}' where key = 'credit_costs'$$, 'settings_credit_costs_shape');
select test.expect_error($$update public.settings set value = '{"engine_test": 2.5}' where key = 'credit_costs'$$, 'settings_credit_costs_shape');
select test.expect_error($$update public.settings set value = '{"engine_test": "5"}' where key = 'credit_costs'$$, 'settings_credit_costs_shape');
select test.expect_error($$update public.settings set value = '{"Bad Kind": 5}' where key = 'credit_costs'$$, 'settings_credit_costs_shape');
select test.expect_error($$update public.settings set value = '{"music": "x"}' where key = 'providers'$$, 'settings_providers_shape');
select test.expect_error($$update public.settings set value = '{"text": 3}' where key = 'providers'$$, 'settings_providers_shape');
update public.settings set value = value || '{"other_kind": 7}' where key = 'credit_costs';
select test.check(
  (select count(*) from public.audit_log
   where action = 'settings.update' and details ->> 'key' = 'credit_costs'
     and details -> 'new' ? 'other_kind' and not details -> 'old' ? 'other_kind') = 1,
  'price change is audited with old and new values');

-- ===== Projects
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
insert into public.projects (name) values ('Ebook cuisine');
select test.expect_error(format($$insert into public.projects (name, user_id) values ('spoof', %L)$$, :'B'), 'permission denied');
reset role;
insert into public.projects (user_id, name) values (:'B', 'Projet de B');
select id as "P" from public.projects where name = 'Ebook cuisine' \gset
select id as "PB" from public.projects where name = 'Projet de B' \gset

-- ===== Job creation
set role service_role;
select test.expect_error(format($$select public.create_job(%L, %L, 'engine_test')$$, :'A', :'P'), 'insufficient_credits');
select test.expect_error(format($$select public.create_job(%L, %L, 'engine_test')$$, :'A', :'PB'), 'project_not_found');
select test.expect_error(format($$select public.create_job(%L, %L, 'unpriced_kind')$$, :'A', :'P'), 'unknown_job_kind');
select test.expect_error(format($$select public.create_job(%L, %L, 'engine_test')$$, :'B', :'PB'), 'access_denied');

select public.grant_credits(:'A', 22, 'test') is not null as granted \gset
select (public.create_job(:'A', :'P', 'engine_test', '{"simulate_failure":"none"}')).id as "J1" \gset
select (public.create_job(:'A', :'P', 'engine_test', '{"simulate_failure":"always"}')).id as "J2" \gset
select test.check(
  (select status = 'queued' and credits_reserved = 5 and attempts = 0 from public.jobs where id = :'J1'),
  'job created queued with credits_reserved from settings');
select test.check(
  (select available = 12 and reserved = 10 from public.credit_balances where user_id = :'A'),
  'reservations -> available 12, reserved 10');

-- ===== Claim
select test.check((select count(*) from public.claim_jobs(10)) = 2, 'claim_jobs takes both queued jobs');
select test.check((select count(*) from public.claim_jobs(10)) = 0, 'a claimed job is not claimed twice');
select test.check(
  (select status = 'running' and attempts = 1 and heartbeat_at is not null from public.jobs where id = :'J1'),
  'claimed job is running, attempt 1, with heartbeat');

-- ===== Progress
select public.set_job_progress(:'J1', 1, 40, 'Étape 3 sur 6 : Rédaction');
select public.set_job_progress(:'J1', 1, 20, 'Étape 2 sur 6 : Analyse');
select test.check((select progress = 40 and step like 'Étape 2%' from public.jobs where id = :'J1'), 'progress monotonic, step updated');
select test.expect_error(format($$select public.set_job_progress(%L, 2, 50, 'x')$$, :'J1'), 'job_not_active');
select test.expect_error(format($$select public.set_job_progress(%L, 1, 100, 'x')$$, :'J1'), 'invalid_progress');

-- ===== Success
select test.expect_error(
  format($$select public.complete_job(%L, 1, '{}', '{"kind":"text"}')$$, :'J1'), 'invalid_assets');
select public.complete_job(:'J1', 1, '{"text":"Bonjour"}',
  '[{"kind":"text","title":"Résultat du test","content":{"text":"Bonjour"}}]') is not null as completed \gset
select test.check(
  (select status = 'done' and progress = 100 and finished_at is not null and heartbeat_at is null from public.jobs where id = :'J1'),
  'success -> done, 100%');
select test.check(
  (select count(*) from public.assets where job_id = :'J1' and project_id = :'P' and content ->> 'text' = 'Bonjour') = 1,
  'result asset written atomically with project_id');
select test.check(
  (select available = 12 and reserved = 5 from public.credit_balances where user_id = :'A'),
  'success debits: available 12, reserved 5 (J2 still running)');
select test.expect_error(format($$select public.complete_job(%L, 1, '{}')$$, :'J1'), 'job_not_active');

-- ===== Retryable failure x3 -> final failure and refund
select public.fail_job(:'J2', 1, 'simulated_failure', 'Échec simulé.', true) is not null as f1 \gset
select test.check(
  (select status = 'queued' and attempts = 1 and run_after > now() and error_message is null from public.jobs where id = :'J2'),
  'attempt 1 failed -> requeued with backoff, no message yet');
select test.check(
  (select reserved = 5 from public.credit_balances where user_id = :'A'),
  'reservation kept during retries');
select test.check((select count(*) from public.claim_jobs(10)) = 0, 'backoff respected');
reset role; select test.make_due(:'J2'); set role service_role;
select test.check((select attempts from public.claim_jobs(10)) = 2, 'attempt 2 claimed');
select public.fail_job(:'J2', 2, 'simulated_failure', 'Échec simulé.', true) is not null as f2 \gset
reset role; select test.make_due(:'J2'); set role service_role;
select test.check((select attempts from public.claim_jobs(10)) = 3, 'attempt 3 claimed');
select public.fail_job(:'J2', 3, 'simulated_failure', 'Échec simulé pour le test du moteur.', true) is not null as f3 \gset
select test.check(
  (select status = 'failed' and attempts = 3 and error_code = 'simulated_failure'
          and error_message = 'Échec simulé pour le test du moteur.' and finished_at is not null
   from public.jobs where id = :'J2'),
  'third failure -> failed with French message');
select test.check(
  (select available = 17 and reserved = 0 from public.credit_balances where user_id = :'A'),
  'abandoned job not billed: available 17, reserved 0');
select test.check(
  (select count(*) from public.credit_transactions where job_id = :'J2' and kind = 'release') = 1,
  'exactly one release for the abandoned job');
select test.expect_error(format($$select public.complete_job(%L, 3, '{}')$$, :'J2'), 'job_not_active');

-- ===== Non-retryable failure is final at once
select (public.create_job(:'A', :'P', 'engine_test')).id as "J3" \gset
select count(*) as c from public.claim_jobs(10) \gset
select public.fail_job(:'J3', 1, 'invalid_input', 'Paramètres invalides.', false) is not null as f \gset
select test.check(
  (select status = 'failed' and attempts = 1 from public.jobs where id = :'J3'),
  'non-retryable failure is final at attempt 1');

-- ===== Stale running job: requeued, old worker fenced out, then exhausted -> failed
select (public.create_job(:'A', :'P', 'engine_test')).id as "J4" \gset
select count(*) as c from public.claim_jobs(10) \gset
select test.check(public.recover_stale_jobs('job_timeout', 'Trop long.') = 0, 'fresh running job is not stale');
reset role;
update public.jobs set heartbeat_at = now() - interval '16 minutes' where id = :'J4';
set role service_role;
select test.check(public.recover_stale_jobs('job_timeout', 'Trop long.') = 1, 'stale job recovered');
select test.check((select status = 'queued' and attempts = 1 from public.jobs where id = :'J4'), 'stale job requeued');
select test.expect_error(format($$select public.set_job_progress(%L, 1, 10, 'x')$$, :'J4'), 'job_not_active');
select test.check((select attempts from public.claim_jobs(10)) = 2, 'stale job re-claimed as attempt 2');
select test.expect_error(format($$select public.complete_job(%L, 1, '{}')$$, :'J4'), 'job_not_active');
reset role;
update public.jobs set attempts = 3, heartbeat_at = now() - interval '16 minutes' where id = :'J4';
set role service_role;
select test.check(public.recover_stale_jobs('job_timeout', 'La génération a pris trop de temps.') = 1, 'exhausted stale job handled');
select test.check(
  (select status = 'failed' and error_code = 'job_timeout' from public.jobs where id = :'J4'),
  'exhausted stale job failed');
select test.check(
  (select available = 17 and reserved = 0 from public.credit_balances where user_id = :'A'),
  'all failures refunded: available 17, reserved 0');

-- ===== Direct writes stay refused
select test.expect_error($$update public.jobs set status = 'failed'$$, 'permission denied');
select test.expect_error($$update public.credit_transactions set amount = 1000$$, 'permission denied');
reset role;
select test.expect_error($$update public.credit_transactions set amount = 1000$$, 'append_only_table');
select test.expect_error($$delete from public.audit_log$$, 'append_only_table');

-- ===== History as seen by A
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check(
  (select string_agg(kind::text || ':' || amount || ':' || balance_after, ' ' order by id) from public.credit_history)
    = 'grant:22:22 reservation:-5:17 reservation:-5:12 debit:-5:12 release:5:17 reservation:-5:12 release:5:17 reservation:-5:12 release:5:17',
  'history: release of a success hidden, balance_after running');
select test.check(
  (select bool_and(project_name = 'Ebook cuisine' and job_kind = 'engine_test') from public.credit_history where job_id is not null),
  'history rows carry project and action');
select test.check((select count(*) from public.assets) = 1, 'A sees own asset');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) from public.credit_history) = 0, 'B sees no history of A');
select test.check((select count(*) from public.jobs) = 0, 'B sees no jobs of A');

-- ===== Dispatcher
reset role;
select test.check(public.verify_job_runner_secret((select secret from vault.secrets where name = 'job_runner_secret')), 'runner secret accepted');
select test.check(not public.verify_job_runner_secret('wrong'), 'wrong runner secret refused');
select test.check(not public.verify_job_runner_secret(null), 'missing runner secret refused');
select test.check((select length(secret) from vault.secrets where name = 'job_runner_secret') = 64, 'runner secret generated in vault');
select private.dispatch_job_runner();
select test.check((select count(*) from net.calls) = 0, 'no work -> no HTTP call');
set role service_role;
select (public.create_job(:'A', :'P', 'engine_test')).id as "J5" \gset
reset role;
select private.dispatch_job_runner();
select test.check((select count(*) from net.calls) = 0, 'work but runner URL not configured -> no call');
select vault.create_secret('https://example.invalid/functions/v1/job-run', 'job_runner_url');
select private.dispatch_job_runner();
select test.check(
  (select count(*) = 1 and bool_and(headers ->> 'x-job-runner-secret' = (select secret from vault.secrets where name = 'job_runner_secret')) from net.calls),
  'queued job -> one call with the runner secret');
select test.check((select count(*) from cron.job where jobname = 'job-run-dispatch' and schedule = '10 seconds') = 1, 'dispatcher scheduled every 10 seconds');

select test.check(
  (select count(*) from public.audit_log where user_id = :'A' and action like 'credits.%')
    = 1 + 5 + 1 + 3,
  'every credit movement audited (1 grant, 5 reservations, 1 debit, 3 releases)');
select test.check(
  (select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'jobs') = 1,
  'jobs published to realtime');

-- ===== Projects (phase 2)
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
insert into public.projects (name, niche, angle, audience, promise, planned_price_fcfa, language)
values ('Cuisine express', 'Cuisine rapide', 'Recettes en 15 minutes', 'Jeunes actifs', 'Cuisinez sain en 15 minutes', 1500, 'fr');
select id as "P2" from public.projects where name = 'Cuisine express' \gset
select test.check(
  (select status = 'draft' and user_id = auth.uid() from public.projects where id = :'P2'),
  'project created as draft with all fields');
select test.expect_error($$insert into public.projects (name, niche) values ('x', '   ')$$, 'projects_niche_check');
select test.expect_error($$insert into public.projects (name, language) values ('x', 'de')$$, 'projects_language_check');
select test.expect_error($$insert into public.projects (name, planned_price_fcfa) values ('x', -1)$$, 'projects_planned_price_check');
select test.expect_error($$insert into public.projects (name, cover_path) values ('x', 'a/b/cover/c.webp')$$, 'permission denied');
select test.expect_error($$insert into public.projects (name, deleted_at) values ('x', now())$$, 'permission denied');
update public.projects set status = 'in_progress', promise = 'Cuisinez sain, vite' where id = :'P2';
select test.expect_error(format($$update public.projects set cover_path = 'other/%s/cover/c.webp' where id = %L$$, :'P2', :'P2'), 'projects_cover_path_check');

-- Cover upload policy
insert into storage.objects (bucket_id, name) values ('assets', :'A' || '/' || :'P2' || '/cover/c1.webp');
update public.projects set cover_path = :'A' || '/' || :'P2' || '/cover/c1.webp' where id = :'P2';
select test.check((select cover_path is not null from public.projects where id = :'P2'), 'owner uploads a cover and links it');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/cover/c.pdf')$$, :'A', :'P2'), 'row-level security');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/cover/c.webp')$$, :'A', :'PB'), 'row-level security');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/cover/c.webp')$$, :'B', :'PB'), 'row-level security');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/ebook.pdf')$$, :'A', :'P2'), 'row-level security');
delete from storage.objects where name = :'A' || '/' || :'P2' || '/cover/c1.webp';
select test.check((select count(*) from storage.objects where name like '%/cover/c1.webp') = 0, 'owner deletes own cover');

-- Offer of the project (phase 4): read by every module through the overview
update public.projects
set benefits = array['Des repas prêts en 15 minutes', 'Moins de 2 000 FCFA par jour'],
    call_to_action = 'Je commande',
    guarantee = 'Satisfait ou remboursé pendant 7 jours'
where id = :'P2';
select test.check(
  (select cardinality(benefits) = 2 and call_to_action = 'Je commande' and guarantee like 'Satisfait%'
   from public.project_overview where id = :'P2'),
  'offer saved on the project and read through the overview');
select test.expect_error(format($$update public.projects set benefits = array['a','b','c','d','e','f','g'] where id = %L$$, :'P2'), 'projects_benefits_check');
select test.expect_error(format($$update public.projects set benefits = array['ok', '   '] where id = %L$$, :'P2'), 'projects_benefits_check');
select test.expect_error(format($$update public.projects set call_to_action = ' ' where id = %L$$, :'P2'), 'projects_call_to_action_check');

-- Visual reference upload policy
insert into storage.objects (bucket_id, name) values ('assets', :'A' || '/' || :'P2' || '/visuals/references/r1.jpg');
select test.check((select count(*) from storage.objects where name like '%/visuals/references/r1.jpg') = 1, 'owner uploads a visual reference');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/visuals/x/1.png')$$, :'A', :'P2'), 'row-level security');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/visuals/references/r.svg')$$, :'A', :'P2'), 'row-level security');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/visuals/references/r.jpg')$$, :'A', :'PB'), 'row-level security');

-- Saved copy
insert into public.copy_texts (project_id, type, angle, title, content)
values (:'P2', 'facebook_short', 'emotional', 'Texte Facebook court · émotionnel', 'Bonjour');
select id as "C1" from public.copy_texts where project_id = :'P2' \gset
select test.check((select user_id = :'A' from public.copy_texts where id = :'C1'), 'saved copy belongs to its author');
update public.copy_texts set content = 'Bonjour à tous', title = 'Ma version' where id = :'C1';
select test.check((select content = 'Bonjour à tous' from public.copy_texts where id = :'C1'), 'saved copy can be edited');
select test.expect_error(format($$update public.copy_texts set type = 'hooks' where id = %L$$, :'C1'), 'permission denied');
select test.expect_error(format($$insert into public.copy_texts (project_id, type, title, content) values (%L, 'free', 't', 'c')$$, :'PB'), 'row-level security');
select test.expect_error(format($$insert into public.copy_texts (project_id, type, title, content) values (%L, 'free', '  ', 'c')$$, :'P2'), 'copy_texts_title_check');
select test.expect_error(format($$insert into public.copy_texts (project_id, job_id, type, title, content) values (%L, %L, 'free', 't', 'c')$$, :'P2', :'J1'), 'foreign key');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) from public.copy_texts) = 0, 'another user does not see the copy');
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
delete from public.copy_texts where id = :'C1';
select test.check((select count(*) from public.copy_texts where id = :'C1') = 0, 'saved copy can be deleted');

-- Overview counters come from real rows
select test.check(
  (select active_jobs = 1 and (done_jobs_by_kind ->> 'engine_test')::int = 1 from public.project_overview where id = :'P'),
  'overview counts done jobs per kind and active jobs');
select test.check(
  (select active_jobs = 0 and done_jobs_by_kind = '{}'::jsonb from public.project_overview where id = :'P2'),
  'overview of a fresh project is empty');

-- Soft delete
update public.projects set deleted_at = now() where id = :'P2';
select test.check((select count(*) from public.project_overview where id = :'P2') = 0, 'deleted project leaves the overview');
select test.expect_error($$delete from public.projects$$, 'permission denied');
reset role;
set role service_role;
select test.expect_error(format($$select public.create_job(%L, %L, 'engine_test')$$, :'A', :'P2'), 'project_not_found');
reset role;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/cover/c2.webp')$$, :'A', :'P2'), 'row-level security');
select test.check(
  (select count(*) > 0 from public.credit_history where project_name = 'Ebook cuisine'),
  'history keeps project names');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) from public.project_overview) = 1, 'B sees only own project in overview');
reset role;

-- ===== Ebooks (phase 3)
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error(format($$insert into public.ebooks (project_id, subject, step) values (%L, 'Sujet', 2)$$, :'P'), 'ebook_step_incomplete');
insert into public.ebooks (project_id, subject, template, step) values (:'P', 'Cuisine rapide', 'method_guide', 2);
select id as "E" from public.ebooks where project_id = :'P' \gset
select test.check((select user_id = auth.uid() and step = 2 from public.ebooks where id = :'E'), 'ebook created at step 2 for its owner');
select test.expect_error(format($$insert into public.ebooks (project_id, subject, template) values (%L, 'x', 'free')$$, :'P'), 'duplicate key');
select test.expect_error(format($$update public.ebooks set step = 3 where id = %L$$, :'E'), 'ebook_step_incomplete');
select test.expect_error(format($$update public.ebooks set title_proposals = '["x"]' where id = %L$$, :'E'), 'permission denied');
select test.expect_error(format($$update public.ebooks set bible = '{}' where id = %L$$, :'E'), 'permission denied');
update public.ebooks set title = 'Cuisiner en 15 minutes', step = 3 where id = :'E';
select test.expect_error(format($$update public.ebooks set step = 4 where id = %L$$, :'E'), 'ebook_step_incomplete');
update public.ebooks set summary = 'Un guide pratique.', step = 4 where id = :'E';
select test.expect_error(format($$update public.ebooks set step = 5, length = 'short' where id = %L$$, :'E'), 'ebook_step_incomplete');
update public.ebooks set length = 'short', tone = 'Chaleureux', author_name = 'Awa', step = 5 where id = :'E';
select test.expect_error(format($$update public.ebooks set step = 6 where id = %L$$, :'E'), 'ebook_step_incomplete');

insert into public.ebook_chapters (ebook_id, position, title, brief) values
  (:'E', 1, 'Les bases', 'Matériel et principes'),
  (:'E', 2, 'Les recettes', 'Dix recettes'),
  (:'E', 3, 'Organiser sa semaine', 'Planification');
select test.check(
  (select bool_and(status = 'pending' and word_count = 0 and user_id = auth.uid()) from public.ebook_chapters where ebook_id = :'E'),
  'outline chapters start pending, owned by the user');
update public.ebooks set step = 6 where id = :'E';
update public.ebook_chapters set content = 'un deux trois' where ebook_id = :'E' and position = 1;
select test.check((select status = 'written' and word_count = 3 from public.ebook_chapters where ebook_id = :'E' and position = 1), 'manual content -> written, words counted');
update public.ebook_chapters set content = '' where ebook_id = :'E' and position = 1;
select test.check((select status = 'pending' and word_count = 0 from public.ebook_chapters where ebook_id = :'E' and position = 1), 'emptied chapter -> pending');
select test.expect_error(format($$update public.ebook_chapters set summary = 'x' where ebook_id = %L$$, :'E'), 'permission denied');

select array_agg(id order by position desc) as "REV" from public.ebook_chapters where ebook_id = :'E' \gset
select public.reorder_ebook_chapters(:'E', :'REV'::uuid[]);
select test.check(
  (select string_agg(title, ' | ' order by position) from public.ebook_chapters where ebook_id = :'E') = 'Organiser sa semaine | Les recettes | Les bases',
  'chapters reordered in one statement');
select test.expect_error(format($$select public.reorder_ebook_chapters(%L, array[(select id from public.ebook_chapters where ebook_id = %L limit 1)])$$, :'E', :'E'), 'invalid_chapter_order');

select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) from public.ebooks) = 0 and (select count(*) from public.ebook_chapters) = 0, 'B sees no ebook of A');
select test.expect_error(format($$select public.reorder_ebook_chapters(%L, %L::uuid[])$$, :'E', :'REV'), 'invalid_chapter_order');
select test.expect_error(format($$insert into public.ebook_chapters (ebook_id, position, title) values (%L, 9, 'intrus')$$, :'E'), 'row-level security|foreign key');

-- Writing starts: the bible locks what the text is written from
reset role;
set role service_role;
update public.ebooks set bible = '{"promise": "x"}' where id = :'E';
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error(format($$update public.ebooks set subject = 'Autre sujet' where id = %L$$, :'E'), 'ebook_locked');
select test.expect_error(format($$update public.ebooks set length = 'complete' where id = %L$$, :'E'), 'ebook_locked');
update public.ebooks set title = 'Cuisiner vite et bien' where id = :'E';
select test.expect_error(format($$update public.ebooks set step = 7 where id = %L$$, :'E'), 'ebook_step_incomplete');
reset role;
set role service_role;
update public.ebooks set written_at = now() where id = :'E';
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
update public.ebooks set step = 7 where id = :'E';
select test.expect_error(format($$update public.ebooks set cover_path = '%s/%s/ebook/covers/none.svg' where id = %L$$, :'A', :'P', :'E'), 'invalid_cover');
reset role;
insert into public.assets (user_id, project_id, kind, storage_path, mime_type)
values (:'A', :'P', 'image', :'A' || '/' || :'P' || '/ebook/covers/c1.svg', 'image/svg+xml');
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
update public.ebooks set cover_path = :'A' || '/' || :'P' || '/ebook/covers/c1.svg', step = 8 where id = :'E';
update public.ebooks set step = 9, export_template = 'elegant' where id = :'E';
select test.check((select step = 9 from public.ebooks where id = :'E'), 'all nine steps validated in order');
delete from public.ebook_chapters where ebook_id = :'E' and title = 'Les recettes';
select test.check((select count(*) from public.ebook_chapters where ebook_id = :'E') = 2, 'owner deletes a chapter');
reset role;

-- Long jobs hand over without consuming an attempt
set role service_role;
select (public.create_job(:'A', :'P', 'engine_test')).id as "J6" \gset
select count(*) as c from public.claim_jobs(20) \gset
select test.check((select attempts from public.jobs where id = :'J6') = 1, 'long job claimed as attempt 1');
select public.set_job_progress(:'J6', 1, 40, 'Chapitre 3 sur 8');
select test.expect_error(format($$select public.yield_job(%L, 2)$$, :'J6'), 'job_not_active');
select (public.yield_job(:'J6', 1)).status as yielded \gset
select test.check((select status = 'queued' and continuation and heartbeat_at is null from public.jobs where id = :'J6'), 'yield requeues as a continuation');
select test.check((select count(*) from public.claim_jobs(5) where id = :'J6') = 1, 'continuation claimed right away');
select test.check(
  (select attempts = 1 and progress = 40 and step = 'Chapitre 3 sur 8' and not continuation from public.jobs where id = :'J6'),
  'continuation keeps attempt, progress and step');
select public.fail_job(:'J6', 1, 'generation_failed', 'x', true) is not null as f \gset
select test.check((select status = 'queued' and not continuation from public.jobs where id = :'J6'), 'a failure is a fresh attempt, not a continuation');
reset role;
update public.jobs set attempts = 3, run_after = now(), status = 'running', heartbeat_at = now() where id = :'J6';
set role service_role;
select (public.yield_job(:'J6', 3)).status as y3 \gset
select test.check((select count(*) from public.claim_jobs(5) where id = :'J6') = 1, 'a continuation is claimed even at the last attempt');
select test.check((select attempts from public.jobs where id = :'J6') = 3, 'last attempt not exceeded');
select public.complete_job(:'J6', 3, '{}') is not null as done6 \gset

select (public.create_job(:'A', :'P', 'engine_test')).id as "J7" \gset
reset role;
select count(*) as before_kick from net.calls \gset
set role service_role;
select public.kick_job_runner();
reset role;
select test.check((select count(*) from net.calls) = :before_kick + 1, 'kick dispatches the runner at once when work is queued');
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error($$select public.kick_job_runner()$$, 'permission denied');
select test.expect_error(format($$select public.yield_job(%L, 1)$$, :'J7'), 'permission denied');
select test.check(
  (select (value ->> 'ebook_write_standard')::int = 30 and (value ->> 'ebook_titles')::int = 1 from public.settings where key = 'credit_costs'),
  'ebook generations are priced in settings');
reset role;
select test.check(
  (select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename in ('ebooks', 'ebook_chapters')) = 2,
  'ebooks and chapters published to realtime');

-- ===== Admins: named by the service role only, visible to the person concerned, audited
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error(format($$insert into public.admins (user_id) values (%L)$$, :'A'), 'permission denied');
select test.check((select count(*) from public.admins) = 0, 'a user cannot name themselves admin');
reset role;
set role service_role;
insert into public.admins (user_id) values (:'B');
reset role;
select test.check(
  (select count(*) from public.audit_log where action = 'admin.granted' and user_id = :'B') = 1,
  'naming an admin is audited');
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check((select count(*) from public.admins) = 0, 'a user does not see other admins');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) from public.admins) = 1, 'an admin sees their own designation');
select test.expect_error(format($$delete from public.admins where user_id = %L$$, :'B'), 'permission denied');
reset role;
set role service_role;
delete from public.admins where user_id = :'B';
reset role;
select test.check(
  (select count(*) from public.audit_log where action = 'admin.revoked' and user_id = :'B') = 1,
  'removing an admin is audited');

select test.check(
  (select (value ->> 'ad_visuals')::int = 6 and (value ->> 'copy_sales_page')::int = 4 and (value ->> 'copy_free')::int = 2
   from public.settings where key = 'credit_costs'),
  'visuals and copy generations are priced');

-- ===== Market watch (phase 5): admin-only settings and catalogue, ads read by members, server writes
reset role;
set role service_role;
insert into public.admins (user_id) values (:'B');
reset role;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check(not public.is_admin(), 'a member is not an admin');
select test.check((select count(*) from public.market_watch_config) = 0, 'members do not see the market watch settings');
select test.expect_error($$select public.request_market_watch()$$, 'admin_only');
select test.expect_error($$insert into public.ad_watch_keywords (keyword, country) values ('ebook', 'CI')$$, 'row-level security');
select test.expect_error($$insert into public.niches (name, market, keywords) values ('x', 'CI', array['ab'])$$, 'row-level security');

select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check(public.is_admin(), 'an admin is recognised');
update public.market_watch_config set long_running_days = 45, max_ads_per_keyword = 80;
select test.check((select long_running_days = 45 and max_ads_per_keyword = 80 from public.market_watch_config), 'the admin pilots the collection bounds');
select test.expect_error($$update public.market_watch_config set lease_until = now()$$, 'permission denied');
select test.expect_error($$update public.market_watch_config set max_ads_per_keyword = 5$$, 'market_watch_config_max_ads_per_keyword_check');
insert into public.niches (name, market, keywords, audience, published)
values ('Cuisine express', 'CI', array['recettes rapides', 'cuisine facile'], 'Étudiants', true);
insert into public.niches (name, market, keywords) values ('Brouillon', 'SN', array['brouillon']);
select id as "N1" from public.niches where name = 'Cuisine express' \gset
select test.check(
  (select count(*) from public.ad_watch_keywords where niche_id = :'N1') = 0,
  'a niche no longer registers keywords: niches come from the watch');
select test.check(
  (select count(*) from public.ad_watch_keywords where country = 'ALL' and market is not null and active) = 16,
  'the target keywords search the whole library, each for a market');
select test.check(
  (select collect_every_hours = 48 and max_pages_per_keyword = 2 and recheck_batch = 0 from public.market_watch_config),
  'the collection fits the source quota: every 2 days, 2 pages, no lookup per ad');
insert into public.ad_watch_keywords (keyword, country, market, kind) values ('Recettes rapides', 'CI', 'fr_africa', 'digital');
insert into public.ad_watch_keywords (keyword, country) values ('Recettes Rapides ', 'CI') on conflict do nothing;
select test.check(
  (select count(*) from public.ad_watch_keywords where lower(btrim(keyword)) = 'recettes rapides') = 1,
  'a keyword is watched once per market');
select test.expect_error($$insert into public.ad_watch_keywords (keyword, country, market) values ('x1', 'ALL', 'europe')$$, 'ad_watch_keywords_market_check');
select test.expect_error($$insert into public.ad_watch_keywords (keyword, country) values ('x2', 'Monde')$$, 'ad_watch_keywords_country_check');
select test.expect_error($$insert into public.niches (name, market, keywords) values ('x', 'France', array['ab'])$$, 'niches_market_check');
select test.expect_error($$insert into public.niches (name, market, keywords) values ('x', 'CI', array['ab','bc','cd','de','ef','fg'])$$, 'niches_keywords_check');
select test.expect_error(format($$update public.niches set score = 90 where id = %L$$, :'N1'), 'permission denied');

select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check((select count(*) from public.niches) = 1, 'members see published niches only');
insert into public.projects (name, niche, audience, niche_id) values ('Depuis une niche', 'Cuisine express', 'Étudiants', :'N1');
select test.check((select niche_id = :'N1' from public.projects where name = 'Depuis une niche'), 'a project can be created from a niche');
select test.expect_error($$insert into public.ads (source, source_ref, advertiser_name) values ('simulation', '1', 'x')$$, 'permission denied');

reset role;
set role service_role;
insert into public.ads (source, source_ref, advertiser_name, started_on, last_shown_on, last_seen_active_at, country, keywords)
values ('simulation', 'ref-1', 'Annonceur', '2026-10-01', '2026-10-30', now(), 'CI', array['recettes rapides']);
select test.expect_error($$insert into public.ads (source, source_ref, advertiser_name) values ('simulation', 'ref-1', 'Doublon')$$, 'duplicate key');
select test.expect_error($$insert into public.ads (source, source_ref, advertiser_name, started_on, last_shown_on) values ('simulation', 'ref-2', 'x', '2026-10-30', '2026-10-01')$$, 'ads_check');
reset role;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check(
  (select duration_days = 30 from public.ad_overview where source_ref = 'ref-1'),
  'duration counted from the first to the last day of delivery');
select test.expect_error(
  format($$insert into public.ad_analyses (user_id, project_id, job_id, source_kind, report) values (%L, %L, gen_random_uuid(), 'upload', '{}')$$, :'A', :'P'),
  'permission denied');
insert into storage.objects (bucket_id, name) values ('assets', :'A' || '/' || :'P' || '/competition/uploads/c1.jpg');
select test.check((select count(*) from storage.objects where name like '%/competition/uploads/c1.jpg') = 1, 'owner uploads a screenshot to analyse');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/competition/uploads/c.jpg')$$, :'A', :'PB'), 'row-level security');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('ad-creatives', '%s/1.jpg')$$, :'A'), 'row-level security');

-- Scheduling: one worker at a time, only when something is due
reset role;
select count(*) as mw0 from net.calls \gset
select private.dispatch_market_watch();
select test.check(
  (select count(*) from net.calls) = :mw0 + 1
    and (select url from net.calls order by id desc limit 1) = 'https://example.invalid/functions/v1/market-watch',
  'due keywords -> one call to market-watch, next to job-run');
set role service_role;
select public.claim_market_watch(600) as claimed \gset
select test.check(:'claimed'::boolean, 'a worker takes the lease');
select test.check((select public.claim_market_watch(600)) is null, 'a second worker is refused while the lease runs');
reset role;
select count(*) as mw1 from net.calls \gset
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw1, 'no call while a worker holds the lease');
set role service_role;
select public.release_market_watch(true);
reset role;
update public.market_watch_config set enabled = false;
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw1, 'a disabled market watch makes no call');
update public.market_watch_config set enabled = true;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select public.request_market_watch();
reset role;
select test.check((select run_requested_at is not null from public.market_watch_config), 'an admin request is recorded');
select test.check((select count(*) from net.calls) = :mw1 + 1, 'an admin request dispatches at once');
select test.check((select count(*) from cron.job where jobname = 'market-watch-dispatch') = 1, 'market watch scheduled');
select test.check((select (value ->> 'ad_analysis')::int = 3 from public.settings where key = 'credit_costs'), 'analysis priced');

-- Sources never mix: demonstration data never wakes or feeds the real source
reset role;
update public.market_watch_config set run_requested_at = null, current_source = 'ad_library';
update public.ad_watch_keywords set last_collected_at = now(), last_source = 'ad_library';
update public.niches set trends_checked_at = now();
update public.ads set last_checked_at = now() - interval '30 days', stopped = false where source = 'simulation';
select count(*) as mw2 from net.calls \gset
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw2, 'stale ads of another source do not wake the worker');
update public.market_watch_config set current_source = 'simulation';
update public.ad_watch_keywords set last_source = 'simulation';
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw2, 'looking stored ads up again is off by default: no request spent');
update public.market_watch_config set recheck_batch = 20;
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw2 + 1, 'stale ads of the source in use are looked up again when the admin allows it');
update public.market_watch_config set recheck_batch = 0;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check(public.current_ad_source() = 'simulation', 'members know which source the listed ads come from');
select test.expect_error($$update public.market_watch_config set current_source = 'x'$$, 'permission denied');
reset role;

-- A niche whose keywords change is measured again, never shown with the old score
reset role;
update public.niches set score = 70, score_reasons = '[{"source":"ads","points":35,"text":"x"}]', missing_sources = '{}',
  trends_checked_at = now() where id = :'N1';
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
update public.niches set audience = 'Familles' where id = :'N1';
select test.check((select score = 70 from public.niches where id = :'N1'), 'editing the audience keeps the measures');
update public.niches set keywords = array['repas express'] where id = :'N1';
select test.check(
  (select score is null and score_reasons = '[]'::jsonb and trends_checked_at is null and scored_at is null
          and missing_sources = array['trends']
   from public.niches where id = :'N1'),
  'new searches clear the score until they are measured');
reset role;

-- Watch: the sorting and the niches it proposes
update public.market_watch_config set run_requested_at = null, source_paused_until = now() + interval '1 hour';
update public.ad_watch_keywords set last_collected_at = null;
select count(*) as mw3 from net.calls \gset
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw3, 'a paused source wakes no worker for its keywords');
set role service_role;
insert into public.ads (source, source_ref, advertiser_name, market, kind, last_seen_active_at)
values ('simulation', 'watch-1', 'Académie Excel', 'fr_africa', 'digital', now());
select id as "WA" from public.ads where source_ref = 'watch-1' \gset
reset role;
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw3 + 1, 'ads to sort wake the worker, even while the source is paused');
update public.market_watch_config set sort_paused_until = now() + interval '1 hour';
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw3 + 1, 'a paused sorting wakes no worker');
set role service_role;
select public.ads_sort_failed(array[:'WA']::uuid[]);
select public.ads_sort_failed(array[:'WA']::uuid[]);
select public.ads_sort_failed(array[:'WA']::uuid[]);
reset role;
update public.market_watch_config set sort_paused_until = null;
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw3 + 1, 'an ad left aside after three tries wakes no worker');
set role service_role;
insert into public.niches (name, market, market_group, keywords, published)
values ('Excel et bureautique', 'CI', 'fr_africa', array['formation excel'], false);
select id as "WN" from public.niches where name = 'Excel et bureautique' \gset
select test.expect_error($$insert into public.niches (name, market, market_group, keywords) values ('excel et bureautique ', 'CI', 'fr_africa', array['x1'])$$, 'niches_group_name_unique');
update public.ads set relevant = true, niche_id = :'WN', classified_at = now(), product_type = 'formation' where id = :'WA';
reset role;
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw3 + 2, 'a niche never measured wakes the worker');
update public.niches set scored_at = now() where id = :'WN';
select count(*) as mw4 from net.calls \gset
select private.dispatch_market_watch();
select test.check((select count(*) from net.calls) = :mw4, 'a niche measured today does not');
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check((select count(*) from public.niches where id = :'WN') = 0, 'a proposed niche is hidden from members');
select test.expect_error($$select * from public.admin_watch_keyword_stats()$$, 'admin_only');
select test.check((select relevant and niche_id = :'WN' from public.ad_overview where id = :'WA'), 'members read the sorting of an ad');
select test.expect_error(format($$select public.ads_sort_failed(array[%L]::uuid[])$$, :'WA'), 'permission denied');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
update public.niches set dismissed_at = now() where id = :'WN';
select test.check((select dismissed_at is not null from public.niches where id = :'WN'), 'an admin turns a proposed niche down');
select test.expect_error(format($$update public.niches set published = true where id = %L$$, :'WN'), 'niches_dismissed_unpublished');
reset role;
update public.market_watch_config set current_source = 'simulation';
update public.ads set keywords = array['mychariow'] where id = :'WA';
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check(
  (select ads = 1 and kept = 1 from public.admin_watch_keyword_stats() where keyword = 'mychariow'),
  'the admin sees what each keyword brings and what the sorting kept');
update public.niches set dismissed_at = null, published = true where id = :'WN';
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check((select count(*) from public.niches where id = :'WN') = 1, 'a validated niche is published to members');
reset role;
update public.market_watch_config set source_paused_until = null;
update public.ad_watch_keywords set last_collected_at = now();

-- ===== Videos (phase 6): the asset exists before the render, is completed with the debit or closed on failure
reset role;
select public.grant_credits(:'A', 200, 'test vidéos') is not null as gv \gset
select (public.create_job(:'A', :'P', 'video_avatar', '{}')).id as "V1" \gset
update public.jobs set run_after = now() - interval '1 second' where id = :'V1';
select count(*) as cv from public.claim_jobs(20, 'media-run') \gset
set role service_role;
select (public.begin_job_asset(:'V1', 1, 'video', 'Vidéo avatar', :'A' || '/' || :'P' || '/videos/' || :'V1' || '/video.mp4', '{"mode":"avatar"}')).id as "VA" \gset
select test.check((select public.begin_job_asset(:'V1', 1, 'video', 'x', null, '{}')).id = :'VA', 'the pending asset is created once per job');
select test.check((select status = 'pending' and storage_path like '%/video.mp4' from public.assets where id = :'VA'), 'the asset exists before the render, as pending');
select public.set_job_asset_content(:'V1', 1, '{"render":{"ref":"task-1"}}') is not null as sc \gset
select test.check((select content -> 'render' ->> 'ref' = 'task-1' and content ->> 'mode' = 'avatar' from public.assets where id = :'VA'), 'the render reference is stored on the asset at once');
select test.expect_error(format($$select public.set_job_asset_content(%L, 2, '{}')$$, :'V1'), 'job_not_active');
select (public.yield_job(:'V1', 1, 30)).run_after > now() + interval '25 seconds' as delayed \gset
select test.check(:'delayed'::boolean, 'a job waiting for a render comes back later');
reset role;
update public.jobs set run_after = now() - interval '1 second' where id = :'V1';
select count(*) as cv2 from public.claim_jobs(20, 'media-run') \gset
set role service_role;
select test.check((select attempts = 1 from public.jobs where id = :'V1'), 'waiting for a render is not a new attempt');
select test.expect_error(format($$select public.complete_job(%L, 1, '{}', '[{"id":"00000000-0000-0000-0000-000000000000","mime_type":"video/mp4"}]')$$, :'V1'), 'asset_not_pending');
select public.complete_job(:'V1', 1, '{"done":true}', jsonb_build_array(jsonb_build_object('id', :'VA', 'mime_type', 'video/mp4', 'size_bytes', 1234))) is not null as cj \gset
select test.check((select status = 'ready' and size_bytes = 1234 and mime_type = 'video/mp4' and content -> 'render' ->> 'ref' = 'task-1' from public.assets where id = :'VA'), 'the asset is completed with the debit');
select test.check((select coalesce(sum(amount), 0) = -40 from public.credit_transactions where job_id = :'V1'), 'the avatar video is debited once');
reset role;
select (public.create_job(:'A', :'P', 'video_motion', '{}')).id as "V2" \gset
update public.jobs set run_after = now() - interval '1 second', max_attempts = 1 where id = :'V2';
select count(*) as cv3 from public.claim_jobs(20, 'media-run') \gset
set role service_role;
select (public.begin_job_asset(:'V2', 1, 'video', 'Vidéo', null, '{"mode":"motion"}')).id as "VB" \gset
select public.fail_job(:'V2', 1, 'generation_failed', 'La génération n''a pas abouti.', true) is not null as fv \gset
select test.check((select status = 'failed' from public.assets where id = :'VB'), 'a final failure closes the pending asset');
select test.check((select coalesce(sum(amount), 0) = 0 from public.credit_transactions where job_id = :'V2'), 'a failed video costs nothing');
reset role;
select test.check((select (value ->> 'video_avatar')::int > 5 * (value ->> 'video_motion')::int from public.settings where key = 'credit_costs'), 'the avatar video is priced well above motion design');

-- Scripts: written by the server, edited by the owner only, always well-formed
set role service_role;
insert into public.video_scripts (user_id, project_id, title, scenes)
values (:'A', :'P', 'Script', '[{"on_screen":"Accroche","voiceover":"Bonjour."},{"on_screen":"Commandez","voiceover":"Commandez maintenant."}]');
reset role;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
update public.video_scripts set scenes = '[{"on_screen":"Nouvelle accroche","voiceover":"Une voix."},{"on_screen":"Fin","voiceover":"Merci."},{"on_screen":"CTA","voiceover":"Commandez."}]' where project_id = :'P';
select test.check((select jsonb_array_length(scenes) = 3 from public.video_scripts where project_id = :'P'), 'the owner edits the script');
select test.expect_error(format($$update public.video_scripts set scenes = '[{"on_screen":"Seule","voiceover":"x"}]' where project_id = %L$$, :'P'), 'video_scripts_scenes_check');
select test.expect_error(format($$update public.video_scripts set scenes = '[{"on_screen":"","voiceover":"x"},{"on_screen":"b","voiceover":"y"}]' where project_id = %L$$, :'P'), 'video_scripts_scenes_check');
-- About 80 seconds of speech at most: three voice-overs of 450 characters are refused.
select test.expect_error(format($$update public.video_scripts set scenes = (select jsonb_agg(jsonb_build_object('on_screen', 'Texte', 'voiceover', repeat('x', 450))) from generate_series(1, 3)) where project_id = %L$$, :'P'), 'video_scripts_scenes_check');
select test.expect_error(format($$update public.video_scripts set project_id = %L where project_id = %L$$, :'PB', :'P'), 'permission denied');
select test.expect_error($$insert into public.video_scripts (user_id, project_id, title, scenes) values (auth.uid(), gen_random_uuid(), 'x', '[]')$$, 'permission denied');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) from public.video_scripts) = 0, 'scripts are private');

-- Avatars and cloned voices: the reference at the service never reaches the browser
reset role;
set role service_role;
insert into public.video_avatars (user_id, name, photo_path, ref) values (:'A', 'Moi', :'A' || '/' || :'P' || '/videos/sources/p.jpg', 'ref-avatar');
insert into public.voice_clones (user_id, name, sample_path, ref) values (:'A', 'Ma voix', :'A' || '/' || :'P' || '/videos/sources/s.webm', 'ref-voice');
reset role;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check((select count(*) from (select id, name from public.video_avatars) a) = 1, 'the owner lists own avatars');
select test.expect_error($$select ref from public.video_avatars$$, 'permission denied');
select test.expect_error($$select ref from public.voice_clones$$, 'permission denied');
select test.expect_error($$insert into public.voice_clones (user_id, name, sample_path, ref) values (auth.uid(), 'x', 'y', 'z')$$, 'permission denied');
insert into storage.objects (bucket_id, name) values ('assets', :'A' || '/' || :'P' || '/videos/sources/voix.webm');
select test.check((select count(*) from storage.objects where name like '%/videos/sources/voix.webm') = 1, 'owner uploads a voice sample');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/videos/sources/x.exe')$$, :'A', :'P'), 'row-level security');
select test.expect_error(format($$insert into storage.objects (bucket_id, name) values ('assets', '%s/%s/videos/sources/x.jpg')$$, :'A', :'PB'), 'row-level security');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) from (select id from public.voice_clones) v) = 0, 'cloned voices are private');
reset role;

-- ===== Motion renderer: address and secret from the vault, for the service role only
select test.check((select count(*) from public.motion_renderer()) = 0, 'motion renderer not configured without its address');
select vault.create_secret('https://render.example.invalid/api/render-motion', 'motion_render_url');
select test.check(
  (select url = 'https://render.example.invalid/api/render-motion' and length(secret) = 64 from public.motion_renderer()),
  'motion renderer address and generated secret');
set role authenticated;
select test.expect_error('select * from public.motion_renderer()', 'permission denied');
reset role;

-- ===== Workers: the video module runs on media-run, everything else on job-run
reset role;
select test.check(private.job_worker('video_motion') = 'media-run' and private.job_worker('voice_clone') = 'media-run'
  and private.job_worker('ebook_titles') = 'job-run' and private.job_worker('ad_visuals') = 'job-run', 'each kind has its worker');
update public.jobs set run_after = now() + interval '1 day' where status = 'queued';
update public.jobs set heartbeat_at = now() where status = 'running';
select (public.create_job(:'A', :'P', 'video_script', '{}')).id as "W1" \gset
select (public.create_job(:'A', :'P', 'engine_test', '{}')).id as "W2" \gset
update public.jobs set run_after = now() - interval '1 second' where id in (:'W1', :'W2');
delete from net.calls;
select private.dispatch_job_runner();
select test.check((select count(*) = 2 and bool_or(url like '%/functions/v1/media-run') and bool_or(url like '%/functions/v1/job-run') from net.calls),
  'the dispatcher wakes each worker that has work');
select test.check((select array_agg(id) = array[:'W2'::uuid] from public.claim_jobs(20)), 'job-run never takes a video job');
select test.check((select array_agg(id) = array[:'W1'::uuid] from public.claim_jobs(20, 'media-run')), 'media-run takes the video job');
delete from net.calls;
select private.dispatch_job_runner();
select test.check((select count(*) from net.calls) = 0, 'nothing due -> no call');

-- ===== Phase 7: back-office, payments, support, notifications, e-mails, monitoring
reset role;
select set_config('request.jwt.claims', '', false);
\set D '00000000-0000-0000-0000-00000000000d'
\set E '00000000-0000-0000-0000-00000000000e'
insert into auth.users (id, email) values (:'D', 'd@example.test'), (:'E', 'e@example.test');
update public.jobs set run_after = now() + interval '1 day' where status = 'queued';
update public.jobs set heartbeat_at = now() where status = 'running';
select test.check((select count(*) from public.admins where user_id = :'B') = 1, 'B is the admin of these tests');

-- Settings: admins only, checked, audited with the admin as actor
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error($$select public.admin_update_setting('offers', '{}')$$, 'admin_only');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.expect_error($$select public.admin_update_setting('offers', '{"currency":"XOF","access":{"price_fcfa":5000.5,"credits":10},"packs":[]}')$$, 'invalid_setting');
select test.expect_error($$select public.admin_update_setting('offers', '{"currency":"EUR","access":{"price_fcfa":5000,"credits":10},"packs":[]}')$$, 'invalid_setting');
select test.expect_error($$select public.admin_update_setting('offers', '{"currency":"XOF","access":{"price_fcfa":5000,"credits":10},"packs":[{"id":"a","label":"A","credits":10,"price_fcfa":1000},{"id":"a","label":"B","credits":20,"price_fcfa":1500}]}')$$, 'invalid_setting');
select public.admin_update_setting('offers', '{"currency":"XOF","access":{"price_fcfa":10000,"credits":30},"packs":[{"id":"starter","label":"Découverte","credits":50,"price_fcfa":5000}]}') is not null as o \gset
select test.expect_error($$select public.admin_update_setting('providers', '{"payment":"nope"}')$$, 'unknown_provider');
select test.expect_error($$select public.admin_update_setting('secret_stuff', '{}')$$, 'invalid_setting');
select test.expect_error($$select public.admin_update_setting('providers', '{"text":"simulation","payment":"saspay"}')$$, 'invalid_setting');
select public.admin_update_setting('channels', '{"payment":"saspay","email":"resend"}') is not null as pv \gset
select test.check((select public.admin_provider_settings() -> 'active' ->> 'payment') = 'saspay', 'admins see the active providers of every service');
reset role;
select test.check((select actor_id = :'B' and details -> 'new' -> 'access' ->> 'price_fcfa' = '10000' from public.audit_log
  where action in ('settings.insert', 'settings.update') and details ->> 'key' = 'offers' order by id desc limit 1), 'a settings change is audited with the admin as actor');
set role anon;
select set_config('request.jwt.claims', '', false);
select test.check((select count(*) from public.settings where key in ('offers', 'modules', 'credit_costs')) = 3, 'visitors read the public settings (prices, modules)');
select test.check((select count(*) from public.settings where key in ('providers', 'channels')) = 0, 'visitors never read the providers');
reset role;

-- Modules switched off refuse their generations
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select public.admin_update_setting('modules', '{"ebook":true,"visuals":true,"videos":false,"copy":true,"competition":true,"niches":true}') is not null as m \gset
reset role;
set role service_role;
select test.expect_error(format($$select public.create_job(%L, %L, 'video_script', '{}')$$, :'A', :'P'), 'module_disabled');
reset role;
update public.settings set value = value || '{"videos": true}' where key = 'modules';

-- Blocking: no access at once, no new session, reason mandatory, admins cannot be blocked
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.expect_error(format($$select public.admin_set_blocked(%L, true, 'x')$$, :'A'), 'reason_required');
select test.expect_error(format($$select public.admin_set_blocked(%L, true, 'Fraude à la carte')$$, :'B'), 'cannot_block_admin');
select public.admin_set_blocked(:'A', true, 'Fraude à la carte bancaire') is null as blk \gset
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check(not public.has_access(), 'a blocked user loses access at once');
reset role;
select test.check((select banned_until = 'infinity' from auth.users where id = :'A'), 'a blocked user cannot sign in again');
set role service_role;
select test.expect_error(format($$select public.create_job(%L, %L, 'engine_test', '{"topic":"x"}')$$, :'A', :'P'), 'access_denied');
reset role;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select public.admin_set_blocked(:'A', false, 'Vérification faite, compte légitime') is null as unblk \gset
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.check(public.has_access(), 'unblocking restores the access the user had');
select test.expect_error(format($$select public.admin_set_blocked(%L, true, 'Je me bloque moi-même')$$, :'B'), 'admin_only');
reset role;
select test.check((select count(*) from public.audit_log where action in ('account.blocked', 'account.unblocked') and actor_id = :'B') = 2, 'blocking is audited');

-- Users list: admins only
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error($$select * from public.admin_list_users()$$, 'admin_only');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select count(*) >= 4 and bool_or(email = 'd@example.test') from public.admin_list_users()), 'admins list users with their e-mail');
select test.check((select count(*) = 1 from public.admin_list_users('e@example')), 'the user list can be searched');

-- Manual adjustment: mandatory reason, idempotent, never below zero, audited, notified
select test.expect_error(format($$select public.admin_adjust_credits(%L, 10, '', gen_random_uuid())$$, :'D'), 'reason_required');
select public.admin_adjust_credits(:'D', 25, 'Geste commercial après incident', '11111111-1111-1111-1111-111111111111') as adj1 \gset
select public.admin_adjust_credits(:'D', 25, 'Geste commercial après incident', '11111111-1111-1111-1111-111111111111') as adj2 \gset
select test.check(:'adj1' = :'adj2', 'the same adjustment key gives the same transaction');
select test.expect_error(format($$select public.admin_adjust_credits(%L, 30, 'Autre montant', '11111111-1111-1111-1111-111111111111')$$, :'D'), 'idempotency_conflict');
select test.expect_error(format($$select public.admin_adjust_credits(%L, -26, 'Correction erronée', gen_random_uuid())$$, :'D'), 'insufficient_credits');
select public.admin_adjust_credits(:'D', -5, 'Correction de saisie', gen_random_uuid()) is not null as adj3 \gset
reset role;
select test.check((select sum(amount) = 20 from public.credit_transactions where user_id = :'D'), 'adjustments move the ledger, once');
select test.check((select count(*) = 2 and bool_and(actor_id = :'B' and details ? 'reason') from public.audit_log where action = 'credits.adjusted' and user_id = :'D'),
  'each adjustment is audited with its reason');
select test.check((select count(*) = 2 from public.notifications where user_id = :'D' and kind = 'credits'), 'the user is told about adjustments');
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'A')::text, false);
select test.expect_error(format($$select public.admin_adjust_credits(%L, 100, 'Je me fais un cadeau', gen_random_uuid())$$, :'A'), 'admin_only');
select test.expect_error(format($$insert into public.credit_transactions (user_id, kind, amount, idempotency_key) values (%L, 'adjustment', 100, gen_random_uuid())$$, :'A'), 'permission denied');
reset role;

-- Payments: price from settings, idempotent start, credited only by confirmation, once, for the right amount
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'D')::text, false);
select test.expect_error(format($$select * from public.start_payment(%L, 'access', gen_random_uuid(), 'saspay')$$, :'D'), 'permission denied');
select test.expect_error(format($$select public.confirm_payment(gen_random_uuid(), 1, 'XOF', 't')$$), 'permission denied');
reset role;
set role service_role;
select test.expect_error(format($$select * from public.start_payment(%L, 'pack:starter', gen_random_uuid(), 'saspay')$$, :'D'), 'access_required');
select (r.payment).id as "PAY1", r.created as c1 from public.start_payment(:'D', 'access', '22222222-2222-2222-2222-222222222222', 'saspay') r \gset
select (r.payment).id as "PAY1b", r.created as c2 from public.start_payment(:'D', 'access', '22222222-2222-2222-2222-222222222222', 'saspay') r \gset
select test.check(:'PAY1' = :'PAY1b' and :'c1'::boolean and not :'c2'::boolean, 'the same payment key returns the same payment, opened once');
select test.check((select amount_fcfa = 10000 and credits = 30 and grants_access and currency = 'XOF' from public.payments where id = :'PAY1'), 'the price comes from the settings');
select test.expect_error(format($$select * from public.start_payment(%L, 'pack:starter', '22222222-2222-2222-2222-222222222222', 'saspay')$$, :'D'), 'idempotency_conflict');
select public.attach_payment_session(:'PAY1', 'sess-1', 'https://pay.example/checkout/abc') is null as att \gset
select test.check((select status = 'failed' and failure_reason = 'amount_mismatch' from public.confirm_payment(:'PAY1', 100, 'XOF', 'TXN-1')), 'a wrong amount is never credited');
reset role;
select test.check((select not has_access from public.profiles where id = :'D'), 'no access after a mismatched payment');
set role service_role;
select (r.payment).id as "PAY2" from public.start_payment(:'D', 'access', gen_random_uuid(), 'saspay') r \gset
select public.attach_payment_session(:'PAY2', 'sess-2', 'https://pay.example/checkout/def') is null as att2 \gset
select (public.confirm_payment(:'PAY2', 10000, 'XOF', 'TXN-2')).status as st \gset
select (public.confirm_payment(:'PAY2', 10000, 'XOF', 'TXN-2')).status as st2 \gset
reset role;
select test.check(:'st' = 'paid' and :'st2' = 'paid', 'a confirmed payment stays paid when confirmed again');
select test.check((select has_access from public.profiles where id = :'D'), 'the access payment grants access');
select test.check((select count(*) = 1 and sum(amount) = 30 from public.credit_transactions where user_id = :'D' and kind = 'purchase'), 'its credits are added once');
select test.check((select count(*) = 1 from public.audit_log where action = 'payment.confirmed' and entity_id = :'PAY2'), 'the confirmation is audited');
select test.check((select count(*) = 1 from public.email_outbox where user_id = :'D' and template = 'payment_confirmed'), 'a receipt e-mail is queued once');
select test.check((select count(*) = 1 from public.email_outbox where user_id = :'D' and template = 'access_granted'), 'a welcome e-mail is queued');
set role service_role;
select test.expect_error(format($$select * from public.start_payment(%L, 'access', gen_random_uuid(), 'saspay')$$, :'D'), 'already_has_access');
select (r.payment).id as "PAY3" from public.start_payment(:'D', 'pack:starter', gen_random_uuid(), 'saspay') r \gset
select public.close_payment(:'PAY3', 'cancelled', 'expired') is null as cl \gset
select test.check((select status = 'cancelled' from public.confirm_payment(:'PAY3', 5000, 'XOF', 'TXN-3')) is false, 'a closed payment can still be confirmed if the provider says it is paid');
reset role;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'E')::text, false);
select test.check((select count(*) from public.payments) = 0, 'payments are private');
select set_config('request.jwt.claims', json_build_object('sub', :'D')::text, false);
select test.check((select count(*) from public.payments) = 3, 'the buyer sees their payments');
select test.expect_error($$select provider_session from public.payments$$, 'permission denied');
select test.check((select bool_and(payment_label is not null) from public.credit_history where kind = 'purchase'), 'the history names what was bought');
reset role;

-- Support: the author is always the signed-in user
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'D')::text, false);
select public.open_ticket('Mon paiement', 'Bonjour, mon paiement est-il passé ?') as "T1" \gset
select set_config('request.jwt.claims', json_build_object('sub', :'E')::text, false);
select test.check((select count(*) from public.support_tickets) = 0, 'tickets are private');
select test.expect_error(format($$select public.reply_ticket(%L, 'Je réponds à la place de D')$$, :'T1'), 'ticket_not_found');
select test.expect_error(format($$insert into public.support_messages (ticket_id, from_staff, body) values (%L, true, 'faux support')$$, :'T1'), 'permission denied');
select test.expect_error(format($$select public.admin_reply_ticket(%L, 'Je ne suis pas admin')$$, :'T1'), 'admin_only');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select public.admin_reply_ticket(:'T1', 'Oui, votre paiement est confirmé.') is null as rep \gset
select test.check((select status = 'answered' from public.support_tickets where id = :'T1'), 'an answered ticket says so');
select set_config('request.jwt.claims', json_build_object('sub', :'D')::text, false);
select test.check((select count(*) = 2 and bool_or(from_staff) from public.support_messages where ticket_id = :'T1'), 'the user sees the answer');
select public.reply_ticket(:'T1', 'Merci !') is null as rep2 \gset
select test.check((select status = 'open' from public.support_tickets where id = :'T1'), 'a reply from the user reopens the ticket');
select test.check((select count(*) >= 1 from public.notifications where kind = 'support'), 'the user is told the support answered');
select public.mark_notifications_read() >= 1 as mr \gset
select test.check((select count(*) = 0 from public.notifications where read_at is null), 'notifications can be marked as read');
select set_config('request.jwt.claims', json_build_object('sub', :'E')::text, false);
select test.check((select count(*) from public.notifications) = 0, 'notifications are private');
reset role;
select test.check((select count(*) = 1 from public.email_outbox where user_id = :'D' and template = 'ticket_answered'), 'the support answer is e-mailed');

-- E-mails: claimed by the sender, retried, then given up
delete from net.calls;
select private.dispatch_email_sender();
select test.check((select count(*) = 1 and bool_and(url like '%/functions/v1/email-send') from net.calls), 'waiting e-mails wake the sender');
set role service_role;
select count(*) as claimed from public.claim_emails(10) \gset
select test.check(:claimed >= 3, 'the sender takes the waiting e-mails');
select test.check((select count(*) from public.claim_emails(10)) = 0, 'an e-mail being sent is not taken twice');
select public.finish_email(id, true) from public.email_outbox where template = 'payment_confirmed';
select public.finish_email(id, false, 'service down') from public.email_outbox where template = 'access_granted';
reset role;
select test.check((select bool_and(status = 'sent' and sent_at is not null) from public.email_outbox where template = 'payment_confirmed'), 'a sent e-mail is marked sent');
select test.check((select bool_and(status = 'pending' and last_error = 'service down') from public.email_outbox where template = 'access_granted'), 'a failed e-mail is tried again');
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'D')::text, false);
select test.expect_error($$select * from public.email_outbox$$, 'permission denied');
reset role;

-- Monitoring: admins only; anomalies notify the admins once per hour
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'D')::text, false);
select test.expect_error($$select public.admin_monitoring()$$, 'admin_only');
select set_config('request.jwt.claims', json_build_object('sub', :'B')::text, false);
select test.check((select public.admin_monitoring() ?& array['failed_jobs_24h', 'stuck_jobs', 'crons', 'payments', 'emails']), 'admins see the monitoring');
reset role;
insert into cron.job_run_details (jobid, status, return_message, start_time, end_time)
select jobid, 'failed', 'boom', now() - interval '5 minutes', now() from cron.job where jobname = 'job-run-dispatch';
select private.monitoring_check();
select private.monitoring_check();
select test.check((select count(*) = 1 from public.notifications where user_id = :'B' and kind = 'monitoring' and title like 'Une tâche planifiée%'),
  'a failing cron notifies the admins, once');
update auth.users set email = 'admin@example.test' where id = :'B';
delete from private.monitoring_alerts;
select private.monitoring_check();
select test.check((select count(*) >= 1 from public.email_outbox where template = 'monitoring_alert' and to_email = 'admin@example.test'), 'the admins are e-mailed about it');
select test.check((select count(*) = 2 from cron.job where jobname in ('email-dispatch', 'monitoring-check')), 'e-mails and monitoring are scheduled');

-- Dictation: access checked, quota per account, service role only
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000d2');
update public.profiles set has_access = true where id = '00000000-0000-0000-0000-0000000000d1';
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1')::text, false);
select test.expect_error($$select public.claim_dictation('00000000-0000-0000-0000-0000000000d1')$$, 'permission denied');
reset role;
set role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select test.check(public.claim_dictation('00000000-0000-0000-0000-0000000000d2') = 'access_denied', 'no dictation without access');
select test.check(public.claim_dictation('00000000-0000-0000-0000-0000000000d1') = 'ok', 'a member can dictate');
select public.claim_dictation('00000000-0000-0000-0000-0000000000d1') from generate_series(1, 28);
select test.check(public.claim_dictation('00000000-0000-0000-0000-0000000000d1') = 'ok', '30 dictations in an hour');
select test.check(public.claim_dictation('00000000-0000-0000-0000-0000000000d1') = 'quota_exceeded', 'the 31st waits');
reset role;
select test.check((select count(*) = 30 from private.dictations where user_id = '00000000-0000-0000-0000-0000000000d1'), 'only accepted dictations are counted');
update private.dictations set created_at = now() - interval '3 days' where user_id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set blocked_at = now(), blocked_reason = 'test' where id = '00000000-0000-0000-0000-0000000000d1';
set role service_role;
select test.check(public.claim_dictation('00000000-0000-0000-0000-0000000000d1') = 'access_denied', 'a blocked account cannot dictate');
reset role;
update public.profiles set blocked_at = null, blocked_reason = null where id = '00000000-0000-0000-0000-0000000000d1';
set role service_role;
select test.check(public.claim_dictation('00000000-0000-0000-0000-0000000000d1') = 'ok', 'the quota frees up with time');
reset role;
select test.check((select count(*) = 1 from private.dictations where user_id = '00000000-0000-0000-0000-0000000000d1'), 'old dictations are forgotten');

\echo ALL TESTS PASSED
