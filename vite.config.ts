import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.resolve(rootDir, "client"),
  plugins: [react()],
  css: {
    postcss: path.resolve(rootDir, "postcss.config.cjs"),
  },
  build: {
    outDir: path.resolve(rootDir, "dist/client"),
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: false,
      },
    },
  },
});
