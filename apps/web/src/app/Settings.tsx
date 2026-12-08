import { useConsole } from "./context";
import { getConfig, isAuthConfigured } from "../lib/config";
import { getSupabase } from "../lib/supabase";
import { useTheme } from "../hooks/useTheme";
import { Card, Field } from "../components/ui";
import { navigate } from "../hooks/useHashPath";

export function Settings(): JSX.Element {
  const { user, tenant, tenants, token } = useConsole();
  const [theme, setTheme] = useTheme();

  const signOut = async (): Promise<void> => {
    const client = getSupabase();
    if (client) await client.auth.signOut();
    navigate("/console/signin");
  };

  return (
    <div className="split">
      <div className="stack">
        <Card title="Your account" subtitle="Who is using the console right now">
          <dl className="kv">
            <dt>Email</dt>
            <dd>{user.email || "—"}</dd>
            <dt>User id</dt>
            <dd className="mono">{user.id || "—"}</dd>
            <dt>Role</dt>
            <dd>{tenant?.role ?? "—"}</dd>
            <dt>Tenants</dt>
            <dd>{tenants.length}</dd>
            <dt>Session token</dt>
            <dd className="mono">{token.length > 0 ? `${token.slice(0, 12)}…` : "missing"}</dd>
          </dl>
        </Card>

        <Card title="Appearance" subtitle="Light or dark, following your device by default">
          <Field label="Theme">
            <select value={theme} onChange={(event) => setTheme(event.target.value as "system" | "light" | "dark")}>
              <option value="system">Match system</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </Field>
        </Card>
      </div>

      <div className="stack">
        <Card title="Connection" subtitle="Where your console is talking to">
          <dl className="kv">
            <dt>API base URL</dt>
            <dd className="mono">{getConfig().apiBaseUrl}</dd>
            <dt>Identity provider</dt>
            <dd className="mono">{getConfig().supabaseUrl || "not configured"}</dd>
            <dt>Auth configured</dt>
            <dd>{isAuthConfigured() ? "yes" : "no"}</dd>
          </dl>
          <div className="row" style={{ marginTop: "18px" }}>
            <button type="button" className="btn" onClick={() => void signOut()}>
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
