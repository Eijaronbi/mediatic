-- dev-seed.sql
-- mediatic — LOCAL DEVELOPMENT ONLY.
--
-- Creates the development user, two tenants, workspaces, connections,
-- approvals, agents and a few recorded runs so the console has real data to
-- render. The identifiers match the defaults used by
-- scripts/local-supabase-gateway.mjs and by the local .env file.

\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-4000-8000-000000000000', 'operator@mediatic.local', '{"full_name":"Local Operator"}')
on conflict (id) do nothing;

insert into public.tenants (id, name, slug, status, plan)
values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Northwind Media', 'northwind-media', 'active', 'growth'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'Atelier Vert', 'atelier-vert', 'active', 'starter')
on conflict (id) do nothing;

insert into public.workspaces (id, tenant_id, name, timezone, default_currency)
values
  ('bbbbbbbb-0000-4000-8000-0000000000b1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'Paid media', 'Europe/Berlin', 'EUR'),
  ('bbbbbbbb-0000-4000-8000-0000000000b2', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'Organic social', 'Europe/Berlin', 'EUR'),
  ('bbbbbbbb-0000-4000-8000-0000000000b3', 'aaaaaaaa-0000-4000-8000-0000000000a2', 'Launch campaign', 'America/New_York', 'USD')
on conflict (id) do nothing;

insert into public.memberships (tenant_id, user_id, role)
values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000000', 'owner'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000000', 'owner')
on conflict (tenant_id, user_id) do nothing;

insert into public.integration_connections
  (id, tenant_id, workspace_id, provider, platform, external_account_id, display_name, scopes, status, last_synced_at)
values
  ('cccccccc-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b1',
   'meta', 'meta', 'act_884201', 'Northwind — Main Ad Account', '{ads_read,ads_write}', 'pending', null),
  ('cccccccc-0000-4000-8000-0000000000c2', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b2',
   'google', 'google', '998-221-4471', 'Northwind — Search & Display', '{ads.read}', 'pending', null),
  ('cccccccc-0000-4000-8000-0000000000c3', 'aaaaaaaa-0000-4000-8000-0000000000a2', 'bbbbbbbb-0000-4000-8000-0000000000b3',
   'tiktok', 'tiktok', 'tt-77421', 'Atelier Vert — TikTok', '{video.publish}', 'pending', null)
on conflict (id) do update set status = excluded.status, last_synced_at = excluded.last_synced_at;

insert into public.agents
  (id, tenant_id, workspace_id, key, name, kind, status, model, instructions, requires_approval, created_by)
values
  ('dddddddd-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b1',
   'campaign_strategist', 'Campaign Strategist', 'strategist', 'active', 'claude-sonnet-5-5',
   'Plan paid media campaigns from a brief. Never exceed the daily budget cap.', true,
   '00000000-0000-4000-8000-000000000000'),
  ('dddddddd-0000-4000-8000-0000000000d2', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b2',
   'social_copywriter', 'Social Copywriter', 'copywriter', 'active', 'claude-sonnet-5-5',
   'Write channel-native social copy variants from an approved brief.', false,
   '00000000-0000-4000-8000-000000000000')
on conflict (id) do nothing;

insert into public.agent_runs
  (id, tenant_id, workspace_id, agent_id, status, input, output, started_at, finished_at)
values
  ('eeeeeeee-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b1',
   'dddddddd-0000-4000-8000-0000000000d1', 'succeeded',
   '{"brief":"Spring collection across paid social"}',
   '{"plan":"3 campaigns, 420 EUR daily cap"}',
   now() - interval '3 hours', now() - interval '3 hours' + interval '94 seconds'),
  ('eeeeeeee-0000-4000-8000-0000000000e2', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b2',
   'dddddddd-0000-4000-8000-0000000000d2', 'succeeded',
   '{"brief":"Three caption variants for the launch"}',
   '{"variants":3}', now() - interval '90 minutes', now() - interval '90 minutes' + interval '21 seconds')
on conflict (id) do nothing;

insert into public.tool_calls
  (id, run_id, tenant_id, tool_name, provider, arguments, status, result)
values
  ('ffffffff-0000-4000-8000-0000000000f1', 'eeeeeeee-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000a1',
   'meta.create_campaign', 'meta', '{"name":"Spring collection — Prospecting"}', 'executed', '{"campaign_id":"998812"}'),
  ('ffffffff-0000-4000-8000-0000000000f2', 'eeeeeeee-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000a1',
   'meta.set_daily_budget', 'meta', '{"amount":420}', 'executed', '{"daily_budget":420}'),
  ('ffffffff-0000-4000-8000-0000000000f3', 'eeeeeeee-0000-4000-8000-0000000000e2', 'aaaaaaaa-0000-4000-8000-0000000000a1',
   'google.publish_ad', 'google', '{"headline":"Spring collection"}', 'failed', '{"error":"missing developer token"}')
on conflict (id) do nothing;

insert into public.approval_requests
  (id, tenant_id, workspace_id, kind, subject_type, subject_id, status, payload, requested_by, created_at)
values
  ('12121212-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b1',
   'campaign', 'campaign', null, 'pending',
   '{"name":"Spring collection — Retargeting","daily_budget":180,"currency":"EUR"}',
   '00000000-0000-4000-8000-000000000000', now() - interval '40 minutes'),
  ('12121212-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b2',
   'content', 'content_item', null, 'pending',
   '{"title":"Spring collection — caption set","channels":["instagram","tiktok"]}',
   '00000000-0000-4000-8000-000000000000', now() - interval '15 minutes'),
  ('12121212-0000-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b1',
   'budget_change', 'campaign', null, 'approved',
   '{"daily_budget":420,"currency":"EUR"}',
   '00000000-0000-4000-8000-000000000000', now() - interval '1 day'),
  ('12121212-0000-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b1',
   'budget_change', 'campaign', null, 'rejected',
   '{"daily_budget":900,"currency":"EUR"}',
   '00000000-0000-4000-8000-000000000000', now() - interval '2 days')
on conflict (id) do nothing;

update public.approval_requests
set decided_by = '00000000-0000-4000-8000-000000000000',
    decided_at = now() - interval '23 hours',
    reason = 'Within the agreed daily cap'
where id = '12121212-0000-4000-8000-0000000000a3';

update public.approval_requests
set decided_by = '00000000-0000-4000-8000-000000000000',
    decided_at = now() - interval '2 days' + interval '10 minutes',
    reason = 'Budget already committed to the launch campaign'
where id = '12121212-0000-4000-8000-0000000000a4';

insert into public.content_items
  (id, tenant_id, workspace_id, title, body, objective, status, platforms, created_by)
values
  ('13131313-0000-4000-8000-0000000000b1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'bbbbbbbb-0000-4000-8000-0000000000b2',
   'Spring collection — caption set',
   'Three channel-native captions for the spring collection launch.',
   'engagement', 'draft', '{instagram,tiktok}', '00000000-0000-4000-8000-000000000000')
on conflict (id) do nothing;
