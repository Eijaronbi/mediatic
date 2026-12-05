import { useState } from "react";
import type { FormEvent } from "react";
import { navigate } from "../hooks/useHashPath";
import { getSupabase } from "../lib/supabase";
import { getConfig, isAuthConfigured } from "../lib/config";
import { Field } from "../components/ui";
import { ArrowIcon } from "../components/icons";

const POINTS: Array<{ title: string; body: string }> = [
  {
    title: "Your tenants, your channels",
    body: "Every workspace, agent, connection and approval is scoped to the tenant you pick.",
  },
  {
    title: "Credentials stay server-side",
    body: "The browser only ever holds a session token. Platform tokens never reach the client.",
  },
  {
    title: "Every action is auditable",
    body: "Runs, tool calls and approval decisions are recorded with actor, target and reason.",
  },
];

/**
 * Turns an identity provider failure into something an operator can act on.
 *
 * The most common cause on a slow or proxied deployment is that the browser
 * could not reach the identity provider at all, so the raw network failure is
 * replaced with a message that names the dependency.
 */
function describeSignInError(message: string): string {
  const text = message.toLowerCase();

  if (text.includes("fetch failed") || text.includes("network")) {
    return "The identity provider could not be reached. Check the connection and try again.";
  }

  if (text.includes("invalid login")) {
    return "Those credentials were rejected. Check the email and password and try again.";
  }

  if (text.includes("email not confirmed")) {
    return "This account has not been confirmed yet. Confirm it from the sign-in email.";
  }

  return message;
}

export function SignIn(): JSX.Element {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const demoAccount = getConfig().demoAccount;

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const client = getSupabase();
    if (!client) return;

    setBusy(true);
    setError(null);

    const { error: signInError } = await client.auth.signInWithPassword({ email, password });

    setBusy(false);

    if (signInError) {
      setError(describeSignInError(signInError.message));
      return;
    }

    navigate("/console/overview");
  };

  return (
    <div className="auth">
      <aside className="auth__aside">
        <div>
          <span className="eyebrow">mediatic console</span>
          <h1 className="hero__title" style={{ fontSize: "clamp(2rem, 3.4vw, 2.75rem)" }}>
            Operate every channel from one governed pipeline.
          </h1>
          <div className="auth__points">
            {POINTS.map((point) => (
              <div className="auth__point" key={point.title}>
                <strong>{point.title}</strong>
                <span>{point.body}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="hero__note">API endpoint · {getConfig().apiBaseUrl}</p>
      </aside>

      <div className="auth__form-wrap">
        <form className="auth__form" onSubmit={(event) => void submit(event)}>
          <div>
            <h2 className="auth__title">Sign in to your workspace</h2>
            <p className="muted" style={{ marginTop: "8px" }}>
              Authentication is handled by the configured identity provider. mediatic never
              stores your password.
            </p>
          </div>

          {!isAuthConfigured() ? (
            <div className="notice notice--warn">
              <span>Identity provider not configured</span>
              <span>
                Set the Supabase URL and anon key for this deployment to enable sign-in. The
                public registry stays available without it.
              </span>
            </div>
          ) : null}

          {error ? (
            <div className="notice notice--bad">
              <span>Sign-in failed</span>
              <span>{error}</span>
            </div>
          ) : null}

          {demoAccount ? (
            <div className="notice notice--info">
              <span>Demo account</span>
              <span>
                This deployment publishes a demo operator:{" "}
                <code className="mono">{demoAccount.email}</code> /{" "}
                <code className="mono">{demoAccount.password}</code>
              </span>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => {
                  setEmail(demoAccount.email);
                  setPassword(demoAccount.password);
                }}
              >
                Fill the demo account
              </button>
            </div>
          ) : null}

          <Field label="Email">
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
            />
          </Field>

          <Field label="Password">
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••••"
            />
          </Field>

          <button type="submit" className="btn btn--primary" disabled={!isAuthConfigured() || busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowIcon />
          </button>

          <button type="button" className="btn btn--ghost" onClick={() => navigate("/")}>
            Back to the product site
          </button>
        </form>
      </div>
    </div>
  );
}
