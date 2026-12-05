-- 0002_core_schema.sql
-- mediatic — multi-tenant core schema

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  status public.tenant_status not null default 'active',
  plan public.tenant_plan not null default 'free',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  timezone text not null default 'UTC',
  default_currency char(3) not null default 'USD',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, name)
);

create table if not exists public.memberships (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'viewer',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null,
  platform text not null,
  external_account_id text not null,
  display_name text,
  scopes text[] not null default '{}',
  status public.connection_status not null default 'pending',
  token_ciphertext text,
  token_iv text,
  token_auth_tag text,
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  last_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, provider, external_account_id)
);

create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]+$'),
  name text not null,
  kind public.agent_kind not null,
  status public.agent_status not null default 'draft',
  model text not null,
  instructions text not null default '',
  tool_policy jsonb not null default '{"allow":[],"deny":[],"requireApproval":[]}'::jsonb,
  requires_approval boolean not null default false,
  max_daily_spend numeric(12, 2),
  max_daily_actions integer,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, key)
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  status public.run_status not null default 'queued',
  input jsonb not null default '{}'::jsonb,
  output jsonb,
  error_code text,
  error_message text,
  token_usage jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.tool_calls (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  tool_name text not null,
  provider text not null,
  arguments jsonb not null default '{}'::jsonb,
  status public.tool_call_status not null default 'proposed',
  result jsonb,
  error_message text,
  created_at timestamptz not null default now()
);

create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  body text not null,
  objective text not null,
  status public.content_status not null default 'draft',
  platforms text[] not null default '{}',
  scheduled_at timestamptz,
  published_at timestamptz,
  generated_by_run_id uuid references public.agent_runs (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.content_deliveries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  platform text not null,
  external_post_id text,
  status text not null default 'pending',
  error_message text,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  platform text not null,
  external_campaign_id text,
  name text not null,
  objective text not null,
  status public.campaign_status not null default 'draft',
  daily_budget numeric(12, 2),
  lifetime_budget numeric(12, 2),
  currency char(3) not null default 'USD',
  created_by_run_id uuid references public.agent_runs (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  external_ad_id text,
  name text not null,
  status text not null default 'draft',
  creative jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind public.approval_kind not null,
  subject_type text not null,
  subject_id uuid,
  status public.approval_status not null default 'pending',
  payload jsonb not null default '{}'::jsonb,
  requested_by uuid references auth.users (id) on delete set null,
  requested_by_run_id uuid references public.agent_runs (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  reason text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete set null,
  storage_path text not null,
  mime_type text not null,
  size_bytes bigint,
  provider text,
  model text,
  prompt text,
  width integer,
  height integer,
  duration_seconds numeric(10, 2),
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_snapshots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  platform text not null,
  external_account_id text not null,
  metric_date date not null,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, platform, external_account_id, metric_date)
);

create table if not exists public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete set null,
  queue text not null,
  kind text not null,
  status public.job_status not null default 'queued',
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  last_error text,
  scheduled_for timestamptz,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete set null,
  actor_id uuid,
  actor_type public.actor_type not null default 'system',
  action text not null,
  target_type text not null,
  target_id uuid,
  request_id text,
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.idempotency_keys (
  key text not null,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  scope text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (key, tenant_id, scope)
);

create table if not exists public.provider_rate_limits (
  provider text not null,
  bucket text not null,
  limit_value integer not null,
  used integer not null default 0,
  window_started_at timestamptz not null default now(),
  primary key (provider, bucket)
);

-- ---------------------------------------------------------------------------
-- Membership helpers used by the row-level-security policies.
--
-- These live here rather than in 0001 because PostgreSQL validates SQL
-- function bodies at creation time: `public.memberships` must already exist.
--
-- SECURITY DEFINER keeps the membership lookup out of the caller's RLS scope,
-- so the policies that call these functions cannot recurse into themselves.
-- ---------------------------------------------------------------------------

-- Current authenticated subject. Supabase auth.uid() is null for service role
-- calls, so service-role paths must use the explicit tenant context helpers.
create or replace function public.current_user_id()
returns uuid
language sql
stable
as $$
  select auth.uid();
$$;

create or replace function public.is_tenant_member(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = target_tenant
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_tenant_role(target_tenant uuid, allowed public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = target_tenant
      and m.user_id = auth.uid()
      and m.role = any(allowed)
  );
$$;

create or replace function public.is_tenant_admin(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_tenant_role(target_tenant, array['owner', 'admin']::public.member_role[]);
$$;
