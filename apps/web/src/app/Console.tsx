import type { ComponentType, ReactNode } from "react";
import { UserButton, useClerk } from "@clerk/react";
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
import { roleName } from "../lib/labels";
import { isClerkConfigured } from "../lib/clerk";
import { CLERK_APPEARANCE } from "../lib/appearance";

const SECTIONS: Array<{
  key: string;
  label: string;
  hint: string;
  icon: ComponentType<IconProps>;
}> = [
  {
    key: "overview",
    label: "Home",
    hint: "Everything that is happening in your business right now.",
    icon: OverviewIcon,
  },
  {
    key: "agents",
    label: "Your team",
    hint: "The people who do the work, and how you want them to work.",
    icon: AgentsIcon,
  },
  {
    key: "integrations",
    label: "Channels",
    hint: "The accounts your team can post to and spend on.",
    icon: IntegrationsIcon,
  },
  {
    key: "approvals",
    label: "Waiting for you",
    hint: "The decisions only you can make. Nothing goes live without you.",
    icon: ApprovalsIcon,
  },
  {
    key: "workflows",
    label: "Routines",
    hint: "Work that starts on its own, on a schedule or when you ask.",
    icon: WorkflowsIcon,
  },
  {
    key: "settings",
    label: "Business",
    hint: "Your account, your business and how the console looks.",
    icon: SettingsIcon,
  },
];

const TITLES: Record<string, string> = Object.fromEntries(
  SECTIONS.map((section) => [section.key, section.label]),
);

const HINTS: Record<string, string> = Object.fromEntries(
  SECTIONS.map((section) => [section.key, section.hint]),
);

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
                {entry.name} · {roleName(entry.role)}
              </option>
            ))}
          </select>
        </div>

        <nav className="console__section" aria-label="Console sections">
          <span className="console__section-label">Where to go</span>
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
            Back to the product site
          </button>
          <span className="console__section-label">Signed in as</span>
          <span className="muted mono" style={{ padding: "0 10px", overflowWrap: "anywhere" }}>
            {user.email || "unknown"}
          </span>
          {isClerkConfigured() ? <AccountMenu /> : null}
        </div>
      </aside>

      <div className="console__main">
        <header className="console__topbar">
          <div className="console__heading">
            <h1>{TITLES[active] ?? "Home"}</h1>
            <p className="console__lede">{HINTS[active] ?? HINTS.overview}</p>
          </div>
          <div className="console__topbar-meta">
            <span>{tenant?.name ?? "No business yet"}</span>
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

/**
 * The account button Clerk draws.
 *
 * It carries sign out, profile and the account the person belongs to, so the
 * console does not have to explain how to leave.
 */
function AccountMenu(): JSX.Element {
  const clerk = useClerk();

  return (
    <div className="console__account">
      <UserButton appearance={CLERK_APPEARANCE} />
      <button
        type="button"
        className="navlink"
        onClick={() =>
          void clerk.signOut({
            redirectUrl: `${window.location.origin}${window.location.pathname}#/`,
          })
        }
      >
        Sign out
      </button>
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
