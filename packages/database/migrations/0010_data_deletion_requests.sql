-- 0010_data_deletion_requests.sql
-- mediatic — requests to delete an account or the data held about it
--
-- A person can ask for their information to be deleted without holding an
-- account. The request is written here through the API, which uses the
-- service role, and read back by the site owner tools. Nothing is exposed to
-- the browser: the table grants nothing to anon or authenticated, because a
-- deletion request carries the email of the person making it.

create table if not exists public.data_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  requester_email text not null,
  requester_user_id uuid references auth.users(id) on delete set null,
  tenant_id uuid references public.tenants(id) on delete set null,
  scope text not null default 'all' check (scope in ('account', 'meta_data', 'all')),
  details text,
  status text not null default 'received' check (status in ('received', 'in_progress', 'completed', 'declined')),
  handled_by uuid references auth.users(id) on delete set null,
  handled_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists data_deletion_requests_created_idx
  on public.data_deletion_requests (created_at desc);

create index if not exists data_deletion_requests_email_idx
  on public.data_deletion_requests (requester_email);

alter table public.data_deletion_requests enable row level security;

grant select, insert, update on public.data_deletion_requests to service_role;

notify pgrst, 'reload schema';
