-- 0008_site_content_and_settings.sql
-- Global, deployment-wide content and settings.
--
-- The public website copy and the list of channels offered to customers are
-- not tenant data: one deployment has one website and one channel offer. The
-- tables are therefore global, readable by everyone and writable only through
-- the service role, which the admin API uses after it checks the caller.

create table if not exists public.site_content (
  content_key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.site_settings (
  setting_key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.site_content enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists "site content is readable by everyone" on public.site_content;
create policy "site content is readable by everyone"
  on public.site_content for select
  using (true);

drop policy if exists "site settings are readable by everyone" on public.site_settings;
create policy "site settings are readable by everyone"
  on public.site_settings for select
  using (true);

grant select on public.site_content to anon, authenticated, service_role;
grant select on public.site_settings to anon, authenticated, service_role;
grant insert, update, delete on public.site_content to service_role;
grant insert, update, delete on public.site_settings to service_role;

insert into public.site_content (content_key, value)
values
  ('site.tagline', 'AI agents that run your ads'),
  ('site.metaDescription', 'Connect your ad accounts, tell the agents what you want, and approve the work before it goes live. Research, creative, publishing, media buying and reporting in one place.')
on conflict (content_key) do nothing;

insert into public.site_settings (setting_key, value)
values
  ('connector_allowlist', '{"providers":["meta"],"channels":["facebook","instagram"]}'::jsonb)
on conflict (setting_key) do nothing;

notify pgrst, 'reload schema';
