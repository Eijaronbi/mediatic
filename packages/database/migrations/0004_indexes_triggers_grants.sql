-- 0004_indexes_triggers_grants.sql
-- mediatic — indexes, updated_at triggers, grants

create index if not exists workspaces_tenant_idx on public.workspaces (tenant_id);
create index if not exists memberships_user_idx on public.memberships (user_id);
create index if not exists integration_connections_tenant_idx on public.integration_connections (tenant_id);
create index if not exists integration_connections_account_idx on public.integration_connections (tenant_id, provider, external_account_id);
create index if not exists agents_tenant_idx on public.agents (tenant_id, workspace_id);
create index if not exists agent_runs_tenant_created_idx on public.agent_runs (tenant_id, created_at desc);
create index if not exists agent_runs_agent_idx on public.agent_runs (agent_id, created_at desc);
create index if not exists tool_calls_run_idx on public.tool_calls (run_id);
create index if not exists content_items_tenant_status_idx on public.content_items (tenant_id, status, scheduled_at);
create index if not exists content_deliveries_content_idx on public.content_deliveries (content_item_id);
create index if not exists campaigns_tenant_platform_idx on public.campaigns (tenant_id, platform, status);
create index if not exists ads_campaign_idx on public.ads (campaign_id);
create index if not exists approval_requests_pending_idx on public.approval_requests (tenant_id, status) where status = 'pending';
create index if not exists media_assets_tenant_idx on public.media_assets (tenant_id, created_at desc);
create index if not exists analytics_snapshots_lookup_idx on public.analytics_snapshots (tenant_id, platform, metric_date desc);
create index if not exists background_jobs_queue_status_idx on public.background_jobs (queue, status, scheduled_for);
create index if not exists audit_log_tenant_created_idx on public.audit_log (tenant_id, created_at desc);
create index if not exists audit_log_target_idx on public.audit_log (target_type, target_id);

create or replace trigger tenants_set_updated_at
  before update on public.tenants
  for each row execute function public.set_updated_at();

create or replace trigger workspaces_set_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

create or replace trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace trigger integration_connections_set_updated_at
  before update on public.integration_connections
  for each row execute function public.set_updated_at();

create or replace trigger agents_set_updated_at
  before update on public.agents
  for each row execute function public.set_updated_at();

create or replace trigger content_items_set_updated_at
  before update on public.content_items
  for each row execute function public.set_updated_at();

create or replace trigger campaigns_set_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

create or replace trigger ads_set_updated_at
  before update on public.ads
  for each row execute function public.set_updated_at();

create or replace trigger background_jobs_set_updated_at
  before update on public.background_jobs
  for each row execute function public.set_updated_at();

-- Keep profile rows in sync with Supabase auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Audit trail is append-only for tenant users.
revoke update, delete on public.audit_log from authenticated;
