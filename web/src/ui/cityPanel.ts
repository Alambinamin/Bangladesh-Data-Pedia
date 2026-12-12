// Multi-tab Civ District Screen & Division inspector:
// Medals, Citizens pictographs, 1991-2022 sparkline, Age Cohorts, Sentinel-2 Hex Land-Cover + Living stats,
// 5 Yields + 10 Economic Sectors + Unemployment, Local Assets + clickable 544 Upazilas + Focus Card, and Peer-Matched Compare.
import { locCityType, locDiv, locName, locSector, locSpec, locYieldLabel, t } from "../i18n";
import { svgIcon } from "../icons";
import { citizensHtml, mountCitizens } from "./citizens";
import type {
  CensusYear,
  City,
  InfraItem,
  MilitaryItem,
  NationData,
  PreparedWorld,
  ResourcesFile,
  StateDiv,
  UpazilaMap,
  UpazilaRecord,
  WonderItem,
} from "../types";

export type CityTab = "overview" | "land" | "economy" | "assets" | "compare";

let lastActiveTab: CityTab = "overview";
export function getActiveCityTab(): CityTab { return lastActiveTab; }

function fmtUsd(v: number): string {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${Math.round(v / 1e6)}M`;
  return `$${Math.round(v).toLocaleString()}`;
}

function fmtCompactNum(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(v);
}

function rankIn(cities: City[], c: City, fn: (x: City) => number): number {
  const sorted = [...cities].sort((a, b) => fn(b) - fn(a));
  return sorted.findIndex((x) => x.id === c.id) + 1;
}

function medalBadge(rank: number, label: string): string {
  const tier = rank <= 5 ? "gold" : rank <= 16 ? "silver" : "bronze";
  return `<span class="cv-medal ${tier}" title="${label}: #${rank}">#${rank} ${label}</span>`;
}

function sparklineSvg(series: { yr: string; v: number }[]): string {
  const vals = series.map((x) => x.v);
  const minV = Math.min(...vals) * 0.92;
  const maxV = Math.max(...vals) * 1.05;
  const span = Math.max(1, maxV - minV);
  const w = 240, h = 44;
  const pts = series.map((d, i) => {
    const x = Math.round((i / (series.length - 1)) * (w - 20) + 10);
    const y = Math.round(h - 10 - ((d.v - minV) / span) * (h - 20));
    return { x, y, ...d };
  });
  const poly = pts.map((p) => `${p.x},${p.y}`).join(" ");
  return `
    <svg viewBox="0 0 ${w} ${h}" class="cv-spark" aria-label="Census population history">
      <polyline fill="none" stroke="#ecd08e" stroke-width="2" points="${poly}" />
      ${pts.map((p) => `
        <circle cx="${p.x}" cy="${p.y}" r="3.2" fill="#f42a41" stroke="#ecd08e" stroke-width="1"/>
        <text x="${p.x}" y="${h - 1}" text-anchor="middle" font-size="8" fill="#b9ab88">${p.yr}</text>
      `).join("")}
    </svg>`;
}

function agePyramidHtml(cohorts?: number[]): string {
  if (!cohorts || cohorts.length < 5) return "";
  const labels = [t("cohYouth"), t("cohYoung"), t("cohPrime"), t("cohMature"), t("cohSenior")];
  const colors = ["#9d4edd", "#4ea8de", "#52b788", "#e9c46a", "#e76f51"];
  return `
    <div class="section-h">${t("ageCohorts")}</div>
    <div class="cv-cohorts">
      ${cohorts.map((pct, idx) => `
        <div class="y-row" style="grid-template-columns:96px 1fr 44px;">
          <span style="font-size:11px;">${labels[idx]}</span>
          <div class="y-track"><div class="y-fill" style="width:${Math.min(100, pct * 2.2)}%;background:${colors[idx]}"></div></div>
          <span class="y-num" style="font-size:11px;color:${colors[idx]}">${pct}%</span>
        </div>`).join("")}
    </div>`;
}

export interface CityPanelOptions {
  initialTab?: CityTab | null;
  onClose?: () => void;
  onSelectDivision?: (stateIdx: number) => void;
  onSelectUpazila?: (name: string, rec?: UpazilaRecord | null) => void;
  onClearUpazila?: () => void;
  selectedUpazilaName?: string | null;
  selectedUpazilaId?: number | null;
  onFlyTo?: (wx: number, wy: number, label?: string, layer?: "resources" | "infra" | "military" | "wonders") => void;
  onTabChange?: (tab: CityTab) => void;
  upazilas?: UpazilaMap;
  allCities?: City[];
  resources?: ResourcesFile | null;
  infra?: InfraItem[];
  wonders?: WonderItem[];
  military?: MilitaryItem[];
  w?: PreparedWorld | null;
  censusYear?: CensusYear;
}

export function openCityPanel(c: City, nation: NationData, opts: CityPanelOptions = {}): void {
  const {
    onClose,
    onSelectDivision,
    onSelectUpazila,
    onClearUpazila,
    selectedUpazilaName = null,
    selectedUpazilaId = null,
    onFlyTo,
    onTabChange,
    upazilas = {},
    allCities = [],
    resources = null,
    infra = [],
    wonders = [],
    military = [],
    w = null,
    censusYear = 2022,
  } = opts;

  const el = document.getElementById("city-panel")!;
  let tab: CityTab = opts.initialTab || (selectedUpazilaName ? "assets" : "overview");
  lastActiveTab = tab;
  const peerIds = c.peers || [];
  let cmpB: City | null = (peerIds.length ? allCities.find((x) => x.id === peerIds[0]) : undefined)
    || allCities.find((x) => x.id !== c.id && x.rank === (c.rank === 1 ? 2 : 1))
    || null;

  const popDisp = censusYear === 1991 ? (c.pop1991 || c.pop) : censusYear === 2001 ? (c.pop2001 || c.pop) : censusYear === 2011 ? (c.pop2011 || c.pop) : c.pop;
  const densDisp = Math.round(popDisp / Math.max(1, c.areaKm2));

  const rPop = rankIn(allCities, c, (x) => x.pop);
  const rGdp = rankIn(allCities, c, (x) => x.yields.gold);
  const rLit = rankIn(allCities, c, (x) => x.literacy);
  const rDens = rankIn(allCities, c, (x) => x.density);

  const natTot: Record<string, number> = { food: 0, production: 0, gold: 0, science: 0, culture: 0 };
  let natPop = 0;
  for (const x of allCities) {
    natPop += x.pop;
    for (const k of Object.keys(natTot)) natTot[k] += x.yields[k] || 0;
  }

  function nearbyAssets() {
    const near: { kind: string; layer: "resources" | "infra" | "military" | "wonders"; icon: string; name: string; sub: string; x: number; y: number; d: number }[] = [];
    const distKm = (x: number, y: number) => Math.hypot(x - c.x, y - c.y);
    for (const it of resources?.items || []) {
      const d = distKm(it.x, it.y);
      if (d <= 36) near.push({ kind: it.type.replace("_", " "), layer: "resources", icon: it.type.includes("nuclear") ? "nuclear" : it.type.includes("solar") ? "solar" : it.type.includes("hydro") ? "hydro" : it.type.includes("coal") ? "coal" : "gas", name: it.name, sub: it.capacityMw ? `${it.capacityMw} MW` : `${Math.round(d)} km`, x: it.x, y: it.y, d });
    }
    for (const it of infra || []) {
      const d = distKm(it.x, it.y);
      if (d <= 42) near.push({ kind: it.kind.toUpperCase(), layer: "infra", icon: it.kind === "seaport" ? "port" : it.kind, name: it.name, sub: `${Math.round(d)} km`, x: it.x, y: it.y, d });
    }
    for (const it of wonders || []) {
      const d = distKm(it.x, it.y);
      if (d <= 48) near.push({ kind: "Wonder", layer: "wonders", icon: "wonder", name: it.name, sub: `${Math.round(d)} km`, x: it.x, y: it.y, d });
    }
    for (const it of military || []) {
      const d = distKm(it.x, it.y);
      if (d <= 36) near.push({ kind: it.role, layer: "military", icon: "fort", name: it.name, sub: `${Math.round(d)} km`, x: it.x, y: it.y, d });
    }
    near.sort((a, b) => a.d - b.d);
    return near;
  }

  function renderBody(): string {
    if (tab === "overview") {
      return `
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-k">${t("popLabel")} (${censusYear})</div><div class="stat-v">${popDisp.toLocaleString()}</div></div>
          <div class="stat-box"><div class="stat-k">${t("density")}</div><div class="stat-v">${densDisp.toLocaleString()} / km²</div></div>
          <div class="stat-box"><div class="stat-k">${t("literacy")}</div><div class="stat-v">${c.literacy}%</div></div>
          <div class="stat-box"><div class="stat-k">${t("popGrowth")}</div><div class="stat-v" style="color:${c.growth11_22 >= 0 ? "#7ef095" : "#f28b6b"}">${c.growth11_22 >= 0 ? "+" : ""}${c.growth11_22 ?? "—"}%</div></div>
        </div>
        <div class="cv-spark-box">
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px;">
            <span class="muted">${t("censusTraj")}</span>
            <strong>${fmtCompactNum(c.pop1991 || 0)} → ${fmtCompactNum(c.pop)}</strong>
          </div>
          ${sparklineSvg([
            { yr: "'91", v: c.pop1991 || c.pop * 0.62 },
            { yr: "'01", v: c.pop2001 || c.pop * 0.74 },
            { yr: "'11", v: c.pop2011 || c.pop * 0.87 },
            { yr: "'22", v: c.pop },
          ])}
        </div>
        ${citizensHtml(c)}
        ${agePyramidHtml(c.ageCohorts)}
        <div class="section-h">${t("specs")}</div>
        <div class="tag-row">${(c.districts || []).map((d) => `<span class="tag-pill">${locSpec(d)}</span>`).join("")}</div>
        <div class="muted" style="font-size:12px;line-height:1.5;">
          ${t("estLabel")}: <strong>${c.est}</strong> · ${t("area")}: <strong>${c.areaKm2.toLocaleString()} km²</strong> · ${t("upazilas")}: <strong>${c.upazilas}</strong> · ${t("seatsLabel")}: <strong>${c.seats}</strong>
        </div>`;
    }

    if (tab === "land") {
      const ds = w?.districtStats?.get(c.name);
      if (!ds) return `<div class="muted">${t("landUnavail")}</div>`;
      const covers: [string, number, string][] = (
        [
          [t("lcCrop"), ds.croplandPct, "#80b918"],
          [t("lcForest"), ds.forestPct, "#2d6a4f"],
          [t("lcWet"), ds.wetlandPct, "#4ea8de"],
          [t("lcTea"), ds.teaPct, "#52b788"],
          [t("lcUrban"), ds.urbanPct, "#d9a24b"],
        ] as [string, number, string][]
      ).filter((x) => x[1] > 0);
      return `
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-k">${t("hexFootprint")}</div><div class="stat-v">${ds.hexCount} ${t("hexesWord")}</div></div>
          <div class="stat-box"><div class="stat-k">${t("meanPeakElev")}</div><div class="stat-v">${ds.meanElev} m / ${ds.maxElev} m</div></div>
          <div class="stat-box"><div class="stat-k">${t("floodExposure")}</div><div class="stat-v" style="color:${ds.meanFlood >= 60 ? "#e76f51" : "#52b788"}">${ds.meanFlood} / 100</div></div>
          <div class="stat-box"><div class="stat-k">${t("urbanBbs")}</div><div class="stat-v">${c.urbanPct ?? "—"}%</div></div>
          <div class="stat-box"><div class="stat-k">${t("puccaHousing")}</div><div class="stat-v">${c.puccaHousingPct ?? "—"}%</div></div>
          <div class="stat-box"><div class="stat-k">${t("hospBeds")}</div><div class="stat-v">${c.healthBeds10k ?? "—"}</div></div>
        </div>
        <div class="section-h">${ds.satelliteBacked ? `🛰️ ${t("hexLandCover")}` : t("hexLandCoverModel")}</div>
        <div class="yield-bars">
          ${covers.map(([lbl, pct, col]) => `
            <div class="y-row" style="grid-template-columns:115px 1fr 44px;">
              <span>${lbl}</span>
              <div class="y-track"><div class="y-fill" style="width:${pct}%;background:${col}"></div></div>
              <span class="y-num" style="color:${col}">${pct}%</span>
            </div>`).join("")}
        </div>
        <div class="section-h">${t("povLivingCtx")}</div>
        <div class="muted" style="font-size:12px;line-height:1.5;">
          HIES '22: <strong>${c.poverty}%</strong> ${t("povUpper")} · <strong>${c.extremePoverty}%</strong> ${t("povExt")} · MPI: <strong>${c.mpi ?? "—"}</strong><br>
          ${t("netAccess")}: <strong>${c.internetPct ?? "—"}%</strong> · ${t("faithMinority")}: <strong>${c.religion?.minorityPct ?? "—"}%</strong>
        </div>`;
    }

    if (tab === "economy") {
      const maxW = Math.max(1, c.yields.food, c.yields.production, c.yields.science, c.yields.culture);
      const popShare = c.pop / Math.max(1, natPop);
      const yVec: Record<string, string> = { food: "y-food", production: "y-prod", gold: "y-gold", science: "y-sci", culture: "y-cul" };
      const secs = Object.entries(c.sectors || {}).sort((a, b) => b[1] - a[1]);
      const secMax = secs[0]?.[1] || 1;
      return `
        <div class="section-h">${t("yields")} · ${t("locQuotients")}</div>
        <div class="yield-bars">
          ${nation.yields.map((y) => {
            const val = c.yields[y.key] || 0;
            const lq = ((val / Math.max(1, natTot[y.key])) / Math.max(1e-6, popShare));
            const pct = y.key === "gold"
              ? Math.min(100, Math.max(8, Math.log10(Math.max(1e6, val) / 1e8) * 28))
              : Math.min(100, Math.round((val / maxW) * 100));
            const disp = y.key === "gold" ? fmtUsd(val) : fmtCompactNum(val);
            const lqCls = lq >= 1.25 ? "hi" : lq <= 0.8 ? "lo" : "mid";
            return `
              <div class="y-row" style="grid-template-columns:105px 1fr 68px 42px;">
                <span>${svgIcon(yVec[y.key] || "y-gold", { size: 13, color: y.color })} ${locYieldLabel(y)}</span>
                <div class="y-track"><div class="y-fill" style="width:${pct}%;background:${y.color}"></div></div>
                <span class="y-num" style="color:${y.color}">${disp}</span>
                <span class="cv-lq ${lqCls}" title="${t("lqTitle")}">×${lq.toFixed(1)}</span>
              </div>`;
          }).join("")}
        </div>
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-k">${t("estDistGdp")}</div><div class="stat-v">${fmtUsd(c.yields.gold)}</div></div>
          <div class="stat-box"><div class="stat-k">${t("remitLabel")}</div><div class="stat-v">${fmtUsd((c.remitUsdM || 0) * 1e6)} <span class="muted" style="font-size:10px;">($${Math.round(c.remitPerCapita || 0)}/pc)</span></div></div>
        </div>
        <div class="section-h">${t("unempLabor")}</div>
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-k">${t("unempRate")}</div><div class="stat-v" style="color:${(c.unemploymentRate || 0) >= 4.5 ? "#e76f51" : "#e9c46a"}">${c.unemploymentRate ?? "—"}%</div></div>
          <div class="stat-box"><div class="stat-k">${t("estUnemp")}</div><div class="stat-v">${(c.unemployed || 0).toLocaleString()}</div></div>
          <div class="stat-box"><div class="stat-k">${t("laborForce")}</div><div class="stat-v">${fmtCompactNum(c.laborForce || 0)}</div></div>
          <div class="stat-box"><div class="stat-k">${t("informal")}</div><div class="stat-v">${c.informalShare ?? "—"}%</div></div>
        </div>
        ${secs.length ? `
        <div class="section-h">${t("sectors10")}</div>
        <div class="yield-bars">
          ${secs.map(([sname, sval]) => `
            <div class="y-row" style="grid-template-columns:138px 1fr 54px;">
              <span style="font-size:11px;">${locSector(sname)}</span>
              <div class="y-track"><div class="y-fill" style="width:${Math.round((sval / secMax) * 100)}%;background:#c9a45c"></div></div>
              <span class="y-num" style="font-size:11px;color:#efe4c6">${fmtCompactNum(sval)}</span>
            </div>`).join("")}
        </div>` : ""}`;
    }

    if (tab === "assets") {
      const assets = nearbyAssets();
      const upaList = upazilas[c.name] || [];
      let upaCardHtml = "";
      if (selectedUpazilaName) {
        const uRec = upaList.find((u) => u.name.toLowerCase() === selectedUpazilaName.toLowerCase());
        const uaGeo = selectedUpazilaId != null ? w?.upazilaCenters?.get(selectedUpazilaId) ?? null : null;
        let geo: { meanElev: number; meanFlood: number; cropPct: number; forestPct: number; builtPct: number; wetPct: number } | null = uaGeo;
        if (!geo && uRec && Number.isFinite(uRec.x) && Number.isFinite(uRec.y) && w) {
          const ci = w.grid.cellAt(uRec.x!, uRec.y!);
          if (ci >= 0) {
            geo = {
              meanElev: w.raw.elev?.[ci] ?? 0,
              meanFlood: Math.round(w.raw.lenses?.flood_exposure?.[ci] ?? 0),
              cropPct: w.raw.pct?.crop?.[ci] ?? 0,
              forestPct: w.raw.pct?.forest?.[ci] ?? 0,
              builtPct: w.raw.pct?.built?.[ci] ?? 0,
              wetPct: w.raw.pct?.wet?.[ci] ?? 0,
            };
          }
        }
        if (uRec) {
          const sharePct = ((uRec.pop * 100) / Math.max(1, c.pop)).toFixed(1);
          const totSat = geo ? Math.max(1, geo.cropPct + geo.forestPct + geo.builtPct + geo.wetPct) : 1;
          const barSeg = (v: number, col: string, lbl: string) =>
            v > 0 ? `<div style="width:${(v * 100 / totSat).toFixed(1)}%;background:${col}" title="${lbl}: ${v}%"></div>` : "";
          upaCardHtml = `
            <div class="upa-focus-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                <div>
                  <div class="stat-k" style="color:#69d6e8">${t("upaDetailTitle")}</div>
                  <div style="font-weight:700;font-size:14px;color:var(--gold-bright)">${locName(uRec)} <span class="muted" style="font-size:11px;font-weight:400;">(${sharePct}% ${t("upaOfDist")})</span></div>
                </div>
                <button class="icon-btn" id="upa-focus-clear" title="${t("upaClear")}" aria-label="${t("upaClear")}">✕</button>
              </div>
              <div class="stat-grid" style="margin-bottom:6px;">
                <div class="stat-box"><div class="stat-k">${t("popLabel")}</div><div class="stat-v">${uRec.pop.toLocaleString()}</div></div>
                <div class="stat-box"><div class="stat-k">${t("workingAge")}</div><div class="stat-v">${uRec.workingAgePct}% <span class="muted" style="font-size:10px;">(${t("youth").split(" ")[0]} ${uRec.youthPct}%)</span></div></div>
                ${geo ? `<div class="stat-box"><div class="stat-k">${t("elevLabel")}</div><div class="stat-v">${geo.meanElev} m</div></div>
                <div class="stat-box"><div class="stat-k">${t("floodExposure")}</div><div class="stat-v" style="color:${geo.meanFlood >= 60 ? "#e76f51" : "#52b788"}">${geo.meanFlood} / 100</div></div>` : ""}
              </div>
              ${geo ? `
              <div class="upa-sat-bar">${barSeg(geo.cropPct, "#80b918", t("cropWord"))}${barSeg(geo.forestPct, "#2d6a4f", t("forestWord"))}${barSeg(geo.builtPct, "#d9a24b", t("builtWord"))}${barSeg(geo.wetPct, "#4ea8de", t("lcWet"))}</div>
              <div class="muted" style="font-size:10.5px;margin-top:3px;">🛰️ Sentinel-2: ${geo.cropPct}% ${t("cropWord")} · ${geo.forestPct}% ${t("forestWord")} · ${geo.builtPct}% ${t("builtWord")}</div>` : ""}
            </div>`;
        }
      }
      return `
        ${upaCardHtml}
        <div class="section-h">${t("localAssets")} (${assets.length})</div>
        <div class="upa-list" style="max-height:155px;margin-bottom:10px;">
          ${assets.length ? assets.map((a) => `
            <button class="list-link" data-fly-x="${a.x}" data-fly-y="${a.y}" data-fly-label="${a.name}" data-fly-layer="${a.layer}">
              <span>${svgIcon(a.icon, { size: 13, color: "#ecd08e" })} <strong>${a.name}</strong></span>
              <span class="muted">${a.sub}</span>
            </button>`).join("") : `<div class="muted" style="font-size:12px;">${t("noNearbyAssets")}</div>`}
        </div>
        <div class="section-h">${t("upazilasThanas")} (${upaList.length})</div>
        <div class="upa-list" style="max-height:190px;">
          ${upaList.map((u, idx) => {
            const active = selectedUpazilaName && u.name.toLowerCase() === selectedUpazilaName.toLowerCase();
            return `
              <button class="upa-row upa-btn${active ? " active" : ""}" data-upa-idx="${idx}">
                <span><strong>${locName(u)}</strong></span>
                <span class="muted">${u.pop.toLocaleString()} · ${u.workingAgePct}%</span>
              </button>`;
          }).join("")}
        </div>`;
    }

    const peers = (c.peers || []).map((pid) => allCities.find((x) => x.id === pid)).filter((x): x is City => Boolean(x));
    const sorted = [...allCities].filter((x) => x.id !== c.id).sort((x, y) => x.name.localeCompare(y.name));
    const options = sorted.map((x) => `<option value="${x.id}" ${cmpB && x.id === cmpB.id ? "selected" : ""}>${locName(x)} (${locDiv(x)})</option>`).join("");
    const metrics: [string, string, string, number, number][] = cmpB ? [
      [t("popLabel") + " (2022)", c.pop.toLocaleString(), cmpB.pop.toLocaleString(), c.pop, cmpB.pop],
      [t("popGrowth"), `${c.growth11_22 >= 0 ? "+" : ""}${c.growth11_22}%`, `${cmpB.growth11_22 >= 0 ? "+" : ""}${cmpB.growth11_22}%`, c.growth11_22, cmpB.growth11_22],
      [t("density"), `${c.density.toLocaleString()}/km²`, `${cmpB.density.toLocaleString()}/km²`, c.density, cmpB.density],
      [t("literacy"), `${c.literacy}%`, `${cmpB.literacy}%`, c.literacy, cmpB.literacy],
      [t("unemployment"), `${c.unemploymentRate ?? "—"}%`, `${cmpB.unemploymentRate ?? "—"}%`, cmpB.unemploymentRate ?? 0, c.unemploymentRate ?? 0],
      [t("remitPerCapShort"), `$${Math.round(c.remitPerCapita || 0)}`, `$${Math.round(cmpB.remitPerCapita || 0)}`, c.remitPerCapita || 0, cmpB.remitPerCapita || 0],
      [t("povMpiShort"), `${c.poverty}% (${c.mpi ?? "—"})`, `${cmpB.poverty}% (${cmpB.mpi ?? "—"})`, cmpB.poverty, c.poverty],
    ] : [];
    const yieldsHtml = cmpB ? nation.yields.map((y) => {
      const va = c.yields[y.key] || 0;
      const vb = cmpB!.yields[y.key] || 0;
      const mx = Math.max(1, va, vb);
      return `
        <div class="cmp-yield">
          <div class="cmp-y-head">
            <span style="color:${va >= vb ? "var(--gold-bright)" : "var(--ink-dim)"}">${y.key === "gold" ? fmtUsd(va) : fmtCompactNum(va)}</span>
            <span>${y.emoji} ${locYieldLabel(y)}</span>
            <span style="color:${vb >= va ? "var(--gold-bright)" : "var(--ink-dim)"}">${y.key === "gold" ? fmtUsd(vb) : fmtCompactNum(vb)}</span>
          </div>
          <div class="cmp-bars">
            <div class="cmp-bar-l"><div style="width:${Math.round((va / mx) * 100)}%;background:${y.color}"></div></div>
            <div class="cmp-bar-r"><div style="width:${Math.round((vb / mx) * 100)}%;background:${y.color}"></div></div>
          </div>
        </div>`;
    }).join("") : "";

    return `
      ${peers.length ? `
      <div class="stat-k" style="margin-bottom:4px;">${t("closestPeers")}</div>
      <div class="tag-row" style="margin-bottom:8px;">
        ${peers.map((p) => `<button class="tag-pill" style="cursor:pointer;${cmpB?.id === p.id ? "background:rgba(201,164,92,.35);" : ""}" data-peer="${p.id}">${locName(p)}</button>`).join("")}
      </div>` : ""}
      <div style="margin-bottom:8px;">
        <select id="cmp-select" class="cmp-select" aria-label="${t("comparePick")}">
          <option value="">${t("comparePick")}</option>
          ${options}
        </select>
      </div>
      ${cmpB ? `
        <div class="cmp-table">
          ${metrics.map(([lbl, sa, sb, na, nb]) => `
            <div class="cmp-row">
              <span class="${na > nb ? "cmp-win" : ""}">${sa}</span>
              <span class="muted cmp-lbl">${lbl}</span>
              <span class="${nb > na ? "cmp-win" : ""}">${sb}</span>
            </div>`).join("")}
        </div>
        <div class="section-h">${t("yields")}</div>
        <div class="cmp-yields">${yieldsHtml}</div>
      ` : ""}`;
  }

  function render(): void {
    const tabs: [CityTab, string][] = [
      ["overview", t("tabOverview")],
      ["land", t("tabLand")],
      ["economy", t("tabEconomy")],
      ["assets", t("tabAssets")],
      ["compare", t("tabCompare")],
    ];

    el.innerHTML = `
      <div class="panel-head">
        <div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <h2 class="panel-title">${c.nationalCapital ? "★ " : ""}${locName(c)}</h2>
            ${c.cityType ? `<span class="cv-badge">${locCityType(c.cityType)}</span>` : ""}
          </div>
          <div class="panel-sub">${t("rankPrefix")}${c.rank} ${t("districtsOf")} · <a href="#" id="cp-div-link" style="color:var(--gold);">${locDiv(c)} ${t("divisionWord")}</a></div>
          <div class="cv-medals">
            ${medalBadge(rPop, t("medalPop"))}
            ${medalBadge(rGdp, t("medalGdp"))}
            ${medalBadge(rDens, t("medalDens"))}
            ${medalBadge(rLit, t("medalLit"))}
          </div>
        </div>
        <button class="icon-btn" id="cp-close" aria-label="Close panel">✕</button>
      </div>

      <div class="cv-tabs" role="tablist">
        ${tabs.map(([id, lbl]) => `<button class="cv-tab${tab === id ? " active" : ""}" data-tab="${id}" role="tab" aria-selected="${tab === id}">${lbl}</button>`).join("")}
      </div>

      <div class="cv-body">${renderBody()}</div>
    `;

    el.hidden = false;
    mountCitizens(el);
    el.querySelector("#cp-close")?.addEventListener("click", () => onClose?.());
    el.querySelector("#cp-div-link")?.addEventListener("click", (e) => {
      e.preventDefault();
      onSelectDivision?.(c.stateIdx);
    });
    el.querySelectorAll<HTMLElement>("[data-tab]").forEach((tb) => {
      tb.addEventListener("click", () => {
        tab = (tb.dataset.tab as CityTab) || "overview";
        lastActiveTab = tab;
        onTabChange?.(tab);
        render();
      });
    });
    el.querySelectorAll<HTMLElement>("[data-fly-x]").forEach((row) => {
      row.addEventListener("click", () => {
        const layer = row.dataset.flyLayer as "resources" | "infra" | "military" | "wonders" | undefined;
        onFlyTo?.(Number(row.dataset.flyX), Number(row.dataset.flyY), row.dataset.flyLabel, layer);
      });
    });
    const upaListCur = upazilas[c.name] || [];
    el.querySelectorAll<HTMLElement>("[data-upa-idx]").forEach((row) => {
      row.addEventListener("click", () => {
        const u = upaListCur[Number(row.dataset.upaIdx)];
        if (u) onSelectUpazila?.(u.name, u);
      });
    });
    const upaClearBtn = el.querySelector("#upa-focus-clear");
    if (upaClearBtn) upaClearBtn.addEventListener("click", () => onClearUpazila?.());
    const actUpa = el.querySelector(".upa-btn.active");
    if (actUpa) actUpa.scrollIntoView({ block: "nearest" });
    el.querySelectorAll<HTMLElement>("[data-peer]").forEach((b) => {
      b.addEventListener("click", () => {
        const target = allCities.find((x) => x.id === b.dataset.peer);
        if (target) { cmpB = target; render(); }
      });
    });
    const sel = el.querySelector<HTMLSelectElement>("#cmp-select");
    if (sel) {
      sel.addEventListener("change", (e) => {
        const target = allCities.find((x) => x.id === (e.target as HTMLSelectElement).value);
        if (target) { cmpB = target; render(); }
      });
    }
  }

  render();
}

export function openStatePanel(
  divObj: StateDiv,
  cities: City[],
  nation: NationData,
  { onClose, onSelectCity, censusYear = 2022 }: { onClose: () => void; onSelectCity: (c: City) => void; censusYear?: CensusYear },
): void {
  const el = document.getElementById("city-panel")!;
  const dCities = cities.filter((c) => c.division === divObj.name).sort((a, b) => b.pop - a.pop);
  const popDisp = censusYear === 1991 ? (divObj.pop1991 || divObj.pop) : censusYear === 2001 ? (divObj.pop2001 || divObj.pop) : censusYear === 2011 ? (divObj.pop2011 || divObj.pop) : divObj.pop;

  const natTotals: Record<string, number> = {};
  for (const y of nation.yields) {
    natTotals[y.key] = cities.reduce((acc, c) => acc + (c.yields[y.key] || 0), 0);
  }

  const yieldRows = nation.yields.map((y) => {
    const val = divObj.yields[y.key] || 0;
    const natSum = Math.max(1, natTotals[y.key] || 1);
    const sharePct = Math.min(100, (val * 100) / natSum);
    const disp = y.key === "gold" ? fmtUsd(val) : fmtCompactNum(val);
    return `
      <div class="y-row" style="grid-template-columns:96px 1fr 76px 38px;">
        <span>${y.emoji} ${locYieldLabel(y)}</span>
        <div class="y-track" title="${sharePct.toFixed(1)}% ${t("ofNational")}"><div class="y-fill" style="width:${Math.max(4, sharePct).toFixed(1)}%;background:${y.color};opacity:0.88"></div></div>
        <span class="y-num" style="color:${y.color}">${disp}</span>
        <span class="muted" style="font-size:11px;text-align:right;font-variant-numeric:tabular-nums;">${Math.round(sharePct)}%</span>
      </div>`;
  }).join("");

  const capObj = dCities.find((x) => x.name === divObj.capital);
  el.innerHTML = `
    <div class="panel-head">
      <div>
        <h2 class="panel-title">${locName(divObj)} ${t("divisionWord")}</h2>
        <div class="panel-sub">${divObj.districtsCount} ${t("districtsLabel")} · ${t("capLabel")}: ${capObj ? locName(capObj) : divObj.capital}</div>
      </div>
      <button class="icon-btn" id="cp-close" aria-label="Close panel">✕</button>
    </div>

    <div class="stat-grid">
      <div class="stat-box"><div class="stat-k">${t("popLabel")} (${censusYear})</div><div class="stat-v">${popDisp.toLocaleString()}</div></div>
      <div class="stat-box"><div class="stat-k">${t("area")}</div><div class="stat-v">${divObj.areaKm2.toLocaleString()} km²</div></div>
      <div class="stat-box"><div class="stat-k">${t("literacy")}</div><div class="stat-v">${divObj.literacy}%</div></div>
      <div class="stat-box"><div class="stat-k">${t("povMpiShort")}</div><div class="stat-v">${divObj.poverty}% <span class="muted" style="font-size:11px;">(MPI ${divObj.mpi ?? "—"})</span></div></div>
      <div class="stat-box"><div class="stat-k">${t("unemployment")} (LFS)</div><div class="stat-v">${divObj.unemploymentRate ?? "—"}% <span class="muted" style="font-size:11px;">(${fmtCompactNum(divObj.unemployed || 0)})</span></div></div>
      <div class="stat-box"><div class="stat-k">${t("informalJobs")}</div><div class="stat-v">${divObj.informalMillions ?? "—"}M</div></div>
    </div>

    <div class="section-h">${t("yields")}</div>
    <div class="yield-bars">${yieldRows}</div>

    <div class="section-h">${t("districtsLabel")} (${dCities.length})</div>
    <div>
      ${dCities.map((c) => `
        <button class="list-link" data-city="${c.id}">
          <span><strong>${locName(c)}</strong></span>
          <span class="muted">${(c.pop / 1e6).toFixed(2)}M · ${fmtUsd(c.yields.gold)}</span>
        </button>`).join("")}
    </div>
  `;

  el.hidden = false;
  el.querySelector("#cp-close")?.addEventListener("click", onClose);
  el.querySelectorAll<HTMLElement>("[data-city]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = dCities.find((x) => x.id === btn.dataset.city);
      if (target) onSelectCity(target);
    });
  });
}

export function closeCityPanel(): void {
  const el = document.getElementById("city-panel");
  if (el) el.hidden = true;
}
