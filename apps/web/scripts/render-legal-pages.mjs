import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(webRoot, "dist");
const workDir = join(webRoot, ".legal-build");
const basePath = process.env.BASE_PATH ?? "/";

const PAGES = ["privacy-policy", "terms", "data-deletion"];

const AMP = String.fromCharCode(38);

function escapeHtml(value) {
  return value
    .replace(/&/g, `${AMP}amp;`)
    .replace(/</g, `${AMP}lt;`)
    .replace(/>/g, `${AMP}gt;`)
    .replace(/"/g, `${AMP}quot;`);
}

async function buildServerBundle() {
  await build({
    configFile: false,
    root: webRoot,
    logLevel: "error",
    build: {
      ssr: "src/site/legal/ssrEntry.tsx",
      outDir: join(workDir, "server"),
      emptyOutDir: true,
      minify: false,
      rollupOptions: {
        output: { entryFileNames: "ssr.mjs", format: "esm" },
      },
    },
  });

  return join(workDir, "server", "ssr.mjs");
}

async function buildClientBundle() {
  await build({
    configFile: false,
    root: webRoot,
    logLevel: "error",
    build: {
      outDir: join(workDir, "client"),
      emptyOutDir: true,
      minify: true,
      lib: {
        entry: "src/site/legal/clientEntry.ts",
        name: "MediaticLegal",
        formats: ["iife"],
        fileName: () => "legal.js",
      },
    },
  });

  return join(workDir, "client", "legal.js");
}

async function builtStyles() {
  const assetsDir = join(distDir, "assets");
  const files = await readdir(assetsDir);
  const styles = files.filter((file) => file.endsWith(".css"));

  const parts = [];
  for (const file of styles) {
    parts.push(await readFile(join(assetsDir, file), "utf8"));
  }

  return parts.join("\n");
}

function documentHtml({ title, description, body, styles, script }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)} — mediatic</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="theme-color" content="#f4f1ea" />
    <meta name="mediatic-base" content="${escapeHtml(basePath)}" />
    <meta property="og:title" content="${escapeHtml(title)} — mediatic" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:type" content="website" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&display=swap"
      rel="stylesheet"
    />
    <style>${styles}</style>
  </head>
  <body>
    <div id="root">${body}</div>
    <script>${script}</script>
  </body>
</html>
`;
}

async function main() {
  if (!existsSync(distDir)) {
    throw new Error("The site has not been built yet. Run vite build first.");
  }

  const serverBundle = await buildServerBundle();
  const clientBundle = await buildClientBundle();

  const styles = await builtStyles();
  const script = await readFile(clientBundle, "utf8");
  const module = await import(pathToFileURL(serverBundle).href);

  for (const slug of PAGES) {
    const body = module.renderLegalPage(slug);
    const meta = module.legalPageMetadata(slug);

    const html = documentHtml({
      title: meta.title,
      description: meta.description,
      body,
      styles,
      script,
    });

    const folder = join(distDir, slug);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "index.html"), html, "utf8");
    await writeFile(join(distDir, `${slug}.html`), html, "utf8");

    console.log(`legal page written: ${slug}`);
  }

  await rm(workDir, { recursive: true, force: true });
}

await main();
