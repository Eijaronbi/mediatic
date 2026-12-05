import { useEffect, useState } from "react";
import { getSupabase, isAuthConfigured } from "../lib/supabase";
import type { Session } from "../lib/supabase";

export interface AuthState {
  session: Session | null;
  loading: boolean;
  configured: boolean;
  error: string | null;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    session: null,
    loading: true,
    configured: isAuthConfigured(),
    error: null,
  });

  useEffect(() => {
    const client = getSupabase();

    if (!client) {
      setState({ session: null, loading: false, configured: false, error: null });
      return;
    }

    let active = true;

    void client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      setState({
        session: data.session,
        loading: false,
        configured: true,
        error: error?.message ?? null,
      });
    });

    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setState((previous) => ({ ...previous, session, loading: false }));
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return state;
}
