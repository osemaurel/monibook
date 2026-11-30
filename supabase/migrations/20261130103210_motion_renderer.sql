-- The motion renderer (our own function on the web host) is called by job-run with a shared
-- secret. Both live in the vault: the secret is generated here; the renderer's address
-- ('motion_render_url') depends on the environment and is set apart. Without them, job-run makes
-- demonstration videos.

select vault.create_secret(
  replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  'motion_render_secret',
  'Authenticates job-run to the motion renderer'
)
where not exists (select 1 from vault.secrets where name = 'motion_render_secret');

create function public.motion_renderer()
returns table (url text, secret text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.decrypted_secret, s.decrypted_secret
  from vault.decrypted_secrets u
  cross join vault.decrypted_secrets s
  where u.name = 'motion_render_url'
    and s.name = 'motion_render_secret';
$$;

revoke execute on function public.motion_renderer() from public, anon, authenticated;
grant execute on function public.motion_renderer() to service_role;
