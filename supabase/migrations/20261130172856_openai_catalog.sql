-- Text and images can now be produced by a connected service: the back-office offers its adapter
-- next to the simulation. The key stays an Edge Function secret.

create or replace function private.provider_catalog()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select '{
    "text": ["simulation", "openai"],
    "image": ["simulation", "openai"],
    "video": ["simulation"],
    "voice": ["simulation"],
    "ads": ["simulation", "searchapi"],
    "payment": ["saspay"],
    "email": ["resend"]
  }'::jsonb;
$$;
