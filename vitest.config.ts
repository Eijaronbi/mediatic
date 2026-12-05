import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = {
  "@mediatic/shared": fileURLToPath(new URL("./packages/shared/src/index.ts", import.meta.url)),
  "@mediatic/config": fileURLToPath(new URL("./packages/config/src/index.ts", import.meta.url)),
  "@mediatic/database": fileURLToPath(new URL("./packages/database/src/index.ts", import.meta.url)),
  "@mediatic/integrations": fileURLToPath(new URL("./packages/integrations/src/index.ts", import.meta.url)),
  "@mediatic/agents": fileURLToPath(new URL("./packages/agents/src/index.ts", import.meta.url)),
  "@mediatic/workflows": fileURLToPath(new URL("./packages/workflows/src/index.ts", import.meta.url)),
};

export default defineConfig({
  resolve: { alias },
  test: {
    globals: false,
    environment: "node",
    include: ["packages/*/tests/**/*.test.ts", "apps/*/tests/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
});
