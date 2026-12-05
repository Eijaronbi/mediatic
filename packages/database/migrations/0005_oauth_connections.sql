-- 0005_oauth_connections.sql
-- mediatic — OAuth round trip state, refresh tokens and connection verification
--
-- A connection row is the anchor for the OAuth authorization-code flow: the
-- state hash and the PKCE verifier live on it until the callback completes,
-- and the refresh token is stored next to the access token, both encrypted.

alter table public.integration_connections
  add column if not exists token_refresh_ciphertext text,
  add column if not exists token_refresh_iv text,
  add column if not exists token_refresh_auth_tag text,
  add column if not exists oauth_state_hash text,
  add column if not exists oauth_state_expires_at timestamptz,
  add column if not exists oauth_code_verifier text,
  add column if not exists last_verified_at timestamptz;

create index if not exists integration_connections_state_idx
  on public.integration_connections (oauth_state_hash)
  where oauth_state_hash is not null;

comment on column public.integration_connections.oauth_state_hash is
  'SHA-256 hash of the single-use OAuth state value';
comment on column public.integration_connections.oauth_code_verifier is
  'PKCE code verifier, stored only for the duration of the authorization';
comment on column public.integration_connections.token_refresh_ciphertext is
  'Encrypted refresh token, never exposed to the browser';

-- Ask PostgREST to reload its schema cache so the new columns are served.
do $$
begin
  perform pg_notify('pgrst', 'reload schema');
exception
  when others then null;
end
$$;
