import { useCallback, useEffect, useRef, useState } from "react";
import { useClerk } from "@clerk/react";
import { CLERK_APPEARANCE } from "./appearance";

export type AuthMode = "signin" | "signup";

export interface AuthActions {
  open: (mode: AuthMode) => void;
  pending: AuthMode | null;
  problem: string | null;
}

/** Where a person lands once the identity provider says who they are. */
export function consoleHomeUrl(): string {
  return `${window.location.origin}${window.location.pathname}#/console/overview`;
}

/**
 * Opens the identity provider straight from a button.
 *
 * There is no page between the button and the form: the provider opens as
 * soon as its script is ready, and if it never arrives the person is told
 * what went wrong instead of watching a button spin.
 */
export function useClerkAuthActions(): AuthActions {
  const clerk = useClerk();
  const [pending, setPending] = useState<AuthMode | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const pendingRef = useRef<AuthMode | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const open = useCallback((mode: AuthMode): void => {
    setProblem(null);
    pendingRef.current = mode;
    setPending(mode);

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);

    timerRef.current = window.setTimeout(() => {
      if (pendingRef.current !== mode) return;
      pendingRef.current = null;
      setPending(null);
      setProblem("We could not reach the sign-in service. Check the connection and try again.");
    }, 8000);
  }, []);

  useEffect(() => {
    if (!pending || !clerk.loaded) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const options = {
      appearance: CLERK_APPEARANCE,
      fallbackRedirectUrl: consoleHomeUrl(),
      signUpFallbackRedirectUrl: consoleHomeUrl(),
    };

    try {
      if (pending === "signin") {
        void clerk.openSignIn(options);
      } else {
        void clerk.openSignUp(options);
      }
    } catch {
      setProblem("The sign-in service did not open. Check the connection and try again.");
    }

    pendingRef.current = null;
    setPending(null);
  }, [clerk, clerk.loaded, pending]);

  return { open, pending, problem };
}
