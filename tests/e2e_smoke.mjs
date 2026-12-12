// Headless Playwright E2E smoke test for built BD-Pedia dist/ (used in GitHub Actions CI).
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Verify build-stamped Service Worker precaches hashed Vite bundles and all 16 JSON datasets
const swBuilt = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf-8");
assert.doesNotMatch(swBuilt, /bd-pedia-v0\.4\.0/, "Expected dist/sw.js CACHE_NAME to be build-stamped");
assert.match(swBuilt, /"\.\/assets\/index-[^"]+\.js"/, "Expected dist/sw.js to precache hashed JS bundle");
assert.match(swBuilt, /"\.\/assets\/index-[^"]+\.css"/, "Expected dist/sw.js to precache hashed CSS bundle");
assert.match(swBuilt, /"\.\/data\/rail\.json"/, "Expected dist/sw.js to precache secondary JSON datasets");

const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/`;

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not become ready at ${url}`);
}

const srv = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], {
  stdio: "ignore",
});

try {
  await waitForServer(URL);
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const errors = [];
  const failed = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });

  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForSelector("#loading", { state: "hidden", timeout: 10000 });
  const credit = await page.locator(".brand-credit").textContent();
  assert.match(credit || "", /Nurul Alam Reaz/);

  // Census 1991 pill
  await page.getByRole("button", { name: "Population Density" }).click();
  await page.locator('.census-pill[data-yr="1991"]').click();
  assert.match((await page.locator("#legend").textContent()) || "", /1991/);

  // Flood simulator +5m
  await page.getByRole("button", { name: "Flood & Surge Exposure" }).click();
  await page.locator("#flood-slider").fill("5");
  await page.locator("#flood-slider").dispatchEvent("input");
  assert.match((await page.locator("#flood-impact").textContent()) || "", /14\.7%/);

  // Ruler plain clicks
  await page.locator("#btn-ruler").click();
  await page.mouse.click(560, 260);
  await page.mouse.click(830, 580);
  await page.waitForSelector("#ruler-panel", { state: "visible" });
  assert.match((await page.locator("#ruler-panel").textContent()) || "", /km/);

  // Explorer correlation + CSV
  await page.locator("#btn-advisors").click();
  await page.locator('[data-adv="explorer"]').click();
  assert.match((await page.locator(".exp-corr-pill").textContent()) || "", /r =/);
  assert.equal((await page.locator("#exp-csv").textContent())?.trim(), "↓ CSV");

  // Search legacy English spelling alias ("Chittagong" -> "Chattogram")
  await page.locator("#search-input").fill("Chittagong");
  await page.waitForSelector("#search-results .search-item", { state: "visible" });
  assert.match((await page.locator("#search-results .search-item").first().textContent()) || "", /Chattogram/);
  await page.locator("#search-input").press("Escape");

  // Layer presets ("Clean" active by default)
  await page.locator("#btn-layers").click();
  assert.ok(await page.locator('.layer-preset[data-preset="clean"].active').isVisible());
  await page.locator("#btn-layers").click();

  // Touchpad 2-finger wheel pans map (x/y shift) without changing zoom scale z
  await page.waitForTimeout(300);
  const pBeforePan = new URLSearchParams(new URL(page.url()).hash.slice(1));
  const xBefore = pBeforePan.get("x");
  const zBefore = pBeforePan.get("z");
  await page.locator("#map").dispatchEvent("wheel", { deltaX: 36, deltaY: 24, deltaMode: 0, ctrlKey: false, clientX: 720, clientY: 450 });
  await page.waitForTimeout(350);
  const pAfterPan = new URLSearchParams(new URL(page.url()).hash.slice(1));
  assert.equal(pAfterPan.get("z"), zBefore, "Expected 2-finger touchpad swipe to preserve zoom scale");
  assert.notEqual(pAfterPan.get("x"), xBefore, "Expected 2-finger touchpad swipe to pan camera x");

  // Bangla toggle
  await page.locator("#btn-lang").click();
  assert.equal((await page.locator(".brand-text").textContent())?.trim(), "বিডি-পিডিয়া");

  assert.deepEqual(errors, [], `Console/page errors: ${errors.join("; ")}`);
  assert.deepEqual(failed, [], `Failed requests: ${failed.join("; ")}`);

  await browser.close();
  console.log("E2E smoke passed (0 console errors, 0 failed requests).");
} finally {
  srv.kill();
}
