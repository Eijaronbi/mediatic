-- supabase_shim.sql
-- mediatic — LOCAL/CI ONLY. Not for production.
--
-- The production migrations are written for Supabase, which provides:
--   * the `auth` schema with an `auth.users` table
--   * `auth.uid()`  — the authenticated subject from the JWT
--   * `auth.role()` — the JWT role (anon / authenticated / service_role)
--   * the `anon`, `authenticated` and `service_role` database roles
--
-- This file recreates that surface on a plain PostgreSQL server so the
-- migrations and the row-level-security policies can be applied and tested
-- outside Supabase. The claim plumbing mirrors PostgREST exactly: the JWT
-- claims are exposed to the session through `request.jwt.claims` (json) and
-- `request.jwt.claim.<name>` (scalar), which `auth.uid()` and `auth.role()`
-- read here.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
      ''
    )
  )::uuid;
$$;

create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
      ''
    ),
    'anon'
  );
$$;

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );
$$;

do $$ begin
  create role anon nologin;
exception when duplicate_object then null; end $$;

do $$ begin
  create role authenticated nologin;
exception when duplicate_object then null; end $$;

do $$ begin
  create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant select on auth.users to authenticated, service_role;
