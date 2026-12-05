# mediatic security

## Tenant isolation

Cross-tenant access is the highest risk in a multi-tenant marketing platform, because
one tenant seeing another tenant's ad spend or audience data is a reportable breach.

Three layers must all hold:

1. **Row level security.** Every tenant-scoped table carries `tenant_id` and has RLS
   enabled. Policies resolve membership through `is_tenant_member()` and
   `has_tenant_role()`.
2. **User-scoped client.** Request handlers use a Supabase client carrying the
   caller's access token, so queries execute under that identity.
3. **Explicit membership check.** Every tenant route resolves the caller's membership
   before reading or writing.

Never query a tenant-scoped table with the service-role client in a request handler.
The service-role client bypasses RLS by design and is limited to tenant creation,
audit writes, job bookkeeping and background workers.

### Testing isolation

Every integration test that reads tenant data must run as two tenants and assert that
tenant B cannot see tenant A's rows. This is a release gate, not a nice-to-have.

## Credentials

- Provider tokens are encrypted at rest with AES-256-GCM using `ENCRYPTION_KEY`.
  Each secret gets a random 12-byte IV and its own auth tag.
- The key lives in the deployment secret manager. Losing it means every stored
  provider token must be re-authorised.
- Tokens are never logged. The pino redaction list covers `access_token`,
  `refresh_token`, `api_key`, `client_secret`, `authorization` and `cookie` paths,
  and the request serializer strips `code` and `state` from a logged URL.
- Tokens are never returned to the browser. The integration routes select columns
  explicitly and never include `token_ciphertext`.
- The token columns are also unreachable through PostgREST. The tenant role holds
  a column-level `SELECT` on the descriptive columns of a connection only; the
  ciphertext, the refresh token, the OAuth state hash and the PKCE verifier stay
  with the service role. Row-level security filters rows, not columns, so this is
  enforced by privileges and asserted in `packages/database/testing/rls_isolation.sql`.
- The PKCE verifier is stored encrypted, and the OAuth state is stored only as a
  SHA-256 hash. The state is single use: it is cleared on success and on failure.
- Connecting, replacing a token and refreshing are owner, admin or marketer
  actions. A viewer can read the channel list but cannot change a credential.
- A token can only be pasted for a provider that does not use OAuth, so an OAuth
  connection can never be overwritten with a foreign credential.
- Credentials exist only inside `packages/integrations`. Agents receive a resolved
  connection handle, never a token.

## Authentication

Supabase Auth issues the tokens; the API verifies them on every protected route via
`supabase.auth.getUser()`. The API does not accept a tenant id or role from the client
as authoritative.

## Authorisation

Roles are `owner`, `admin`, `marketer`, `analyst`, `approver` and `viewer`. Permissions
are expressed as database policies and mirrored in `packages/database/src/tenant.ts` so
both layers agree.

Approval decisions require the `owner`, `admin` or `approver` role. An agent cannot
approve its own request: the decision path is a user route.

## Spend protection

Advertising spend is real money, so it has hard ceilings.

- Per-agent `max_daily_actions` and `max_daily_spend`.
- Guardrails are evaluated before the provider is contacted, not after.
- Every spend-capable tool requires approval.
- Budget changes are audited with actor, amount and reason.

A recommended production addition is a per-tenant spend ceiling enforced in the same
place as the agent ceiling, so a misconfigured agent cannot spend a tenant's whole
budget.

## Model providers

- Provider keys are environment or tenant scoped. Tenant keys are encrypted.
- Model output is untrusted input. Tool arguments coming from a model are validated by
  the adapter and re-checked against policy before execution.
- Prompt content is never concatenated into a shell command or a SQL string.
- The planner cannot execute tools directly. It proposes; the executor decides.

## Secrets hygiene

- `.env` files are git-ignored. Only `.env.example` is tracked.
- Production secrets come from the deployment secret manager.
- CI receives secrets as masked environment variables.

## Open items

These are known gaps in the current scaffold:

- OAuth callback endpoints are not implemented, so no provider token is stored yet.
- There is no per-tenant spend ceiling, only the per-agent ceiling.
- There is no rate limiter per tenant, only per IP.
- Provider adapters are unverified against live APIs, so their error mapping and
  payload handling have not been exercised against real responses.
- There is no penetration test or third-party security review yet.
