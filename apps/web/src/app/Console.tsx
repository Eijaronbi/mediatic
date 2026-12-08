import type { ComponentType, ReactNode } from "react";
import { useHashPath, navigate } from "../hooks/useHashPath";
import { ConsoleProvider, useConsole } from "./context";
import { Overview } from "./Overview";
import { Agents } from "./Agents";
import { Integrations } from "./Integrations";
import { Approvals } from "./Approvals";
import { Workflows } from "./Workflows";
import { Settings } from "./Settings";
import {
  AgentsIcon,
  ApprovalsIcon,
  IntegrationsIcon,
  OverviewIcon,
  SettingsIcon,
  WorkflowsIcon,
} from "../components/icons";
import type { IconProps } from "../components/icons";
import { ErrorNotice, LoadingState } from "../components/ui";
import { getConfig } from "../lib/config";

const SECTIONS: Array<{ key: string; label: string; icon: ComponentType<IconProps> }> = [
  { key: "overview", label: "Home", icon: OverviewIcon },
  { key: "agents", label: "Your team", icon: AgentsIcon },
  { key: "integrations", label: "Connections", icon: IntegrationsIcon },
  { key: "approvals", label: "Waiting for you", icon: ApprovalsIcon },
  { key: "workflows", label: "Automations", icon: WorkflowsIcon },
  { key: "settings", label: "Workspace", icon: SettingsIcon },
];

const TITLES: Record<string, string> = {
  overview: "Home",
  agents: "Your team",
  integrations: "Connections",
  approvals: "Waiting for you",
  workflows: "Automations",
  settings: "Workspace",
};

export function Console({ token }: { token: string }): JSX.Element {
  return (
    <ConsoleProvider token={token}>
      <ConsoleShell />
    </ConsoleProvider>
  );
}

function ConsoleShell(): JSX.Element {
  const path = useHashPath();
  const { tenants, tenant, selectTenant, loading, error, user } = useConsole();

  const route = path.split("?")[0] ?? "";
  const section = route.split("/")[2] ?? "overview";
  const active = TITLES[section] ? section : "overview";

  return (
    <div className="console">
      <aside className="console__sidebar">
        <div className="console__brand">
          <strong>mediatic</strong>
          <span>console</span>
        </div>

        <div className="tenant-select">
          <label htmlFor="tenant">Your business</label>
          <select
            id="tenant"
            value={tenant?.id ?? ""}
            onChange={(event) => selectTenant(event.target.value)}
            disabled={tenants.length === 0}
          >
            {tenants.length === 0 ? <option value="">No business yet</option> : null}
            {tenants.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} · {entry.role}
              </option>
            ))}
          </select>
        </div>

        <nav className="console__section" aria-label="Console sections">
          <span className="console__section-label">What you can do</span>
          {SECTIONS.map((entry) => {
            const Icon = entry.icon;
            return (
              <button
                key={entry.key}
                type="button"
                className="navlink"
                data-active={active === entry.key}
                onClick={() => navigate(`/console/${entry.key}`)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
                  <Icon />
                  {entry.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: "auto", display: "grid", gap: "10px" }}>
          <button
            type="button"
            className="navlink"
            onClick={() => navigate("/")}
            style={{ color: "var(--ink-faint)" }}
          >
            ← Product site
          </button>
          <span className="console__section-label">Signed in as</span>
          <span className="muted mono" style={{ padding: "0 10px", overflowWrap: "anywhere" }}>
            {user.email || "unknown"}
          </span>
        </div>
      </aside>

      <div className="console__main">
        <header className="console__topbar">
          <h1>{TITLES[active] ?? "Overview"}</h1>
          <div className="console__topbar-meta">
            <span>business · {tenant?.name ?? "none"}</span>
            <span className="mono" title={`API ${getConfig().apiBaseUrl}`}>
              {tenant?.slug ?? "not set"}
            </span>
          </div>
        </header>

        <div className="console__content">
          {loading ? <LoadingState label="Loading your workspace" /> : null}
          {error ? <ErrorNotice message={error} /> : null}
          {!loading && !error ? <Section section={active} /> : null}
        </div>
      </div>
    </div>
  );
}

function Section({ section }: { section: string }): ReactNode {
  switch (section) {
    case "agents":
      return <Agents />;
    case "integrations":
      return <Integrations />;
    case "approvals":
      return <Approvals />;
    case "workflows":
      return <Workflows />;
    case "settings":
      return <Settings />;
    default:
      return <Overview />;
  }
}
