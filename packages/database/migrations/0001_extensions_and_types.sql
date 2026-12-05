-- 0001_extensions_and_types.sql
-- mediatic — extensions, enums, shared helper functions

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";
create extension if not exists "btree_gist";

do $$ begin
  create type public.tenant_status as enum ('active', 'suspended', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.tenant_plan as enum ('free', 'starter', 'growth', 'enterprise');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.member_role as enum ('owner', 'admin', 'marketer', 'analyst', 'approver', 'viewer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.connection_status as enum ('pending', 'connected', 'error', 'revoked', 'expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agent_kind as enum (
    'strategist', 'researcher', 'copywriter', 'designer', 'publisher',
    'media_buyer', 'analyst', 'optimizer', 'approver'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agent_status as enum ('draft', 'active', 'paused', 'retired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.run_status as enum ('queued', 'running', 'succeeded', 'failed', 'cancelled', 'awaiting_approval');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.tool_call_status as enum ('proposed', 'approved', 'executed', 'failed', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.content_status as enum ('draft', 'in_review', 'approved', 'scheduled', 'published', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_status as enum ('draft', 'active', 'paused', 'completed', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.approval_kind as enum ('content', 'campaign', 'budget_change');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.approval_status as enum ('pending', 'approved', 'rejected', 'expired', 'auto_approved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.job_status as enum ('queued', 'active', 'completed', 'failed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.actor_type as enum ('user', 'agent', 'system', 'webhook');
exception when duplicate_object then null; end $$;

-- updated_at maintenance
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
