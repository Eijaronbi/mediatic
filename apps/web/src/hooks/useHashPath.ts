import { useEffect, useState } from "react";

export function currentPath(): string {
  if (typeof window === "undefined") return "/";
  const raw = window.location.hash.replace(/^#/, "");
  return raw.length > 0 ? raw : "/";
}

export function navigate(path: string): void {
  const target = path.startsWith("/") ? path : `/${path}`;
  if (currentPath() === target) return;
  window.location.hash = target;
}

export function useHashPath(): string {
  const [path, setPath] = useState<string>(() => currentPath());

  useEffect(() => {
    const onChange = (): void => setPath(currentPath());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  return path;
}
