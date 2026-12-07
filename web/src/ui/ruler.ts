// Interactive Distance & Elevation Profile Ruler: click Point A -> Point B (or press D / click Profile button)
// to measure exact equal-area km, list crossed districts, and plot an SVG terrain + Sentinel-2 land-cover cross-section.
import { locName, t } from "../i18n";
import type { AppState, PreparedWorld } from "../types";

const COVER_COL: Record<number, string> = {
  3: "#2d6a4f",
  5: "#6b9946",
  6: "#52b788",
  7: "#80b918",
  8: "#38a3d1",
  9: "#d9a24b",
};

export function initRuler(
  w: PreparedWorld,
  state: AppState,
  { onChange, showToast }: { onChange?: () => void; showToast?: (msg: string) => void },
) {
  const btn = document.getElementById("btn-ruler");
  const panel = document.getElementById("ruler-panel");
  const mapEl = document.getElementById("map");

  function setMode(active: boolean): void {
    state.rulerMode = !!active;
    if (btn) btn.setAttribute("aria-pressed", String(state.rulerMode));
    if (mapEl) mapEl.style.cursor = state.rulerMode ? "crosshair" : "";
    if (state.rulerMode) {
      state.ruler = { a: null, b: null };
      if (panel) panel.hidden = true;
      showToast?.(t("rulerPickA"));
    } else {
      clear(false);
    }
    onChange?.();
  }

  function clear(exitMode = true): void {
    state.ruler = null;
    if (exitMode) {
      state.rulerMode = false;
      if (btn) btn.setAttribute("aria-pressed", "false");
      if (mapEl) mapEl.style.cursor = "";
    }
    if (panel) panel.hidden = true;
    onChange?.();
  }

  function handlePoint(wx: number, wy: number): void {
    if (!state.ruler?.a || state.ruler.b) {
      state.ruler = { a: [wx, wy], b: null };
      if (panel) panel.hidden = true;
      showToast?.(t("rulerPickB"));
      onChange?.();
      return;
    }
    state.ruler.b = [wx, wy];
    renderProfile();
    onChange?.();
  }

  function renderProfile(): void {
    if (!panel || !state.ruler?.a || !state.ruler?.b) return;
    const [x0, y0] = state.ruler.a;
    const [x1, y1] = state.ruler.b;
    const distKm = Math.hypot(x1 - x0, y1 - y0);
    const N = 48;
    const samples: { u: number; elev: number; col: string }[] = [];
    const crossed: string[] = [];
    const seenDist = new Set<string>();
    let maxElev = 10;

    for (let k = 0; k <= N; k++) {
      const u = k / N;
      const sx = x0 + (x1 - x0) * u;
      const sy = y0 + (y1 - y0) * u;
      const cell = w.grid.cellAt(sx, sy);
      const owner = cell >= 0 ? w.raw.owner[cell] : -1;
      const elev = cell >= 0 && owner !== -1 ? (w.raw.elev[cell] || 0) : 0;
      const cov = cell >= 0 && owner >= 0 ? (w.raw.cover[cell] || 7) : -1;
      if (elev > maxElev) maxElev = elev;
      samples.push({
        u,
        elev,
        col: owner === -1 ? "#1b5e8a" : (owner === -2 ? "#4a5b6a" : (COVER_COL[cov] || "#80b918")),
      });
      if (cell >= 0 && owner >= 0) {
        const di = w.raw.district?.[cell] ?? -1;
        if (di >= 0) {
          const dn = w.raw.districtNames?.[di];
          if (dn && !seenDist.has(dn)) {
            seenDist.add(dn);
            const cObj = w.cityByName?.get(dn);
            crossed.push(cObj ? locName(cObj) : dn);
          }
        }
      }
    }

    const W = 330, H = 74, padL = 28, padR = 8, padT = 8, padB = 16;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const stepW = pw / N;
    const barRects = samples.map((sp, idx) => {
      const x = padL + idx * stepW;
      const bh = Math.max(2, (sp.elev / maxElev) * ph);
      return `<rect x="${x.toFixed(1)}" y="${(padT + ph - bh).toFixed(1)}" width="${(stepW + 0.6).toFixed(1)}" height="${bh.toFixed(1)}" fill="${sp.col}" fill-opacity="0.82"/>`;
    }).join("");
    const linePts = samples.map((sp, idx) => `${(padL + idx * stepW).toFixed(1)},${(padT + ph - (sp.elev / maxElev) * ph).toFixed(1)}`).join(" ");

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
        <div style="font-size:12px;">
          <strong style="color:var(--gold-bright)">📏 ${Math.round(distKm)} km</strong>
          <span class="muted"> · ${t("rulerPeak")}: ${maxElev} m</span>
        </div>
        <button class="icon-btn" id="ruler-close" title="${t("rulerClear")}" aria-label="${t("rulerClear")}">✕</button>
      </div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:rgba(0,0,0,.25);border-radius:4px;">
        ${barRects}
        <polyline fill="none" stroke="#f8e098" stroke-width="1.4" points="${linePts}"/>
        <text x="${padL - 3}" y="${padT + 7}" text-anchor="end" font-size="8" fill="#b9ab88">${maxElev}m</text>
        <text x="${padL - 3}" y="${padT + ph}" text-anchor="end" font-size="8" fill="#b9ab88">0m</text>
        <text x="${padL}" y="${H - 3}" text-anchor="start" font-size="8" fill="#ecd08e">A (0 km)</text>
        <text x="${padL + pw}" y="${H - 3}" text-anchor="end" font-size="8" fill="#ecd08e">B (${Math.round(distKm)} km)</text>
      </svg>
      ${crossed.length ? `<div class="muted" style="font-size:11px;margin-top:5px;line-height:1.35;"><strong>${t("rulerCrossed")} (${crossed.length}):</strong> ${crossed.join(" → ")}</div>` : ""}
    `;
    panel.hidden = false;
    panel.querySelector("#ruler-close")?.addEventListener("click", () => clear(true));
  }

  if (btn) {
    btn.title = t("rulerTitle");
    btn.textContent = t("rulerBtn");
    btn.addEventListener("click", () => setMode(!state.rulerMode));
  }

  return {
    toggle: () => setMode(!state.rulerMode),
    clear,
    handlePoint,
    refresh() {
      if (btn) {
        btn.title = t("rulerTitle");
        btn.textContent = t("rulerBtn");
      }
      if (state.ruler?.a && state.ruler?.b) renderProfile();
    },
  };
}
