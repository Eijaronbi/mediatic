create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete set null,
  kind text not null,
  status text not null default 'running',
  input jsonb not null default '{}'::jsonb,
  output jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists automation_runs_tenant_idx
  on public.automation_runs (tenant_id, kind, created_at desc);

alter table public.automation_runs enable row level security;

drop policy if exists automation_runs_member on public.automation_runs;
create policy automation_runs_member on public.automation_runs
  for select using (
    exists (
      select 1 from public.memberships m
      where m.tenant_id = automation_runs.tenant_id and m.user_id = auth.uid()
    )
  );

drop policy if exists automation_runs_write on public.automation_runs;
create policy automation_runs_write on public.automation_runs
  for insert with check (
    exists (
      select 1 from public.memberships m
      where m.tenant_id = automation_runs.tenant_id and m.user_id = auth.uid()
    )
  );

drop policy if exists automation_runs_update on public.automation_runs;
create policy automation_runs_update on public.automation_runs
  for update using (
    exists (
      select 1 from public.memberships m
      where m.tenant_id = automation_runs.tenant_id and m.user_id = auth.uid()
    )
  );

grant select, insert, update on public.automation_runs to authenticated;
grant select, insert, update on public.automation_runs to service_role;
