import type { ReactNode } from "react";
import { navigate } from "../hooks/useHashPath";
import { isClerkConfigured } from "../lib/clerk";
import { useClerkAuthActions, type AuthMode } from "../lib/auth-actions";

interface AuthButtonProps {
  mode: AuthMode;
  className?: string;
  children: ReactNode;
}

/**
 * A button that starts the sign-in or the sign-up.
 *
 * When the identity provider is configured it opens directly, so the person
 * never has to press a second button. Deployments without a provider keep
 * the console's own sign-in page.
 */
export function AuthButton({ mode, className, children }: AuthButtonProps): JSX.Element {
  if (!isClerkConfigured()) {
    const path = mode === "signin" ? "/console/signin" : "/console/signup";
    return (
      <button type="button" className={className} onClick={() => navigate(path)}>
        {children}
      </button>
    );
  }

  return <ProviderAuthButton mode={mode} className={className}>{children}</ProviderAuthButton>;
}

function ProviderAuthButton({ mode, className, children }: AuthButtonProps): JSX.Element {
  const { open, pending, problem } = useClerkAuthActions();

  return (
    <span className="auth-action">
      <button type="button" className={className} onClick={() => open(mode)} disabled={pending !== null}>
        {children}
      </button>
      {problem ? (
        <span className="auth-action__problem" role="status">
          {problem}
        </span>
      ) : null}
    </span>
  );
}
