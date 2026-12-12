import { useConsole } from "./context";
import { getConfig, isAuthConfigured } from "../lib/config";
import { getSupabase } from "../lib/supabase";
import { useTheme } from "../hooks/useTheme";
import { Card, Field } from "../components/ui";
import { roleName } from "../lib/labels";
import { isClerkConfigured } from "../lib/clerk";
import { useClerk } from "@clerk/react";
import { navigate } from "../hooks/useHashPath";

export function Settings(): JSX.Element {
  return isClerkConfigured() ? <ClerkSettings /> : <PlainSettings />;
}

/**
 * The settings screen for a deployment that signs people in with Clerk.
 *
 * Clerk owns the session, so signing out here asks Clerk to end it.
 */
function ClerkSettings(): JSX.Element {
  const clerk = useClerk();

  const signOut = async (): Promise<void> => {
    await clerk.signOut({ redirectUrl: `${window.location.origin}${window.location.pathname}#/` });
  };

  return <SettingsLayout onSignOut={() => void signOut()} />;
}

/**
 * The settings screen for a deployment that signs people in with an email and
 * a password.
 */
function PlainSettings(): JSX.Element {
  const signOut = async (): Promise<void> => {
    const client = getSupabase();
    if (client) await client.auth.signOut();
    navigate("/console/signin");
  };

  return <SettingsLayout onSignOut={() => void signOut()} />;
}

function SettingsLayout({ onSignOut }: { onSignOut: () => void }): JSX.Element {
  const { user, tenant, tenants } = useConsole();
  const [theme, setTheme] = useTheme();

  return (
    <div className="split">
      <div className="stack">
        <Card title="Your account" subtitle="Who is using the console right now">
          <dl className="kv">
            <dt>Email</dt>
            <dd>{user.email || "—"}</dd>
            <dt>Your access</dt>
            <dd>{roleName(tenant?.role) || "—"}</dd>
            <dt>Businesses</dt>
            <dd>{tenants.length}</dd>
          </dl>
        </Card>

        <Card title="Appearance" subtitle="Light or dark, following your device by default">
          <Field label="Theme">
            <select
              value={theme}
              onChange={(event) => setTheme(event.target.value as "system" | "light" | "dark")}
            >
              <option value="system">Match system</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </Field>
        </Card>
      </div>

      <div className="stack">
        <Card title="Where your data lives" subtitle="The services this console talks to">
          <dl className="kv">
            <dt>Mediatic service</dt>
            <dd className="mono">{getConfig().apiBaseUrl}</dd>
            <dt>Where you sign in</dt>
            <dd>{isClerkConfigured() ? "Clerk" : isAuthConfigured() ? "Supabase" : "Not set up yet"}</dd>
          </dl>
          <div className="row" style={{ marginTop: "18px" }}>
            <button type="button" className="btn" onClick={onSignOut}>
              Sign out
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => navigate("/")}>
              Back to the product site
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
