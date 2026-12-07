// Map lenses dock, full picker dialog, dynamic color-ramp legend, animated 1991-2022 census timeline, and Flood Simulator slider.
import { getDensityScale, getFloodOverlayData } from "../world";
import { locGroup, locLensLabel, t } from "../i18n";
import type { AppState, CensusYear, LensDef, LensFile, PreparedWorld } from "../types";

export function formatLensValue(lens: LensDef, val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return "—";
  if (lens.unit === "%") return `${val.toFixed(1)}%`;
  if (lens.unit === "m") return `${Math.round(val)} m`;
  if (lens.unit === "people / km²") return `${Math.round(val).toLocaleString()} / km²`;
  if (lens.unit === "$M / km²") return `$${val >= 10 ? val.toFixed(0) : val.toFixed(1)}M / km²`;
  if (lens.unit === "$ / capita") return `$${Math.round(val).toLocaleString()} / cap`;
  if (lens.unit === "index (0–100)") return `${val.toFixed(1)} / 100`;
  return `${val.toFixed(1)} ${lens.unit}`;
}

export function lensValueAt(w: PreparedWorld, lens: LensDef | null, cell: number, censusYear: CensusYear = 2022): number | null {
  if (!lens || cell < 0) return null;
  let v = w.raw.lenses?.[lens.id]?.[cell] ?? null;
  if (v != null && lens.id === "density" && censusYear !== 2022) {
    v *= getDensityScale(w, cell, censusYear);
  }
  return v;
}

const CENSUS_YEARS: readonly CensusYear[] = [1991, 2001, 2011, 2022];

export interface LensDockCallbacks {
  onChange: (lens: LensDef | null) => void;
  onToggleResources: (show: boolean) => void;
  onOpenPicker?: () => void;
  onFloodChange?: (levelM: number) => void;
}

export function initLensDock(
  lensFile: LensFile,
  state: AppState,
  w: PreparedWorld,
  { onChange, onToggleResources, onOpenPicker, onFloodChange }: LensDockCallbacks,
) {
  const quickEl = document.getElementById("lens-quick")!;
  const pickerEl = document.getElementById("lens-picker")!;
  const legendEl = document.getElementById("legend")!;
  const moreBtn = document.getElementById("btn-lenses")!;
  const resBtn = document.getElementById("btn-res")!;

  const quickIds = ["density", "gdp_density", "industrial", "literacy", "poverty", "flood_exposure"];
  const lensById = new Map(lensFile.lenses.map((l) => [l.id, l]));
  let playTimer = 0;

  function stopPlayback(): void {
    if (playTimer) {
      window.clearInterval(playTimer);
      playTimer = 0;
    }
  }

  function renderQuick(): void {
    resBtn.textContent = t("resources");
    moreBtn.textContent = t("allLenses");
    quickEl.innerHTML = "";
    const terrainBtn = document.createElement("button");
    const terrainActive = !state.lens;
    terrainBtn.className = "lens-btn" + (terrainActive ? " active" : "");
    terrainBtn.setAttribute("aria-pressed", String(terrainActive));
    terrainBtn.textContent = t("terrain");
    terrainBtn.title = "Physical terrain & divisions (0)";
    terrainBtn.addEventListener("click", () => selectLens(null));
    quickEl.appendChild(terrainBtn);

    quickIds.forEach((id, idx) => {
      const l = lensById.get(id);
      if (!l) return;
      const b = document.createElement("button");
      const active = state.lens?.id === l.id;
      b.className = "lens-btn" + (active ? " active" : "");
      b.setAttribute("aria-pressed", String(active));
      b.textContent = locLensLabel(l).split(" (")[0];
      b.title = `${locLensLabel(l)} (${idx + 1})`;
      b.addEventListener("click", () => selectLens(l));
      quickEl.appendChild(b);
    });
  }

  function renderPicker(): void {
    pickerEl.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
      <strong style="font-family:var(--serif);color:var(--gold-bright);">${t("allLensesTitle")}</strong>
      <span class="muted" style="font-size:11px;">${lensFile.vintage || ""}</span>
    </div>`;

    const tBtn = document.createElement("button");
    const terrainActive = !state.lens;
    tBtn.className = "lens-btn" + (terrainActive ? " active" : "");
    tBtn.setAttribute("aria-pressed", String(terrainActive));
    tBtn.textContent = t("terrainFull");
    tBtn.style.marginBottom = "8px";
    tBtn.addEventListener("click", () => { selectLens(null); togglePicker(false); });
    pickerEl.appendChild(tBtn);

    for (const grp of lensFile.groups) {
      const items = lensFile.lenses.filter((l) => l.group === grp.id);
      if (!items.length) continue;
      const h = document.createElement("div");
      h.className = "lens-group-title";
      h.textContent = locGroup(grp);
      pickerEl.appendChild(h);

      const grid = document.createElement("div");
      grid.className = "lens-grid";
      for (const l of items) {
        const b = document.createElement("button");
        const active = state.lens?.id === l.id;
        b.className = "lens-btn" + (active ? " active" : "");
        b.setAttribute("aria-pressed", String(active));
        b.textContent = locLensLabel(l);
        b.addEventListener("click", () => { selectLens(l); togglePicker(false); });
        grid.appendChild(b);
      }
      pickerEl.appendChild(grid);
    }
  }

  function renderLegend(): void {
    const l = state.lens;
    if (!l) {
      legendEl.hidden = true;
      return;
    }
    legendEl.hidden = false;
    const grad = `linear-gradient(90deg, ${l.colors.join(", ")})`;
    const first = l.stops[0];
    const mid = l.stops[Math.floor(l.stops.length / 2)];
    const last = l.stops[l.stops.length - 1];
    const yr = state.censusYear || 2022;

    const timelineHtml = l.id === "density"
      ? `<div class="census-pills" role="group" aria-label="${t("censusYear")}">
          <button id="btn-play-census" class="census-pill${playTimer ? " active" : ""}" title="${playTimer ? t("pauseTimeline") : t("playTimeline")}" aria-label="${playTimer ? t("pauseTimeline") : t("playTimeline")}">${playTimer ? "⏸" : "▶"}</button>
          ${CENSUS_YEARS.map((y) => `<button class="census-pill${yr === y ? " active" : ""}" data-yr="${y}" aria-pressed="${yr === y}">${y}</button>`).join("")}
        </div>`
      : "";

    let floodHtml = "";
    if (l.id === "flood_exposure" || l.id === "elevation") {
      const fl = state.floodLevelM || 0;
      const impact = fl > 0 ? getFloodOverlayData(w, fl) : null;
      const impactStr = impact
        ? `${impact.landPct.toFixed(1)}% ${t("floodLand")} · ~${impact.popM.toFixed(1)}M ${t("floodPop")} · ${impact.cropPct.toFixed(0)}% ${t("floodCrop")}`
        : "";
      floodHtml = `
        <div class="flood-sim">
          <label class="flood-sim-lbl">🌊 ${t("floodSimLabel")}: <strong id="flood-val" style="color:#69d6e8">+${fl}m</strong>
            <input id="flood-slider" type="range" min="0" max="10" step="1" value="${fl}" aria-label="${t("floodSimLabel")}">
          </label>
          <span id="flood-impact" class="flood-impact"${impactStr ? "" : " hidden"}>${impactStr}</span>
        </div>`;
    }

    legendEl.innerHTML = `
      <div>
        <div style="font-weight:600;color:var(--gold-bright);">${locLensLabel(l)}${l.id === "density" ? ` (${yr})` : ""}</div>
        <div class="muted">${l.unit}</div>
      </div>
      <div>
        <div class="legend-bar" style="background:${grad}"></div>
        <div class="legend-stops"><span>${first}</span><span>${mid}</span><span>${last}+</span></div>
      </div>
      ${timelineHtml}
      ${floodHtml}
    `;

    const playBtn = legendEl.querySelector("#btn-play-census");
    if (playBtn) {
      playBtn.addEventListener("click", () => {
        if (playTimer) {
          stopPlayback();
          renderLegend();
        } else {
          let idx = CENSUS_YEARS.indexOf(state.censusYear);
          if (idx < 0 || idx === CENSUS_YEARS.length - 1) idx = -1;
          const step = () => {
            idx = (idx + 1) % CENSUS_YEARS.length;
            state.censusYear = CENSUS_YEARS[idx];
            renderLegend();
            onChange(state.lens);
          };
          step();
          playTimer = window.setInterval(step, 1100);
          renderLegend();
        }
      });
    }

    legendEl.querySelectorAll<HTMLElement>(".census-pill[data-yr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopPlayback();
        state.censusYear = Number(btn.dataset.yr) as CensusYear;
        renderLegend();
        onChange(l);
      });
    });

    const slider = legendEl.querySelector<HTMLInputElement>("#flood-slider");
    if (slider) {
      slider.addEventListener("input", () => {
        const fl = Number(slider.value);
        state.floodLevelM = fl;
        const valEl = legendEl.querySelector("#flood-val");
        if (valEl) valEl.textContent = `+${fl}m`;
        const impEl = legendEl.querySelector<HTMLElement>("#flood-impact");
        if (impEl) {
          const impact = fl > 0 ? getFloodOverlayData(w, fl) : null;
          if (impact) {
            impEl.textContent = `${impact.landPct.toFixed(1)}% ${t("floodLand")} · ~${impact.popM.toFixed(1)}M ${t("floodPop")} · ${impact.cropPct.toFixed(0)}% ${t("floodCrop")}`;
            impEl.hidden = false;
          } else {
            impEl.textContent = "";
            impEl.hidden = true;
          }
        }
        onFloodChange?.(fl);
      });
    }
  }

  function selectLens(l: LensDef | null): void {
    if (l?.id !== "density") {
      stopPlayback();
      state.censusYear = 2022;
    }
    if (l?.id !== "flood_exposure" && l?.id !== "elevation" && state.floodLevelM > 0) {
      state.floodLevelM = 0;
    }
    state.lens = l;
    renderQuick();
    renderPicker();
    renderLegend();
    onChange(l);
  }

  function togglePicker(force?: boolean): void {
    const open = force !== undefined ? force : pickerEl.hidden;
    if (open) onOpenPicker?.();
    pickerEl.hidden = !open;
    moreBtn.setAttribute("aria-expanded", String(open));
  }

  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePicker();
  });

  resBtn.addEventListener("click", () => {
    state.showResources = !state.showResources;
    resBtn.setAttribute("aria-pressed", String(state.showResources));
    onToggleResources(state.showResources);
  });

  document.addEventListener("click", (e) => {
    const target = e.target as Node | null;
    if (!pickerEl.hidden && target && !pickerEl.contains(target) && target !== moreBtn) {
      togglePicker(false);
    }
  });

  renderQuick();
  renderPicker();
  renderLegend();

  return {
    selectLens,
    syncResources() { resBtn.setAttribute("aria-pressed", String(state.showResources)); },
    closePicker: () => togglePicker(false),
    refresh() { renderQuick(); renderPicker(); renderLegend(); },
  };
}
