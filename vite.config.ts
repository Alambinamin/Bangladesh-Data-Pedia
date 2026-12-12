import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));

function copyBdDataAndStampSwPlugin(): Plugin {
  return {
    name: "bdpedia-copy-data-and-stamp-sw",
    closeBundle() {
      const distDir = resolve(ROOT_DIR, "dist");
      const src = resolve(ROOT_DIR, "web", "data");
      const dst = resolve(distDir, "data");
      if (existsSync(src)) {
        mkdirSync(dst, { recursive: true });
        cpSync(src, dst, { recursive: true });
      }

      const swPath = resolve(distDir, "sw.js");
      if (!existsSync(swPath)) return;

      const assetsDir = resolve(distDir, "assets");
      const assetFiles = existsSync(assetsDir)
        ? readdirSync(assetsDir).filter((f) => /\.(js|css|svg|png|woff2?)$/i.test(f)).sort()
        : [];
      const dataFiles = existsSync(dst)
        ? readdirSync(dst).filter((f) => f.endsWith(".json")).sort()
        : [];

      const hash = createHash("sha256");
      for (const f of assetFiles) hash.update(`a:${f}:${statSync(resolve(assetsDir, f)).size};`);
      for (const f of dataFiles) hash.update(`d:${f}:${statSync(resolve(dst, f)).size};`);
      const indexHtml = resolve(distDir, "index.html");
      if (existsSync(indexHtml)) hash.update(readFileSync(indexHtml));
      const stamp = hash.digest("hex").slice(0, 10);

      const precacheList = [
        "./",
        "./index.html",
        "./manifest.webmanifest",
        "./icon.svg",
        "./icon-192.png",
        "./icon-512.png",
        ...assetFiles.map((f) => `./assets/${f}`),
        ...dataFiles.map((f) => `./data/${f}`),
      ];

      let sw = readFileSync(swPath, "utf-8");
      sw = sw.replace(
        /const CACHE_NAME = "[^"]+";/,
        `const CACHE_NAME = "bd-pedia-${stamp}";`,
      );
      sw = sw.replace(
        /const CORE_PRECACHE = \[[\s\S]*?\];/,
        `const CORE_PRECACHE = ${JSON.stringify(precacheList, null, 2)};`,
      );
      writeFileSync(swPath, sw, "utf-8");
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
  plugins: [copyBdDataAndStampSwPlugin()],
});
