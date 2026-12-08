#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];

function check(condition, message) {
  if (!condition) problems.push(message);
}

const vercelPath = resolve(root, "vercel.json");
check(existsSync(vercelPath), "vercel.json is missing at the repository root");

if (existsSync(vercelPath)) {
  const raw = readFileSync(vercelPath, "utf8");
  let config;
  try {
    config = JSON.parse(raw);
  } catch (error) {
    problems.push(`vercel.json is not valid JSON: ${error.message}`);
  }

  if (config) {
    check(
      typeof config.buildCommand === "string" && config.buildCommand.includes("@mediatic/web"),
      "vercel.json must build the web workspace (pnpm --filter @mediatic/web build)",
    );
    check(config.outputDirectory === "apps/web/dist", "vercel.json must publish apps/web/dist");
    check(
      Array.isArray(config.rewrites) && config.rewrites.some((rule) => rule.source === "/config.json"),
      "vercel.json must rewrite /config.json to /api/config",
    );
    check(
      Array.isArray(config.rewrites) &&
        config.rewrites.some((rule) => String(rule.destination).includes("index.html")),
      "vercel.json must fall back to index.html for the console routes",
    );
  }
}

const functionPath = resolve(root, "api/config.ts");
check(existsSync(functionPath), "api/config.ts (the runtime config function) is missing");
if (existsSync(functionPath)) {
  const source = readFileSync(functionPath, "utf8");
  check(source.includes("export default function handler"), "api/config.ts must export a default handler");
  check(source.includes("no-store"), "api/config.ts must answer with Cache-Control: no-store");
}

if (problems.length > 0) {
  console.error("Vercel deployment contract failed:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log("Vercel deployment contract OK: build command, output directory, rewrites and runtime config function.");
