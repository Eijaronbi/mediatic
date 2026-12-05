-- rls_isolation.sql
-- mediatic — tenant isolation assertions.
--
-- Runs against a real PostgreSQL server with the row-level-security policies
-- from packages/database/migrations applied. Every check raises an exception
-- on failure, so the file exits non-zero the moment isolation breaks.
--
-- Phase 1 provisions two unrelated tenants, two members, one viewer and one
-- content item per tenant.
-- Phase 2 replays the requests each role is allowed to make and asserts that
-- no request can cross the tenant boundary.

\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------------
-- Phase 1 — provision fixtures (superuser; bypasses RLS)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.test', '{"full_name":"Owner A"}'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.test', '{"full_name":"Owner B"}'),
  ('33333333-3333-3333-3333-333333333333', 'viewer-c@example.test', '{"full_name":"Viewer C"}')
on conflict (id) do nothing;

insert into public.tenants (id, name, slug)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Tenant A', 'tenant-a'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Tenant B', 'tenant-b')
on conflict (id) do nothing;

insert into public.workspaces (id, tenant_id, name)
values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Workspace A'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', 'Workspace B')
on conflict (id) do nothing;

insert into public.memberships (tenant_id, user_id, role)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', 'owner'),
  ('aaaaaaaa-0000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333', 'viewer')
on conflict (tenant_id, user_id) do nothing;

insert into public.integration_connections
  (id, tenant_id, workspace_id, provider, platform, external_account_id, display_name,
   scopes, status, token_ciphertext, token_iv, token_auth_tag, oauth_state_hash,
   oauth_code_verifier)
values
  ('cccccccc-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000001', 'meta', 'meta', 'act_isolation', 'Isolation',
   '{ads_read}', 'connected', 'ciphertext', 'iv', 'tag', 'state-hash', 'verifier')
on conflict (id) do nothing;

insert into public.content_items (id, tenant_id, workspace_id, title, body, objective)
values
  ('cccccccc-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000001',
   'Tenant A content', 'body-a', 'awareness'),
  ('cccccccc-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000002',
   'bbbbbbbb-0000-4000-8000-000000000002',
   'Tenant B content', 'body-b', 'awareness')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Phase 2 — assert isolation as tenant A (owner)
-- ---------------------------------------------------------------------------

set role authenticated;
set request.jwt.claim.role = 'authenticated';
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

do $$
declare
  v_count integer;
  v_id uuid;
begin
  select count(*) into v_count from public.tenants;
  if v_count <> 1 then
    raise exception 'FAIL: tenant A owner sees % tenants, expected 1', v_count;
  end if;

  select id into v_id from public.tenants;
  if v_id <> 'aaaaaaaa-0000-4000-8000-000000000001' then
    raise exception 'FAIL: tenant A owner sees the wrong tenant %', v_id;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.workspaces;
  if v_count <> 1 then
    raise exception 'FAIL: tenant A owner sees % workspaces, expected 1', v_count;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.content_items;
  if v_count <> 1 then
    raise exception 'FAIL: tenant A owner sees % content items, expected 1', v_count;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.content_items
  where id = 'cccccccc-0000-4000-8000-000000000002';
  if v_count <> 0 then
    raise exception 'FAIL: tenant A owner can read tenant B content by id';
  end if;
end $$;

do $$
declare
  v_count integer;
  v_foreign integer;
begin
  -- Tenant A has two members (an owner and a viewer); both are visible.
  select count(*) into v_count from public.memberships;
  if v_count <> 2 then
    raise exception 'FAIL: tenant A owner sees % membership rows, expected 2', v_count;
  end if;

  -- No membership from the other tenant may appear.
  select count(*) into v_foreign
  from public.memberships
  where tenant_id = 'aaaaaaaa-0000-4000-8000-000000000002';
  if v_foreign <> 0 then
    raise exception 'FAIL: tenant A owner sees % membership rows from tenant B', v_foreign;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.audit_log;
  if v_count <> 0 then
    raise exception 'FAIL: tenant A owner sees audit rows it should not';
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.provider_rate_limits;
  if v_count <> 0 then
    raise exception 'FAIL: provider rate limits are visible to a tenant user';
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  begin
    insert into public.content_items (id, tenant_id, workspace_id, title, body, objective)
    values ('dddddddd-0000-4000-8000-000000000001',
            'aaaaaaaa-0000-4000-8000-000000000002',
            'bbbbbbbb-0000-4000-8000-000000000002',
            'Cross tenant write', 'should not exist', 'awareness');
    raise exception 'FAIL: cross-tenant insert was permitted';
  exception when insufficient_privilege then
    null;
  end;
end $$;

do $$
declare
  v_count integer;
begin
  update public.tenants set name = 'Hijacked' where id = 'aaaaaaaa-0000-4000-8000-000000000002';
  get diagnostics v_count = row_count;
  if v_count <> 0 then
    raise exception 'FAIL: cross-tenant update affected % rows, expected 0', v_count;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  delete from public.content_items where id = 'cccccccc-0000-4000-8000-000000000002';
  get diagnostics v_count = row_count;
  if v_count <> 0 then
    raise exception 'FAIL: cross-tenant delete affected % rows, expected 0', v_count;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.profiles;
  if v_count <> 1 then
    raise exception 'FAIL: tenant A owner sees % profile rows, expected 1', v_count;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 3 — assert role boundaries inside tenant A (viewer)
-- ---------------------------------------------------------------------------

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.content_items;
  if v_count <> 1 then
    raise exception 'FAIL: viewer sees % content items, expected 1', v_count;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  update public.content_items set title = 'Viewer edit'
  where id = 'cccccccc-0000-4000-8000-000000000001';
  get diagnostics v_count = row_count;
  if v_count <> 0 then
    raise exception 'FAIL: viewer updated % rows, expected 0', v_count;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  begin
    insert into public.content_items (id, tenant_id, workspace_id, title, body, objective)
    values ('dddddddd-0000-4000-8000-000000000003',
            'aaaaaaaa-0000-4000-8000-000000000001',
            'bbbbbbbb-0000-4000-8000-000000000001',
            'Viewer write', 'should not exist', 'awareness');
    raise exception 'FAIL: viewer was permitted to create content';
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Phase 3b — assert the tenant role cannot read provider credentials
-- ---------------------------------------------------------------------------

reset role;
set role authenticated;
set request.jwt.claim.role = 'authenticated';
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

do $$
begin
  perform token_ciphertext from public.integration_connections;
  raise exception 'FAIL: a tenant member could select the token ciphertext';
exception when insufficient_privilege then
  null;
end $$;

do $$
begin
  perform oauth_code_verifier from public.integration_connections;
  raise exception 'FAIL: a tenant member could select the PKCE verifier';
exception when insufficient_privilege then
  null;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.integration_connections where id = 'cccccccc-0000-4000-8000-0000000000a1';
  if v_count <> 1 then
    raise exception 'FAIL: a tenant member could not see the descriptive connection columns';
  end if;
end $$;

reset role;

-- ---------------------------------------------------------------------------
-- Phase 4 — assert the service role still sees the whole platform
-- ---------------------------------------------------------------------------

reset role;
set role service_role;
set request.jwt.claim.role = 'service_role';

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.tenants;
  if v_count <> 2 then
    raise exception 'FAIL: service role sees % tenants, expected 2', v_count;
  end if;
end $$;

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.content_items;
  if v_count <> 2 then
    raise exception 'FAIL: service role sees % content items, expected 2', v_count;
  end if;
end $$;

reset role;

\echo 'PASS: tenant isolation verified'
