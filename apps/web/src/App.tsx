import { useCallback, useEffect, useState } from "react";
import { useAuth as useClerkAuth } from "@clerk/react";
import { useHashPath } from "./hooks/useHashPath";
import { useAuth } from "./hooks/useAuth";
import { useTheme } from "./hooks/useTheme";
import { Landing } from "./site/Landing";
import { DataDeletion, PrivacyPolicy, Terms } from "./site/legal/pages";
import { Console } from "./app/Console";
import { SignIn } from "./app/SignIn";
import { useClerkAuthActions } from "./lib/auth-actions";
import { decideConsoleGate } from "./lib/sign-in-gate";
import {
  clearStoredSession,
  describeSessionError,
  exchangeClerkToken,
  isClerkConfigured,
  readStoredSession,
  storeSession,
  type MediaticSession,
} from "./lib/clerk";
import { ErrorNotice, LoadingState } from "./components/ui";

/** How often the Mediatic session is renewed while the tab stays open. */
const RENEW_EVERY_MS = 45 * 60 * 1000;

const LEGAL_ROUTES: Record<string, JSX.Element> = {
  "/privacy-policy": <PrivacyPolicy />,
  "/terms": <Terms />,
  "/data-deletion": <DataDeletion />,
};

export function App(): JSX.Element {
  const path = useHashPath();
  useTheme();

  const consoleRoute = path.startsWith("/console");

  if (!consoleRoute) {
    const legalPage = LEGAL_ROUTES[path];
    if (legalPage) return legalPage;

    const browserPath = window.location.pathname.replace(/\/+$/, "");
    const legalPath = Object.keys(LEGAL_ROUTES).find((route) => browserPath === route);
    if (legalPath) return LEGAL_ROUTES[legalPath] as JSX.Element;

    return <Landing />;
  }

  return isClerkConfigured() ? <ClerkConsole /> : <PasswordConsole />;
}

/**
 * The console behind Clerk.
 *
 * Clerk holds the session; Mediatic holds the workspace. The two are joined
 * once, when the person signs in, and the joined session is renewed quietly
 * in the background so nobody is asked to sign in again mid-task.
 */
function ClerkConsole(): JSX.Element {
  const clerk = useClerkAuth();
  const [session, setSession] = useState<MediaticSession | null>(() => readStoredSession());
  const [error, setError] = useState<string | null>(null);
  const [providerUnreachable, setProviderUnreachable] = useState(false);

  const renew = useCallback(async (): Promise<void> => {
    try {
      const token = await clerk.getToken();
      if (!token) {
        throw new Error("That sign-in link has expired. Please sign in again.");
      }

      const next = await exchangeClerkToken(token);
      storeSession(next);
      setSession(next);
      setError(null);
    } catch (cause: unknown) {
      setError(describeSessionError(cause instanceof Error ? cause.message : "Sign-in failed"));
    }
  }, [clerk]);

  useEffect(() => {
    if (!clerk.isLoaded) return;

    if (!clerk.isSignedIn) {
      clearStoredSession();
      setSession(null);
      return;
    }

    void renew();
  }, [clerk.isLoaded, clerk.isSignedIn, renew]);

  useEffect(() => {
    if (!clerk.isSignedIn || !session) return;

    const timer = window.setInterval(() => void renew(), RENEW_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [clerk.isSignedIn, session, renew]);

  useEffect(() => {
    if (clerk.isLoaded) {
      setProviderUnreachable(false);
      return;
    }

    const timer = window.setTimeout(() => setProviderUnreachable(true), 10000);
    return () => window.clearTimeout(timer);
  }, [clerk.isLoaded]);

  const gate = decideConsoleGate({
    isLoaded: clerk.isLoaded,
    isSignedIn: clerk.isSignedIn === true,
    hasSession: session !== null,
  });

  if (gate === "checking") {
    return (
      <div className="state" style={{ paddingTop: "40vh" }}>
        {providerUnreachable ? (
          <>
            <ErrorNotice message="We could not reach the sign-in service. Check the connection and try again." />
            <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
              Try again
            </button>
          </>
        ) : (
          <>
            <span className="spinner" /> <span>Checking the session</span>
          </>
        )}
      </div>
    );
  }

  if (gate === "opening-sign-in") return <OpeningSignIn />;

  if (!session) {
    return (
      <div className="state" style={{ paddingTop: "40vh" }}>
        {error ? (
          <ErrorNotice message={error} />
        ) : (
          <>
            <span className="spinner" /> <span>Opening your workspace</span>
          </>
        )}
        {error ? (
          <button type="button" className="btn btn--primary" onClick={() => void renew()}>
            Try again
          </button>
        ) : null}
      </div>
    );
  }

  return <Console token={session.accessToken} />;
}

/**
 * Opens the identity provider the moment a signed-out person reaches the console.
 *
 * Nothing is drawn between the console address and the provider's own form,
 * only a neutral line while it opens.
 */
function OpeningSignIn(): JSX.Element {
  const { open, problem } = useClerkAuthActions();

  useEffect(() => {
    open("signin");
  }, [open]);

  return (
    <div className="state" style={{ paddingTop: "40vh" }}>
      {problem ? (
        <>
          <ErrorNotice message={problem} />
          <button type="button" className="btn btn--primary" onClick={() => open("signin")}>
            Try again
          </button>
        </>
      ) : (
        <>
          <span className="spinner" /> <span>Opening sign in…</span>
        </>
      )}
    </div>
  );
}

/**
 * The console behind a plain email and password.
 *
 * It stays for deployments that have no Clerk application yet, so the console
 * never becomes unreachable while the identity provider is being set up.
 */
function PasswordConsole(): JSX.Element {
  const auth = useAuth();

  if (auth.loading) {
    return (
      <div className="state" style={{ paddingTop: "40vh" }}>
        <span className="spinner" /> <span>Checking the session</span>
      </div>
    );
  }

  if (!auth.session) return <SignIn />;

  return <Console token={auth.session.access_token} />;
}

export { LoadingState };
