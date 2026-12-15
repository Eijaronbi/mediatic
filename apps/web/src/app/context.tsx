import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { apiRequest } from "../lib/api";
import type { MeResponse, TenantSummary } from "../lib/types";

const TENANT_STORAGE_KEY = "mediatic.tenant";

export interface ConsoleContextValue {
  token: string;
  user: { id: string; email: string };
  tenants: TenantSummary[];
  tenant: TenantSummary | null;
  selectTenant: (tenantId: string) => void;
  isSiteAdmin: boolean;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const ConsoleContext = createContext<ConsoleContextValue | null>(null);

function storedTenantId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TENANT_STORAGE_KEY);
}

export function ConsoleProvider({
  token,
  children,
}: {
  token: string;
  children: ReactNode;
}): JSX.Element {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(() => storedTenantId());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  useEffect(() => {
    let active = true;

    void apiRequest<MeResponse>("/v1/me", { token })
      .then((payload) => {
        if (!active) return;
        setMe(payload);
        setError(null);
        setTenantId((current) => {
          if (current && payload.tenants.some((tenant) => tenant.id === current)) return current;
          return payload.tenants[0]?.id ?? null;
        });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Could not load the account");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, nonce]);

  const selectTenant = useCallback((next: string) => {
    window.localStorage.setItem(TENANT_STORAGE_KEY, next);
    setTenantId(next);
  }, []);

  const tenant = useMemo(
    () => me?.tenants.find((entry) => entry.id === tenantId) ?? null,
    [me, tenantId],
  );

  const value = useMemo<ConsoleContextValue>(
    () => ({
      token,
      user: me?.user ?? { id: "", email: "" },
      tenants: me?.tenants ?? [],
      tenant,
      selectTenant,
      isSiteAdmin: me?.isSiteAdmin === true,
      loading,
      error,
      reload,
    }),
    [token, me, tenant, selectTenant, loading, error, reload],
  );

  return <ConsoleContext.Provider value={value}>{children}</ConsoleContext.Provider>;
}

export function useConsole(): ConsoleContextValue {
  const value = useContext(ConsoleContext);
  if (!value) throw new Error("useConsole must be used inside ConsoleProvider");
  return value;
}
