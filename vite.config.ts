import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));

function copyBdDataPlugin(): Plugin {
  return {
    name: "bdpedia-copy-data",
    closeBundle() {
      const src = resolve(ROOT_DIR, "web", "data");
      const dst = resolve(ROOT_DIR, "dist", "data");
      if (existsSync(src)) {
        mkdirSync(dst, { recursive: true });
        cpSync(src, dst, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  root: resolve(ROOT_DIR, "web"),
  base: "./",
  publicDir: resolve(ROOT_DIR, "web", "public"),
  server: {
    host: "127.0.0.1",
    port: 8765,
    strictPort: false,
  },
  preview: {
    host: "127.0.0.1",
    port: 8765,
  },
  build: {
    outDir: resolve(ROOT_DIR, "dist"),
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
  },
  plugins: [copyBdDataPlugin()],
});
