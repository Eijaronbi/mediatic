import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiProxy = {
  "/api": {
    target: "http://localhost:4000",
    changeOrigin: true,
    rewrite: (path: string): string => path.replace(/^\/api/, ""),
  },
};

export default defineConfig({
  plugins: [react()],
  envPrefix: ["VITE_"],
  server: {
    port: 5173,
    host: true,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    host: true,
    proxy: apiProxy,
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    target: "es2022",
  },
});
