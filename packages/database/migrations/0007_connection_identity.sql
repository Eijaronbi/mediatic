-- 0007_connection_identity.sql
-- mediatic — records which provider account a credential belongs to.
--
-- After an authorization round trip the API asks the provider who the token
-- belongs to. The answer is stored in its own columns rather than in the
-- metadata object, because the metadata object is not exposed to the tenant
-- role: it can hold internal values, and the tenant role only ever sees the
-- descriptive columns of a connection.

alter table public.integration_connections
  add column if not exists authorized_account_id text,
  add column if not exists authorized_account_name text;

revoke select on public.integration_connections from anon, authenticated;

grant select (
  id,
  tenant_id,
  workspace_id,
  provider,
  platform,
  external_account_id,
  display_name,
  scopes,
  status,
  token_expires_at,
  last_synced_at,
  last_verified_at,
  last_error,
  authorized_account_id,
  authorized_account_name,
  created_at,
  updated_at
) on public.integration_connections to authenticated;

grant select, insert, update, delete on public.integration_connections to service_role;

notify pgrst, 'reload schema';
