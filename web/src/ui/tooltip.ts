// Hover tooltip for hexes, cities, and resource markers.
import { formatLensValue, lensValueAt } from "./lenses";
import { getLang, locDiv, locDivName, locLensLabel, locName, t } from "../i18n";
import type { AppState, CensusYear, City, PreparedWorld } from "../types";

const COVER_NAME: Record<number, string> = {
  3: "Forest / Mangrove",
  5: "Grassland",
  6: "Tea / Hill Cover",
  7: "Delta Cropland",
  8: "Haor / Wetland",
  9: "Urban / Developed",
};

const tipEl = () => document.getElementById("tooltip")!;

function place(sx: number, sy: number): void {
  const el = tipEl();
  const x = Math.min(window.innerWidth - el.offsetWidth - 12, sx + 14);
  const y = Math.min(window.innerHeight - el.offsetHeight - 12, sy + 14);
  el.style.left = `${Math.max(8, x)}px`;
  el.style.top = `${Math.max(48, y)}px`;
}

export function showHtmlTooltip(html: string, sx: number, sy: number): void {
  const el = tipEl();
  el.innerHTML = html;
  el.hidden = false;
  place(sx, sy);
}

export function showCityTooltip(c: City, sx: number, sy: number, censusYear: CensusYear = 2022): void {
  const gdpB = (c.yields.gold / 1e9).toFixed(2);
  const popVal = censusYear === 1991 ? (c.pop1991 || c.pop) : censusYear === 2001 ? (c.pop2001 || c.pop) : censusYear === 2011 ? (c.pop2011 || c.pop) : c.pop;
  const densVal = Math.round(popVal / Math.max(1, c.areaKm2));
  showHtmlTooltip(
    `<strong>${locName(c)}</strong> <span class="muted">(${locDiv(c)} ${t("divisionWord")})</span><br>` +
    `${t("popLabel")} (${censusYear}): ${popVal.toLocaleString()} · ${t("density")}: ${densVal.toLocaleString()}/km²<br>` +
    `Est. GDP: $${gdpB}B · ${t("literacy")}: ${c.literacy}%`,
    sx, sy,
  );
}

export function showCellTooltip(cell: number, w: PreparedWorld, state: AppState, sx: number, sy: number): void {
  const o = w.raw.owner[cell];
  if (o < 0) {
    hideTooltip();
    return;
  }
  const divName = w.raw.states[o];
  const di = w.raw.district?.[cell] ?? -1;
  const distName = di >= 0 ? (w.raw.districtNames?.[di] ?? divName) : divName;
  const ui = w.raw.upazila?.[cell] ?? -1;
  const upaName = ui >= 0 ? w.raw.upazilaNames?.[ui] ?? null : null;
  const distObj = w.cityByName?.get(distName);
  const dispDist = distObj ? locName(distObj) : distName;
  const dispUpa = upaName
    ? (getLang() === "bn" ? (w.upaBnByDist?.get(distName)?.get(upaName.toLowerCase()) || upaName) : upaName)
    : null;
  const elev = w.raw.elev[cell];
  const code = w.raw.cover[cell];
  const cov = t(`cover_${code}`) !== `cover_${code}` ? t(`cover_${code}`) : (COVER_NAME[code] || "Land");
  const sc = w.raw.pct?.crop?.[cell];
  const sf = w.raw.pct?.forest?.[cell];
  const sb = w.raw.pct?.built?.[cell];
  const satLine = sc != null
    ? `<div class="muted" style="font-size:11px;margin-top:2px">🛰️ Sentinel-2: ${sc}% ${t("cropWord")} · ${sf}% ${t("forestWord")} · ${sb}% ${t("builtWord")}</div>`
    : "";
  let extra = "";
  if (state.lens) {
    const v = lensValueAt(w, state.lens, cell, state.censusYear || 2022);
    extra = `<div style="color:var(--gold-bright);margin-top:2px">${locLensLabel(state.lens)}: ${formatLensValue(state.lens, v)}</div>`;
  }
  const head = dispUpa ? `${dispUpa} ${t("upazilaWord")} · ${dispDist}` : dispDist;
  showHtmlTooltip(
    `<strong>${head}</strong> <span class="muted">(${locDivName(divName)} ${t("divisionWord")})</span><br>` +
    `${cov} · ${t("elevLabel")} ${elev} m${satLine}${extra}`,
    sx, sy,
  );
}

export function hideTooltip(): void {
  const el = document.getElementById("tooltip");
  if (el) el.hidden = true;
}
