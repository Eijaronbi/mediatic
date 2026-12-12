#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..");
const definitionsPath = join(repoRoot, "packages/workflows/src/definitions.ts");
const outputDir = join(repoRoot, "infrastructure/n8n/workflows");

const source = await readFile(definitionsPath, "utf8");

const pattern =
  /key:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*description:\s*"([^"]+)",\s*webhookPath:\s*"([^"]+)",\s*queue:\s*"([^"]+)"/g;

const definitions = [];
let match;

while ((match = pattern.exec(source)) !== null) {
  const [, key, name, description, webhookPath, queue] = match;
  definitions.push({ key, name, description, webhookPath, queue });
}

if (definitions.length === 0) {
  console.error(`No workflow definitions found in ${definitionsPath}`);
  process.exit(1);
}

function nodeId(key, suffix) {
  const hex = createHash("sha1").update(`${key}:${suffix}`).digest("hex").slice(0, 12);
  return `${hex.slice(0, 8)}-0000-4000-8000-${hex}`;
}

function workflowFile(definition) {
  const { key, name, description, webhookPath, queue } = definition;

  return {
    name: `Mediatic · ${name}`,
    nodes: [
      {
        parameters: {
          httpMethod: "POST",
          path: webhookPath,
          responseMode: "responseNode",
          options: {},
        },
        id: nodeId(key, "webhook"),
        name: "Webhook",
        type: "n8n-nodes-base.webhook",
        typeVersion: 2,
        position: [240, 300],
        webhookId: webhookPath.replace(/[^a-z0-9]+/gi, "-"),
      },
      {
        parameters: {
          respondWith: "text",
          responseBody: `={{ JSON.stringify({ workflow: '${key}', queue: '${queue}', receivedAt: $now.toISO(), tenantId: $('Webhook').item.json.body.tenantId ?? '' }) }}`,
          options: { responseCode: 200 },
        },
        id: nodeId(key, "respond"),
        name: "Respond",
        type: "n8n-nodes-base.respondToWebhook",
        typeVersion: 1.1,
        position: [460, 300],
        notes: description,
      },
    ],
    connections: {
      Webhook: {
        main: [[{ node: "Respond", type: "main", index: 0 }]],
      },
    },
    active: false,
    settings: { executionOrder: "v1" },
    pinData: {},
    meta: { templateCredsSetupCompleted: true },
    tags: [],
    "x-mediatic-stub": true,
    "x-mediatic-description": description,
  };
}

await mkdir(outputDir, { recursive: true });

for (const definition of definitions) {
  const file = join(outputDir, `${definition.key}.json`);

  // Hand-authored workflows (the full pipelines) are committed as real n8n
  // workflows. Never overwrite them with the generated stub.
  if (existsSync(file)) {
    const current = await readFile(file, "utf8");
    if (current.includes('"x-mediatic-authored": true')) {
      console.log(`kept ${file} (hand-authored workflow)`);
      continue;
    }
  }

  // A generated file is a placeholder for a workflow nobody has written yet.
  // It stays inactive so n8n does not run a two-node stub in production.
  await writeFile(file, `${JSON.stringify(workflowFile(definition), null, 2)}\n`, "utf8");
  console.log(`wrote ${file} (inactive stub)`);
}

console.log(`${definitions.length} workflow definitions generated`);
