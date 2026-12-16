import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { navigate } from "../hooks/useHashPath";
import { getSupabase } from "../lib/supabase";
import { getConfig, isAuthConfigured } from "../lib/config";
import { isClerkConfigured } from "../lib/clerk";
import { useClerkAuthActions } from "../lib/auth-actions";
import { Field } from "../components/ui";
import { ArrowIcon } from "../components/icons";

const POINTS: Array<{ title: string; body: string }> = [
  {
    title: "Your business, your channels",
    body: "Every post, connection and approval stays inside the business you pick.",
  },
  {
    title: "Your details stay with Clerk",
    body: "Mediatic never sees or stores your password. Clerk holds it, and we only get a sign-in session.",
  },
  {
    title: "Nothing happens without you",
    body: "Posts and budgets wait for your approval. Every action is recorded.",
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
    return "We could not reach the sign-in service. Check the connection and try again.";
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
  return (
    <div className="auth">
      <aside className="auth__aside">
        <div>
          <span className="eyebrow">mediatic console</span>
          <h1 className="hero__title" style={{ fontSize: "clamp(2rem, 3.4vw, 2.75rem)" }}>
            Write it. Approve it. Publish it. One place.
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
        <p className="hero__note">Everything your team does stays in one place</p>
      </aside>

      <div className="auth__form-wrap">
        {isClerkConfigured() ? <ClerkSignIn /> : <PasswordSignIn />}
      </div>
    </div>
  );
}

/**
 * Sign-in through Clerk.
 *
 * Clerk draws the form, so the browser never handles a password here. The
 * panel explains what happens next in plain words, because a sign-in screen
 * is the first thing a new customer reads.
 */
function ClerkSignIn(): JSX.Element {
  const { open, pending, problem } = useClerkAuthActions();

  useEffect(() => {
    open("signin");
  }, [open]);

  return (
    <div className="auth__form">
      <div>
        <h2 className="auth__title">Sign in to your workspace</h2>
        <p className="muted" style={{ marginTop: "8px" }}>
          Continue with Google or GitHub, or have a one-time code sent to your email.
        </p>
      </div>

      {problem ? (
        <div className="notice notice--bad">
          <span>Sign-in did not open</span>
          <span>{problem}</span>
        </div>
      ) : null}

      <button type="button" className="btn btn--primary" onClick={() => open("signin")} disabled={pending !== null}>
        {pending ? "Opening sign in…" : "Open sign in"} <ArrowIcon />
      </button>

      <div className="notice notice--info">
        <span>What happens next</span>
        <span>
          Clerk asks who you are. Continue with Google or GitHub, or have a one-time code sent to
          your email. Once you are in, Mediatic opens your business and you land on the home page,
          with everything your team has done waiting for you.
        </span>
      </div>

      <button type="button" className="btn btn--ghost" onClick={() => navigate("/")}>
        Back to the product site
      </button>
    </div>
  );
}

/**
 * Sign-in with an email and a password.
 *
 * It stays for deployments that have no Clerk application yet, so the console
 * never becomes unreachable while the identity provider is being set up.
 */
function PasswordSignIn(): JSX.Element {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /**
   * Signs in with the account the deployment published for a preview.
   *
   * A preview deployment publishes one account so a reviewer can look at the
   * console without typing anything. A deployment that publishes no account
   * never reaches this code, so the sign-in form is all a customer sees.
   */
  useEffect(() => {
    const demo = getConfig().demoAccount;
    if (!demo) return;

    const client = getSupabase();
    if (!client) return;

    let active = true;

    void client.auth.signInWithPassword({ email: demo.email, password: demo.password }).then(
      ({ error: signInError }) => {
        if (!active) return;
        if (signInError) {
          setError(describeSignInError(signInError.message));
          return;
        }
        navigate("/console/overview");
      },
    );

    return () => {
      active = false;
    };
  }, []);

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
    <form className="auth__form" onSubmit={(event) => void submit(event)}>
      <div>
        <h2 className="auth__title">Sign in to your workspace</h2>
        <p className="muted" style={{ marginTop: "8px" }}>
          Sign-in is handled by the configured identity provider. Mediatic never stores your
          password.
        </p>
      </div>

      {!isAuthConfigured() ? (
        <div className="notice notice--warn">
          <span>Sign-in is not ready yet</span>
          <span>
            This deployment has no sign-in service configured. The public site stays available
            without it.
          </span>
        </div>
      ) : null}

      {error ? (
        <div className="notice notice--bad">
          <span>Sign-in failed</span>
          <span>{error}</span>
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
  );
}
