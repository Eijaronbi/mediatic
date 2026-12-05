#!/usr/bin/env node
// preflight.mjs
// mediatic — deployment preflight.
//
//   node scripts/preflight.mjs            # configuration report
//   node scripts/preflight.mjs --probe    # also probe the running services
//   node scripts/preflight.mjs --json     # machine readable report
//   node scripts/preflight.mjs --help
//
// Answers the operator question: "what is still missing before this
// deployment can connect real accounts?". Reads the repository .env file
// relative to this script (values already in process.env win), checks the
// variables the API needs to boot and the credentials each provider needs,
// and never prints a secret value — only names and a masked presence
// indicator such as "set (len 32)".
//
// The report shape is { ok, checks, missing, ready }. A check carries the
// severity of its failure: "error" for the runtime variables and the
// probes, "warn" for the provider credentials, because a deployment may
// legitimately enable only some providers. "missing" lists the variables
// that block a provider from connecting — the same variable appears once
// per provider that needs it — and "ready" lists the providers whose
// required variables are all present.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENV_PATH = resolve(REPO_ROOT, ".env");
const PROBE_TIMEOUT_MS = 5_000;

/** Default from packages/config/src/index.ts, used when the value is unset. */
const CONFIG_DEFAULTS = {
  API_BASE_URL: "http://localhost:4000",
};

/**
 * Variables the deployment cannot boot or serve tenants without.
 *
 * The list mirrors packages/config/src/index.ts: the three Supabase values
 * without a default, the database URL used by the migration step, the
 * encryption key, the Redis URL and the two public base URLs. The rules
 * that packages/config applies outside development are reproduced as
 * conditional checks so the report matches what the API will accept.
 */
const REQUIRED_VARIABLES = [
  {
    name: "SUPABASE_URL",
    detail: "Supabase project URL, the API cannot reach the database without it",
  },
  {
    name: "SUPABASE_ANON_KEY",
    detail: "public anon key used by the browser client",
  },
  {
    name: "SUPABASE_SERVICE_ROLE_KEY",
    detail: "server-only key used by the API",
  },
  {
    name: "SUPABASE_DB_URL",
    detail: "direct Postgres URL used by the migration step",
  },
  {
    name: "ENCRYPTION_KEY",
    detail: "32-byte base64 key, provider tokens cannot be encrypted without it",
  },
  {
    name: "REDIS_URL",
    detail: "Redis connection string used by the queues and rate limiting",
  },
  {
    name: "API_BASE_URL",
    detail: "public base URL of the API, the OAuth redirect URI is built from it",
  },
  {
    name: "WEB_BASE_URL",
    detail: "public base URL of the console, the OAuth callback returns here",
  },
  {
    name: "OAUTH_REDIRECT_BASE_URL",
    detail: "public base URL of the API, the OAuth redirect URI is built from it",
    when: (env) => !env.get("API_BASE_URL"),
  },
  {
    name: "DEV_JWT_SECRET",
    detail: "JWT signing secret of the local Supabase-compatible stack",
    when: (env) => usesLocalStack(env),
  },
  {
    name: "N8N_API_KEY",
    detail: "n8n API key, required outside development",
    when: (env) => isProductionLike(env),
  },
  {
    name: "METRICS_AUTH_TOKEN",
    detail: "metrics token, required outside development",
    when: (env) => isProductionLike(env),
  },
];

/**
 * One entry per provider in the console registry.
 *
 * The required variables come from requiredEnvFor() in
 * packages/integrations/src/oauth.ts and missingEnvFor() in
 * packages/integrations/src/registry.ts. The optional ones are the extra
 * values packages/config/src/index.ts reads for the same provider.
 */
const PROVIDERS = [
  {
    provider: "meta",
    variables: [
      { name: "META_APP_ID", required: true },
      { name: "META_APP_SECRET", required: true },
      { name: "META_GRAPH_VERSION", required: false },
      { name: "META_AD_ACCOUNT_ID", required: false },
    ],
  },
  {
    provider: "google",
    variables: [
      { name: "GOOGLE_OAUTH_CLIENT_ID", required: true },
      { name: "GOOGLE_OAUTH_CLIENT_SECRET", required: true },
      { name: "GOOGLE_ADS_DEVELOPER_TOKEN", required: true },
      { name: "GOOGLE_ADS_LOGIN_CUSTOMER_ID", required: false },
    ],
  },
  {
    provider: "tiktok",
    variables: [
      { name: "TIKTOK_CLIENT_KEY", required: true },
      { name: "TIKTOK_CLIENT_SECRET", required: true },
    ],
  },
  {
    provider: "linkedin",
    variables: [
      { name: "LINKEDIN_CLIENT_ID", required: true },
      { name: "LINKEDIN_CLIENT_SECRET", required: true },
      { name: "LINKEDIN_ORGANIZATION_ID", required: false },
    ],
  },
  {
    provider: "x",
    variables: [
      { name: "X_API_KEY", required: true },
      { name: "X_API_SECRET", required: true },
      { name: "X_BEARER_TOKEN", required: false },
    ],
  },
  {
    provider: "pinterest",
    variables: [
      { name: "PINTEREST_APP_ID", required: true },
      { name: "PINTEREST_APP_SECRET", required: true },
    ],
  },
  {
    provider: "reddit",
    variables: [
      { name: "REDDIT_CLIENT_ID", required: true },
      { name: "REDDIT_CLIENT_SECRET", required: true },
    ],
  },
  {
    provider: "snapchat",
    variables: [
      { name: "SNAP_CLIENT_ID", required: true },
      { name: "SNAP_CLIENT_SECRET", required: true },
    ],
  },
  {
    // YouTube shares the Google OAuth client, see YOUTUBE_DESCRIPTOR.
    provider: "youtube",
    variables: [
      { name: "GOOGLE_OAUTH_CLIENT_ID", required: true },
      { name: "GOOGLE_OAUTH_CLIENT_SECRET", required: true },
    ],
  },
  {
    // The tenant pastes the WhatsApp key in the console, so the deployment
    // values below are optional.
    provider: "whatsapp",
    variables: [
      { name: "WHATSAPP_PHONE_NUMBER_ID", required: false },
      { name: "WHATSAPP_BUSINESS_ACCOUNT_ID", required: false },
      { name: "WHATSAPP_ACCESS_TOKEN", required: false },
    ],
  },
  {
    provider: "ayrshare",
    variables: [{ name: "AYRSHARE_API_KEY", required: true }],
  },
  {
    provider: "upload-post",
    variables: [{ name: "UPLOAD_POST_API_KEY", required: true }],
  },
  {
    provider: "nango",
    variables: [
      { name: "NANGO_SECRET_KEY", required: true },
      { name: "NANGO_INTEGRATION_ID", required: false },
    ],
  },
];

const args = new Set(process.argv.slice(2));

if (args.has("--help") || args.has("-h")) {
  printHelp();
  process.exit(0);
}

const wantsJson = args.has("--json");
const wantsProbe = args.has("--probe");

const envFileExists = existsSync(ENV_PATH);
const fileValues = envFileExists ? parseEnvFile(readFileSync(ENV_PATH, "utf8")) : new Map();

const env = {
  get(name) {
    const fromProcess = process.env[name];
    if (typeof fromProcess === "string" && fromProcess.trim() !== "") return fromProcess.trim();

    const fromFile = fileValues.get(name);
    if (typeof fromFile === "string" && fromFile.trim() !== "") return fromFile.trim();

    return "";
  },
};

const checks = [];
const missing = [];
const ready = [];

for (const variable of REQUIRED_VARIABLES) {
  const applicable = variable.when ? variable.when(env) : true;
  const current = env.get(variable.name);

  if (!applicable) {
    checks.push({
      group: "required",
      name: variable.name,
      ok: true,
      level: "error",
      detail: `not required for APP_ENV=${env.get("APP_ENV") || "development"}`,
    });
    continue;
  }

  const ok = current !== "";
  checks.push({
    group: "required",
    name: variable.name,
    ok,
    level: "error",
    detail: ok ? `set (len ${current.length})` : variable.detail,
  });

  if (!ok) missing.push({ group: "required", name: variable.name });
}

for (const entry of PROVIDERS) {
  let providerReady = true;

  for (const variable of entry.variables) {
    const current = env.get(variable.name);
    const ok = current !== "";

    if (!ok && variable.required) providerReady = false;

    checks.push({
      group: "providers",
      name: variable.name,
      ok,
      level: "warn",
      detail: ok
        ? `set (len ${current.length}) · ${entry.provider} · ${variable.required ? "required" : "optional"}`
        : `${entry.provider} · ${variable.required ? "required to connect accounts" : "optional"}`,
    });

    if (!ok && variable.required) {
      missing.push({ group: "providers", name: variable.name });
    }
  }

  if (providerReady) ready.push({ group: "providers", name: entry.provider });
}

if (wantsProbe) {
  await runProbes(env, checks);
}

const failedProbes = checks.filter((check) => check.group === "probe" && !check.ok).length;
const missingRequired = checks.filter((check) => check.group === "required" && !check.ok).length;
const ok = missingRequired === 0 && failedProbes === 0;

const report = { ok, checks, missing, ready };

if (wantsJson) {
  if (!envFileExists) {
    process.stderr.write(`${ENV_PATH} not found — using process.env only.\n`);
  }
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  process.stdout.write(`${renderText(report)}\n`);
}

process.exitCode = ok ? 0 : 1;

/**
 * Parses a .env file: trimmed lines, blank lines and # comments skipped,
 * the first "=" splits the name from the value, surrounding quotes are
 * stripped and an "export " prefix is ignored.
 */
function parseEnvFile(contents) {
  const values = new Map();

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;

    const withoutExport = line.startsWith("export ") ? line.slice("export ".length).trim() : line;
    const separator = withoutExport.indexOf("=");
    if (separator === -1) continue;

    const name = withoutExport.slice(0, separator).trim();
    if (name === "") continue;

    values.set(name, stripQuotes(withoutExport.slice(separator + 1).trim()));
  }

  return values;
}

function stripQuotes(value) {
  if (value.length < 2) return value;

  const first = value[0];
  const last = value[value.length - 1];
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return value.slice(1, -1);
  }

  return value;
}

function isProductionLike(env) {
  const appEnv = env.get("APP_ENV");
  return appEnv === "production" || appEnv === "staging";
}

function usesLocalStack(env) {
  const supabaseUrl = env.get("SUPABASE_URL");
  return /localhost|127\.0\.0\.1|supabase-local/.test(supabaseUrl);
}

function stripTrailingSlash(value) {
  return value.endsWith("/") ? value.replace(/\/+$/, "") : value;
}

/**
 * Probes the services a deployment depends on. Every probe is a GET with a
 * five second timeout; a network error or a status of 400 or above fails.
 */
async function runProbes(env, checks) {
  const probes = [];

  const apiBase = stripTrailingSlash(env.get("API_BASE_URL") || CONFIG_DEFAULTS.API_BASE_URL);
  probes.push({ url: `${apiBase}/health` });
  probes.push({ url: `${apiBase}/ready` });

  const n8nBase = env.get("N8N_BASE_URL");
  if (n8nBase !== "") {
    const base = stripTrailingSlash(n8nBase);
    probes.push({ url: `${base}/healthz` });
  }

  const supabaseUrl = env.get("SUPABASE_URL");
  if (supabaseUrl !== "") {
    const base = stripTrailingSlash(supabaseUrl);
    const anonKey = env.get("SUPABASE_ANON_KEY");
    const headers = {};
    if (anonKey !== "") {
      headers.apikey = anonKey;
      headers.Authorization = `Bearer ${anonKey}`;
    }
    probes.push({ url: `${base}/rest/v1/`, headers });
  }

  for (const probe of probes) {
    const host = new URL(probe.url).hostname;
    const containerOnly = !host.includes(".") && host !== "localhost";

    if (containerOnly) {
      checks.push({
        group: "probe",
        name: probe.url,
        ok: true,
        level: "error",
        detail: "container-internal host, not reachable from this machine",
      });
      continue;
    }

    const result = await probeUrl(probe.url, probe.headers);
    checks.push({
      group: "probe",
      name: probe.url,
      ok: result.ok,
      level: "error",
      detail: result.detail,
    });
  }
}

async function probeUrl(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const response = await fetch(url, {
      method: "GET",
      headers,
      signal: controller.signal,
      redirect: "follow",
    });
    const elapsed = Date.now() - startedAt;

    return {
      ok: response.status < 400,
      detail: `HTTP ${response.status} after ${elapsed} ms`,
    };
  } catch (cause) {
    const elapsed = Date.now() - startedAt;
    const reason = cause instanceof Error ? cause.message : String(cause);
    return {
      ok: false,
      detail: `unreachable after ${elapsed} ms — ${reason}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function statusWord(check) {
  if (check.group === "probe") return check.ok ? "ok" : "unreachable";
  return check.ok ? "ok" : "missing";
}

function renderText(report) {
  const lines = [];

  lines.push("mediatic preflight");
  lines.push(
    envFileExists
      ? `env file: ${ENV_PATH}`
      : `env file: ${ENV_PATH} not found — using process.env only`,
  );
  lines.push("");

  const nameWidth = report.checks.reduce((width, check) => Math.max(width, check.name.length), 0);

  for (const group of ["required", "providers", "probe"]) {
    const entries = report.checks.filter((check) => check.group === group);
    if (entries.length === 0) continue;

    lines.push(group === "probe" ? "PROBES" : group.toUpperCase());
    for (const entry of entries) {
      lines.push(
        `${statusWord(entry).padEnd(12)}${entry.name.padEnd(nameWidth + 2)}${entry.detail}`,
      );
    }
    lines.push("");
  }

  const missingRequired = report.checks.filter(
    (check) => check.group === "required" && !check.ok,
  ).length;
  const readyProviders = report.ready.filter((entry) => entry.group === "providers");
  const failedProbes = report.checks.filter((check) => check.group === "probe" && !check.ok).length;
  const readyNames = readyProviders.map((entry) => entry.name).join(", ");

  lines.push(
    `summary: ${missingRequired} required variable(s) missing, ${readyProviders.length}/${PROVIDERS.length} providers ready${readyNames === "" ? "" : ` (${readyNames})`}`,
  );
  lines.push(
    `next: ${missingRequired > 0 || failedProbes > 0 ? "fill the missing values, then run" : "run"}: node scripts/preflight.mjs --probe`,
  );

  return lines.join("\n");
}

function printHelp() {
  process.stdout.write(
    [
      "mediatic preflight — what is still missing before this deployment can connect real accounts",
      "",
      "Usage: node scripts/preflight.mjs [options]",
      "",
      "Options:",
      "  --probe    also GET the API health and ready endpoints, n8n and Supabase",
      "  --json     print the machine readable report and nothing else",
      "  --help     print this message and exit",
      "",
      "The .env file is read from the repository root, relative to this script.",
      "Values already present in process.env win over the .env file.",
      "Secret values are never printed, only names and a masked presence indicator.",
      "",
      "Exit code: 1 when a required variable is missing or a probe fails, 0 otherwise.",
      "",
    ].join("\n"),
  );
}
