-- 0006_connection_secret_grants.sql
-- mediatic — keeps provider credentials out of the browser's reach.
--
-- Row-level security filters rows, not columns. The `integration_connections`
-- table therefore carried a table-level SELECT grant for `authenticated`,
-- which let any tenant member read the encrypted token columns and the PKCE
-- verifier through PostgREST. The verifier is encrypted now, but the columns
-- still hold ciphertext and state hashes that do not belong in the browser.
--
-- The fix is column-level: the tenant role keeps SELECT on the descriptive
-- columns only, and the secret columns stay with the service role, which is
-- the only role the API uses to read and write them.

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
  created_at,
  updated_at
) on public.integration_connections to authenticated;

grant select, insert, update, delete on public.integration_connections to service_role;

notify pgrst, 'reload schema';
