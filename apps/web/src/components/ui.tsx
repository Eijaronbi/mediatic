import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "ok" | "warn" | "bad" | "info";

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }): JSX.Element {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Logo({ sub }: { sub?: string }): JSX.Element {
  return (
    <span className="nav__brand">
      mediatic
      {sub ? <span>{sub}</span> : null}
    </span>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  flush,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}): JSX.Element {
  return (
    <section className="card">
      <header className="card__head">
        <div>
          <h2 className="card__title">{title}</h2>
          {subtitle ? <p className="card__subtitle">{subtitle}</p> : null}
        </div>
        {actions ? <div className="row">{actions}</div> : null}
      </header>
      <div className={flush ? "card__body card__body--flush" : "card__body"}>{children}</div>
    </section>
  );
}

export function Stat({
  value,
  label,
  hint,
}: {
  value: ReactNode;
  label: string;
  hint?: ReactNode;
}): JSX.Element {
  return (
    <div className="stat">
      <span className="stat__value">{value}</span>
      <span className="stat__label">{label}</span>
      {hint ? <span className="stat__hint">{hint}</span> : null}
    </div>
  );
}

export function StatusDot({ state }: { state: "ok" | "warn" | "bad" | "idle" }): JSX.Element {
  const className = state === "idle" ? "status-dot" : `status-dot status-dot--${state}`;
  return <span className={className} aria-hidden="true" />;
}

export function Spinner(): JSX.Element {
  return <span className="spinner" role="status" aria-label="Loading" />;
}

export function LoadingState({ label = "Loading" }: { label?: string }): JSX.Element {
  return (
    <div className="state">
      <Spinner /> <span>{label}</span>
    </div>
  );
}

export function ErrorNotice({ message }: { message: string }): JSX.Element {
  return (
    <div className="notice notice--bad">
      <span>Request failed</span>
      <span>{message}</span>
    </div>
  );
}

export function EmptyState({ message }: { message: string }): JSX.Element {
  return <div className="state">{message}</div>;
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
