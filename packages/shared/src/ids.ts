import { randomUUID } from "node:crypto";

export function newId(): string {
  return randomUUID();
}

export function newIdempotencyKey(prefix = "idem"): string {
  return `${prefix}_${randomUUID()}`;
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
