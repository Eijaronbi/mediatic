-- 0003_row_level_security.sql
-- mediatic — tenant isolation via row level security
--
-- Rule: every tenant-scoped table carries tenant_id. Policies resolve
-- membership through public.is_tenant_member(), which reads memberships with
-- SECURITY DEFINER so the policy check cannot recurse.

alter table public.tenants enable row level security;
alter table public.workspaces enable row level security;
alter table public.memberships enable row level security;
alter table public.integration_connections enable row level security;
alter table public.agents enable row level security;
alter table public.agent_runs enable row level security;
alter table public.tool_calls enable row level security;
alter table public.content_items enable row level security;
alter table public.content_deliveries enable row level security;
alter table public.campaigns enable row level security;
alter table public.ads enable row level security;
alter table public.approval_requests enable row level security;
alter table public.media_assets enable row level security;
alter table public.analytics_snapshots enable row level security;
alter table public.background_jobs enable row level security;
alter table public.audit_log enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.provider_rate_limits enable row level security;

-- profiles: a user may read their own profile
alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- tenants: visible to members, writable by admins
drop policy if exists tenants_select_member on public.tenants;
create policy tenants_select_member on public.tenants
  for select using (public.is_tenant_member(id));

drop policy if exists tenants_update_admin on public.tenants;
create policy tenants_update_admin on public.tenants
  for update using (public.is_tenant_admin(id)) with check (public.is_tenant_admin(id));

drop policy if exists tenants_insert_authenticated on public.tenants;
create policy tenants_insert_authenticated on public.tenants
  for insert to authenticated with check (true);

-- workspaces
drop policy if exists workspaces_member on public.workspaces;
create policy workspaces_member on public.workspaces
  for all using (public.is_tenant_member(tenant_id)) with check (public.is_tenant_member(tenant_id));

-- memberships: members can read, admins can manage
drop policy if exists memberships_select_member on public.memberships;
create policy memberships_select_member on public.memberships
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists memberships_write_admin on public.memberships;
create policy memberships_write_admin on public.memberships
  for all using (public.is_tenant_admin(tenant_id)) with check (public.is_tenant_admin(tenant_id));

-- integration_connections: admins and marketers manage, all members read
drop policy if exists integration_connections_member on public.integration_connections;
create policy integration_connections_member on public.integration_connections
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists integration_connections_write on public.integration_connections;
create policy integration_connections_write on public.integration_connections
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- agents
drop policy if exists agents_member on public.agents;
create policy agents_member on public.agents
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists agents_write on public.agents;
create policy agents_write on public.agents
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- agent_runs
drop policy if exists agent_runs_member on public.agent_runs;
create policy agent_runs_member on public.agent_runs
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists agent_runs_write on public.agent_runs;
create policy agent_runs_write on public.agent_runs
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- tool_calls
drop policy if exists tool_calls_member on public.tool_calls;
create policy tool_calls_member on public.tool_calls
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists tool_calls_write on public.tool_calls;
create policy tool_calls_write on public.tool_calls
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- content_items
drop policy if exists content_items_member on public.content_items;
create policy content_items_member on public.content_items
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists content_items_write on public.content_items;
create policy content_items_write on public.content_items
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer', 'approver']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer', 'approver']::public.member_role[])
  );

-- content_deliveries
drop policy if exists content_deliveries_member on public.content_deliveries;
create policy content_deliveries_member on public.content_deliveries
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists content_deliveries_write on public.content_deliveries;
create policy content_deliveries_write on public.content_deliveries
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- campaigns
drop policy if exists campaigns_member on public.campaigns;
create policy campaigns_member on public.campaigns
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists campaigns_write on public.campaigns;
create policy campaigns_write on public.campaigns
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- ads
drop policy if exists ads_member on public.ads;
create policy ads_member on public.ads
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists ads_write on public.ads;
create policy ads_write on public.ads
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- approval_requests
drop policy if exists approval_requests_member on public.approval_requests;
create policy approval_requests_member on public.approval_requests
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists approval_requests_write on public.approval_requests;
create policy approval_requests_write on public.approval_requests
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer', 'approver']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer', 'approver']::public.member_role[])
  );

-- media_assets
drop policy if exists media_assets_member on public.media_assets;
create policy media_assets_member on public.media_assets
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists media_assets_write on public.media_assets;
create policy media_assets_write on public.media_assets
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'marketer']::public.member_role[])
  );

-- analytics_snapshots
drop policy if exists analytics_snapshots_member on public.analytics_snapshots;
create policy analytics_snapshots_member on public.analytics_snapshots
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists analytics_snapshots_write on public.analytics_snapshots;
create policy analytics_snapshots_write on public.analytics_snapshots
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'analyst']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'analyst']::public.member_role[])
  );

-- background_jobs
drop policy if exists background_jobs_member on public.background_jobs;
create policy background_jobs_member on public.background_jobs
  for select using (public.is_tenant_member(tenant_id));

drop policy if exists background_jobs_write on public.background_jobs;
create policy background_jobs_write on public.background_jobs
  for all using (
    public.has_tenant_role(tenant_id, array['owner', 'admin']::public.member_role[])
  ) with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin']::public.member_role[])
  );

-- audit_log: append-only for members, no update/delete
drop policy if exists audit_log_select_member on public.audit_log;
create policy audit_log_select_member on public.audit_log
  for select using (tenant_id is null or public.is_tenant_member(tenant_id));

drop policy if exists audit_log_insert_member on public.audit_log;
create policy audit_log_insert_member on public.audit_log
  for insert with check (tenant_id is null or public.is_tenant_member(tenant_id));

-- idempotency_keys
drop policy if exists idempotency_keys_member on public.idempotency_keys;
create policy idempotency_keys_member on public.idempotency_keys
  for all using (public.is_tenant_member(tenant_id)) with check (public.is_tenant_member(tenant_id));

-- provider_rate_limits is platform-scoped, not tenant-scoped
drop policy if exists provider_rate_limits_service_only on public.provider_rate_limits;
create policy provider_rate_limits_service_only on public.provider_rate_limits
  for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
