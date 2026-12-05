export interface IconProps {
  size?: number;
  className?: string;
}

function frame(path: JSX.Element, size: number, className: string | undefined): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {path}
    </svg>
  );
}

export function OverviewIcon({ size = 17, className }: IconProps): JSX.Element {
  return frame(
    <>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </>,
    size,
    className,
  );
}

export function AgentsIcon({ size = 17, className }: IconProps): JSX.Element {
  return frame(
    <>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 20c0-3.6 3.1-5.6 7-5.6s7 2 7 5.6" />
    </>,
    size,
    className,
  );
}

export function IntegrationsIcon({ size = 17, className }: IconProps): JSX.Element {
  return frame(
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11.4 7" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7L12.6 17" />
    </>,
    size,
    className,
  );
}

export function ApprovalsIcon({ size = 17, className }: IconProps): JSX.Element {
  return frame(
    <>
      <path d="M20 6 9 17l-5-5" />
    </>,
    size,
    className,
  );
}

export function WorkflowsIcon({ size = 17, className }: IconProps): JSX.Element {
  return frame(
    <>
      <rect x="3" y="3" width="6" height="6" rx="1" />
      <rect x="15" y="15" width="6" height="6" rx="1" />
      <path d="M9 6h4a4 4 0 0 1 4 4v5" />
    </>,
    size,
    className,
  );
}

export function SettingsIcon({ size = 17, className }: IconProps): JSX.Element {
  return frame(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
    </>,
    size,
    className,
  );
}

export function ArrowIcon({ size = 15, className }: IconProps): JSX.Element {
  return frame(
    <>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </>,
    size,
    className,
  );
}
