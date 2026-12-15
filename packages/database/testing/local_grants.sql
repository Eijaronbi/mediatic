-- local_grants.sql
-- mediatic — LOCAL/CI ONLY. Not for production.
--
-- Supabase provisions these grants for the `anon`, `authenticated` and
-- `service_role` roles automatically. On a plain PostgreSQL server they have
-- to be recreated so the row-level-security policies behave the same way.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public
  to authenticated, service_role;

grant usage, select on all sequences in schema public
  to authenticated, service_role;

grant execute on all functions in schema public
  to authenticated, service_role;

-- The website copy and the channel offer are public by design: the site
-- reads them without a session, and only the service role may change them.
grant select on public.site_content, public.site_settings
  to anon, authenticated, service_role;
grant insert, update, delete on public.site_content, public.site_settings
  to service_role;

-- Provider credentials never reach the browser. The tenant role keeps the
-- descriptive columns of a connection; the token columns stay with the
-- service role, which is the only role the API uses.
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

grant select, insert, update on public.automation_runs to authenticated;
grant select, insert, update on public.automation_runs to service_role;

grant select, insert, update on public.site_content to authenticated;
grant select on public.site_content to anon;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;

alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;
