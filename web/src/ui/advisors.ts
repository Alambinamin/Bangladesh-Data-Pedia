// Civ-style Council of Advisors docked panel with 11 Ministers/Advisors and bidirectional map linking.
import { locDiv, locName, t } from "../i18n";
import { svgIcon } from "../icons";
import { mountExplorer } from "./explorer";
import type {
  City,
  CycloneTrack,
  InfraItem,
  MilitaryItem,
  NationData,
  PreparedWorld,
  ResourcesFile,
  StateDiv,
  TradeRoute,
  WonderItem,
} from "../types";

const MINISTERS = [
  { id: "power", icon: "gas", lens: "industrial", color: "#ff9f1c" },
  { id: "economy", icon: "y-gold", lens: "gdp_density", color: "#f2c94c" },
  { id: "labor", icon: "y-prod", lens: "unemployment", color: "#f4a261" },
  { id: "people", icon: "y-cul", lens: "pop_growth", color: "#e85d3f" },
  { id: "science", icon: "y-sci", lens: "literacy", color: "#4fa3e0" },
  { id: "land", icon: "y-food", lens: "agriculture", color: "#7fbf3f" },
  { id: "military", icon: "fort", lens: null, color: "#d96b6b" },
  { id: "commerce", icon: "landport", lens: "remittance", color: "#5ec4f2" },
  { id: "culture", icon: "wonder", lens: "faith_diversity", color: "#b07ce0" },
  { id: "hazards", icon: "shield", lens: "flood_exposure", color: "#4cc9f0" },
  { id: "explorer", icon: "compass", lens: null, color: "#c9a45c" },
] as const;

type MinisterId = (typeof MINISTERS)[number]["id"];

function fmtUsd(v: number): string {
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  return `$${Math.round(v / 1e6)}M`;
}

function barRow(label: string, sub: string, valLabel: string, pct: number, color: string, attrs = ""): string {
  return `
    <button class="adv-row" ${attrs}>
      <div class="adv-row-top">
        <span><strong>${label}</strong> <span class="muted">${sub}</span></span>
        <span style="color:${color};font-weight:700;">${valLabel}</span>
      </div>
      <div class="adv-track"><div style="width:${Math.max(3, Math.min(100, pct))}%;background:${color}"></div></div>
    </button>`;
}

export interface AdvisorsOptions {
  cities: City[];
  states: StateDiv[];
  nation: NationData;
  resources?: ResourcesFile | null;
  infra?: InfraItem[] | null;
  military?: MilitaryItem[] | null;
  wonders?: WonderItem[] | null;
  trade?: TradeRoute[] | null;
  cyclones?: CycloneTrack[] | null;
  w: PreparedWorld;
  onSelectCity?: (c: City) => void;
  onSelectDivision?: (sIdx: number) => void;
  onFlyTo?: (wx: number, wy: number, label?: string, layer?: "resources" | "infra" | "military" | "wonders") => void;
  onSelectLens?: (id: string) => void;
  onShowCyclones?: () => void;
  onOpen?: () => void;
  onToast?: (msg: string) => void;
}

export function initAdvisors(opts: AdvisorsOptions) {
  const {
    cities, states, nation, w,
    onSelectCity, onSelectDivision, onFlyTo, onSelectLens, onShowCyclones, onOpen, onToast,
  } = opts;
  const panel = document.getElementById("advisor-panel")!;
  const btn = document.getElementById("btn-advisors")!;
  let activeId: MinisterId = "power";

  function renderPower(): string {
    const resources = opts.resources;
    const items = resources?.items || [];
    const byType = new Map<string, { count: number; mw: number }>();
    let totalMw = 0;
    for (const it of items) {
      const cur = byType.get(it.type) || { count: 0, mw: 0 };
      cur.count += 1;
      if (it.capacityMw) { cur.mw += it.capacityMw; totalMw += it.capacityMw; }
      byType.set(it.type, cur);
    }
    const typeMeta = new Map((resources?.types || []).map((x) => [x.id, x]));
    const rows = [...byType.entries()].sort((a, b) => b[1].mw - a[1].mw || b[1].count - a[1].count);
    const plants = items.filter((x) => x.capacityMw).sort((a, b) => (b.capacityMw || 0) - (a.capacityMw || 0)).slice(0, 8);
    const fields = items.filter((x) => x.type === "gas_field");

    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("mappedGen")}</div><div class="stat-v">${Math.round(totalMw).toLocaleString()} MW</div></div>
        <div class="stat-box"><div class="stat-k">${t("consWb")}</div><div class="stat-v">${nation.elecKwhPerCapita ?? 632} kWh/pc</div></div>
      </div>
      <div class="section-h">${t("genMix")} (${items.length} ${t("assetsWord")})</div>
      ${rows.map(([tp, st]) => {
        const tm = typeMeta.get(tp) || { name: tp, color: "#ecd08e" };
        const pct = st.mw ? Math.round((st.mw * 100) / Math.max(1, totalMw)) : Math.round((st.count * 100) / items.length);
        const valStr = st.mw ? `${Math.round(st.mw).toLocaleString()} MW (${st.count})` : `${st.count} ${t("sitesWord")}`;
        const first = items.find((i) => i.type === tp);
        return barRow(tm.name, "", valStr, pct, tm.color, `data-fly-x="${first?.x ?? 250}" data-fly-y="${first?.y ?? 350}" data-fly-label="${tm.name}"`);
      }).join("")}
      <div class="section-h">${t("largestPlants")}</div>
      ${plants.map((p) => barRow(p.name, p.type.replace("_", " "), `${(p.capacityMw || 0).toLocaleString()} MW`, ((p.capacityMw || 0) / 2400) * 100, "#ff9f1c", `data-fly-x="${p.x}" data-fly-y="${p.y}" data-fly-label="${p.name}"`)).join("")}
      <div class="section-h">${t("majorGasFields")} (${fields.length})</div>
      <div class="tag-row">
        ${fields.map((f) => `<button class="tag-pill" style="cursor:pointer" data-fly-x="${f.x}" data-fly-y="${f.y}" data-fly-label="${f.name}">⛽ ${f.name.replace(" Gas Field", "")}</button>`).join("")}
      </div>
    `;
  }

  function renderEconomy(): string {
    const top = [...cities].sort((a, b) => b.yields.gold - a.yields.gold).slice(0, 8);
    const topRemit = [...cities].sort((a, b) => (b.remitPerCapita || 0) - (a.remitPerCapita || 0)).slice(0, 6);
    const maxG = top[0]?.yields.gold || 1;
    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("natGdpWb")}</div><div class="stat-v">${fmtUsd(nation.gdpUsd)}</div></div>
        <div class="stat-box"><div class="stat-k">${t("remitWb")}</div><div class="stat-v">${fmtUsd(nation.remittancesUsd || 33.88e9)}</div></div>
      </div>
      <div class="section-h">${t("topDistEcon")}</div>
      ${top.map((c, idx) => barRow(`#${idx + 1} ${locName(c)}`, `${locDiv(c)} · $${Math.round(c.yields.gold / c.pop).toLocaleString()}/pc`, fmtUsd(c.yields.gold), (c.yields.gold / maxG) * 100, "#f2c94c", `data-city="${c.id}"`)).join("")}
      <div class="section-h">${t("topRemitCorridors")}</div>
      ${topRemit.map((c) => barRow(locName(c), `${fmtUsd((c.remitUsdM || 0) * 1e6)}`, `$${Math.round(c.remitPerCapita || 0)}/pc`, ((c.remitPerCapita || 0) / 460) * 100, "#52b788", `data-city="${c.id}"`)).join("")}
    `;
  }

  function renderLabor(): string {
    const lb = nation.labor || {};
    const hist = lb.history || [];
    const minR = Math.min(...hist.map((x) => x.rate), 2.5);
    const maxR = Math.max(...hist.map((x) => x.rate), 6.0);
    const span = Math.max(0.5, maxR - minR);
    const poly = hist.map((d, idx) => {
      const x = Math.round((idx / Math.max(1, hist.length - 1)) * 210 + 5);
      const y = Math.round(38 - ((d.rate - minR) / span) * 28);
      return `${x},${y}`;
    }).join(" ");
    const divs = [...(states || [])].sort((a, b) => (b.unemploymentRate || 0) - (a.unemploymentRate || 0));
    const topD = [...cities].sort((a, b) => (b.unemploymentRate || 0) - (a.unemploymentRate || 0)).slice(0, 7);

    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("unempWbHero")}</div><div class="stat-v">${lb.unemploymentRate ?? 3.78}% <span class="muted" style="font-size:11px;">(LFS ${lb.bbsLfs2022Rate ?? 3.53}%)</span></div></div>
        <div class="stat-box"><div class="stat-k">${t("youthGrad")}</div><div class="stat-v" style="color:#f4a261">${lb.youthUnemp ?? 9.38}% / ${lb.gradUnemp ?? 10.85}%</div></div>
        <div class="stat-box"><div class="stat-k">${t("lfprLabel")}</div><div class="stat-v">${lb.lfpr ?? 58.8}%</div></div>
        <div class="stat-box"><div class="stat-k">${t("informalVuln")}</div><div class="stat-v">${lb.informalPct ?? 84.9}% <span class="muted" style="font-size:11px;">(${lb.vulnerablePct ?? 57.4}%)</span></div></div>
      </div>
      ${hist.length ? `
      <div class="adv-chart-box">
        <div class="stat-k" style="margin-bottom:4px;">${t("unempTrend")} · ${lb.urbanRate ?? 4.19}% vs ${lb.ruralRate ?? 3.32}%</div>
        <svg viewBox="0 0 220 44" style="width:100%;height:44px;overflow:visible;">
          <polyline fill="none" stroke="#f4a261" stroke-width="2.2" points="${poly}"/>
          ${hist.map((d, idx) => {
            const x = Math.round((idx / Math.max(1, hist.length - 1)) * 210 + 5);
            const y = Math.round(38 - ((d.rate - minR) / span) * 28);
            return `<circle cx="${x}" cy="${y}" r="3" fill="#ecd08e"/><text x="${x}" y="44" text-anchor="middle" font-size="7.5" fill="#b9ab88">'${d.year.slice(-2)}</text>`;
          }).join("")}
        </svg>
      </div>` : ""}
      <div class="section-h">${t("divUnempTitle")}</div>
      ${divs.map((s) => barRow(locName(s), `${((s.unemployed || 0) / 1000).toFixed(0)}k · ${s.informalMillions ?? "—"}M`, `${s.unemploymentRate ?? 0}%`, ((s.unemploymentRate || 0) / 6.0) * 100, "#f4a261", `data-div="${s.id}"`)).join("")}
      <div class="section-h">${t("highestDistUnemp")}</div>
      ${topD.map((c) => barRow(locName(c), `${locDiv(c)} · ${(c.unemployed || 0).toLocaleString()}`, `${c.unemploymentRate ?? 0}%`, ((c.unemploymentRate || 0) / 6.0) * 100, "#e76f51", `data-city="${c.id}"`)).join("")}
    `;
  }

  function renderPeople(): string {
    const sum = (k: "pop" | "pop1991" | "pop2001" | "pop2011") => cities.reduce((a, c) => a + (c[k] || 0), 0);
    const p91 = sum("pop1991"), p01 = sum("pop2001"), p11 = sum("pop2011"), p22 = sum("pop");
    const fastest = [...cities].sort((a, b) => (b.growth11_22 || 0) - (a.growth11_22 || 0)).slice(0, 7);
    const slowest = [...cities].sort((a, b) => (a.growth11_22 || 0) - (b.growth11_22 || 0)).slice(0, 5);
    const maxGr = Math.max(1, fastest[0]?.growth11_22 || 35);
    const pts: [number, number][] = [[0, p91], [73, p01], [146, p11], [220, p22]];
    const minP = p91 * 0.9, maxP = p22 * 1.05;
    const poly = pts.map(([x, v]) => `${x},${(42 - ((v - minP) / (maxP - minP)) * 36).toFixed(1)}`).join(" ");

    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("bbsCensus22")}</div><div class="stat-v">${(p22 / 1e6).toFixed(1)}M</div></div>
        <div class="stat-box"><div class="stat-k">${t("growthLabel")}</div><div class="stat-v">+${Math.round(((p22 - p91) / p91) * 100)}%</div></div>
      </div>
      <div class="adv-chart-box">
        <div class="stat-k" style="margin-bottom:4px;">${t("censusTrajTitle")} (1991: ${(p91 / 1e6).toFixed(1)}M → 2022: ${(p22 / 1e6).toFixed(1)}M)</div>
        <svg viewBox="0 0 220 46" style="width:100%;height:46px;overflow:visible;">
          <polyline fill="none" stroke="#e85d3f" stroke-width="2.2" points="${poly}"/>
          ${pts.map(([x, v]) => `<circle cx="${x}" cy="${(42 - ((v - minP) / (maxP - minP)) * 36).toFixed(1)}" r="3.2" fill="#ecd08e"/>`).join("")}
        </svg>
      </div>
      <div class="section-h">${t("fastestDist")}</div>
      ${fastest.map((c) => barRow(locName(c), locDiv(c), `+${c.growth11_22}%`, ((c.growth11_22 || 0) / maxGr) * 100, "#7ef095", `data-city="${c.id}"`)).join("")}
      <div class="section-h">${t("slowestDist")}</div>
      ${slowest.map((c) => barRow(locName(c), locDiv(c), `${c.growth11_22 >= 0 ? "+" : ""}${c.growth11_22}%`, Math.max(8, Math.abs(c.growth11_22) * 3), "#f28b6b", `data-city="${c.id}"`)).join("")}
    `;
  }

  function renderScience(): string {
    const byLit = [...cities].sort((a, b) => b.literacy - a.literacy);
    const campuses = (opts.infra || []).filter((x) => x.kind === "campus");
    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("internetUsers")}</div><div class="stat-v">${nation.internetPct ?? 53.4}%</div></div>
        <div class="stat-box"><div class="stat-k">${t("fixedBroadband")}</div><div class="stat-v">${nation.broadbandPer100 ?? 8.1} / 100</div></div>
      </div>
      <div class="section-h">${t("litLeaders")}</div>
      ${byLit.slice(0, 7).map((c, idx) => barRow(`#${idx + 1} ${locName(c)}`, `${locDiv(c)} · Net ${c.internetPct ?? "—"}%`, `${c.literacy}%`, c.literacy, "#4fa3e0", `data-city="${c.id}"`)).join("")}
      <div class="section-h">${t("majorCampuses")} (${campuses.length})</div>
      ${campuses.map((u) => barRow(u.name, u.note.split("·")[0], t("locateBtn"), 75, "#4fa3e0", `data-fly-x="${u.x}" data-fly-y="${u.y}" data-fly-label="${u.name}"`)).join("")}
    `;
  }

  function renderLand(): string {
    const covCount: Record<number, number> = { 3: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
    let totLand = 0;
    for (let i = 0; i < w.grid.size; i++) {
      if (w.raw.owner[i] < 0) continue;
      totLand += 1;
      const cv = w.raw.cover[i];
      if (cv in covCount) covCount[cv] += 1;
    }
    const labels: [number, string, string][] = [
      [7, t("lcCrop"), "#80b918"],
      [3, t("lcForest"), "#2d6a4f"],
      [8, t("lcWet"), "#4ea8de"],
      [9, t("lcUrban"), "#d9a24b"],
      [6, t("lcTea"), "#52b788"],
    ];
    const topFood = [...cities].sort((a, b) => b.yields.food - a.yields.food).slice(0, 7);
    const maxF = topFood[0]?.yields.food || 1;
    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("mappedLandHexes")}</div><div class="stat-v">${totLand.toLocaleString()}</div></div>
        <div class="stat-box"><div class="stat-k">${t("agriLandWb")}</div><div class="stat-v">72.2%</div></div>
      </div>
      <div class="section-h">${t("natLandCoverTitle")}</div>
      ${labels.map(([k, nm, col]) => {
        const pct = Math.round((covCount[k] * 1000) / Math.max(1, totLand)) / 10;
        return barRow(nm, `${covCount[k]} ${t("hexesWord")}`, `${pct}%`, pct, col, "");
      }).join("")}
      <div class="section-h">${t("topGranary")}</div>
      ${topFood.map((c) => barRow(locName(c), locDiv(c), `${Math.round(c.yields.food / 1000).toLocaleString()}k`, (c.yields.food / maxF) * 100, "#7fbf3f", `data-city="${c.id}"`)).join("")}
    `;
  }

  function renderMilitary(): string {
    const forts = opts.military || [];
    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("garrisonsBases")}</div><div class="stat-v">${forts.length} ${t("installationsWord")}</div></div>
        <div class="stat-box"><div class="stat-k">${t("divCommands")}</div><div class="stat-v">${t("armyDivsWord")}</div></div>
      </div>
      <div class="section-h">${t("cantonmentsTitle")}</div>
      ${forts.map((m) => barRow(m.name, m.role, t("flyBtn"), 72, "#d96b6b", `data-fly-x="${m.x}" data-fly-y="${m.y}" data-fly-label="${m.name}"`)).join("")}
    `;
  }

  function renderCommerce(): string {
    const infra = opts.infra;
    const trade = opts.trade;
    const seaports = (infra || []).filter((x) => x.kind === "seaport");
    const landports = (infra || []).filter((x) => x.kind === "landport");
    const epzs = (infra || []).filter((x) => x.kind === "epz");
    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("seaLandPorts")}</div><div class="stat-v">${seaports.length} · ${landports.length}</div></div>
        <div class="stat-box"><div class="stat-k">${t("corridorsEpzs")}</div><div class="stat-v">${(trade || []).length} · ${epzs.length} Hubs</div></div>
      </div>
      <div class="section-h">${t("maritimePorts")} (${seaports.length})</div>
      ${seaports.map((p) => barRow(p.name, p.note, t("portBtn"), 88, "#5ec4f2", `data-fly-x="${p.x}" data-fly-y="${p.y}" data-fly-label="${p.name}"`)).join("")}
      <div class="section-h">${t("borderLandPorts")} (${landports.length})</div>
      ${landports.map((p) => barRow(p.name, p.note.split("·")[0], t("borderBtn"), 68, "#52b788", `data-fly-x="${p.x}" data-fly-y="${p.y}" data-fly-label="${p.name}"`)).join("")}
      <div class="section-h">${t("majorCorridors")} (${(trade || []).length})</div>
      ${(trade || []).map((tr) => barRow(`${tr.from} ↔ ${tr.to}`, tr.label, t("routeBtn"), 62, "#f2c94c", `data-fly-x="${(tr.x0 + tr.x1) / 2}" data-fly-y="${(tr.y0 + tr.y1) / 2}" data-fly-label="${tr.from} ↔ ${tr.to}"`)).join("")}
    `;
  }

  function renderCulture(): string {
    const wonders = opts.wonders;
    const divRel = [...cities].sort((a, b) => (b.religion?.minorityPct || 0) - (a.religion?.minorityPct || 0)).slice(0, 8);
    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("hospBedsHero")}</div><div class="stat-v">${nation.hospitalBedsPer1k ?? 0.92} / 1,000</div></div>
        <div class="stat-box"><div class="stat-k">${t("natWondersHero")}</div><div class="stat-v">${(wonders || []).length} ${t("sitesWord")}</div></div>
      </div>
      <div class="section-h">${t("heritageTitle")}</div>
      ${(wonders || []).map((wn) => barRow(`${wn.emoji} ${wn.name}`, wn.note.slice(0, 48), t("visitBtn"), 80, "#b07ce0", `data-fly-x="${wn.x}" data-fly-y="${wn.y}" data-fly-label="${wn.name}"`)).join("")}
      <div class="section-h">${t("faithDivTitle")}</div>
      ${divRel.map((c) => barRow(locName(c), `${c.religion?.dominant} · ${t("citHindu")} ${c.religion?.hindu}%`, `${c.religion?.minorityPct}%`, c.religion?.minorityPct || 0, "#e9c46a", `data-city="${c.id}"`)).join("")}
    `;
  }

  function renderHazards(): string {
    const cyclones = opts.cyclones;
    const dRisks = cities.map((c) => {
      const ds = w.districtStats?.get(c.name);
      return { c, flood: ds?.meanFlood ?? 0, elev: ds?.meanElev ?? 0 };
    }).sort((a, b) => b.flood - a.flood).slice(0, 8);
    const cycs = (cyclones || []).slice(0, 9);
    return `
      <div class="adv-hero">
        <div class="stat-box"><div class="stat-k">${t("mappedCyclones")}</div><div class="stat-v">${(cyclones || []).length} ${t("majorStorms")}</div></div>
        <div class="stat-box"><div class="stat-k">${t("highestSurge")}</div><div class="stat-v">${locName(dRisks[0]?.c)} (${dRisks[0]?.flood})</div></div>
      </div>
      <div class="section-h">${t("floodExposedTitle")}</div>
      ${dRisks.map(({ c, flood, elev }) => barRow(locName(c), `${t("elevLabel")} ${elev} m · MPI ${c.mpi ?? "—"}`, `${flood}/100`, flood, "#e76f51", `data-city="${c.id}"`)).join("")}
      <div class="section-h">${t("cycloneTracksTitle")}</div>
      ${cycs.map((cy) => {
        const last = cy.pts[cy.pts.length - 1];
        return barRow(`${cy.name} (${cy.season})`, `${cy.pts.length} pts`, `${cy.maxWindKt} kt`, (cy.maxWindKt / 145) * 100, "#ff6b6b", `data-cyclone-x="${last[0]}" data-cyclone-y="${last[1]}" data-fly-label="Cyclone ${cy.name} (${cy.season})"`);
      }).join("")}
    `;
  }

  function render(): void {
    const cur = MINISTERS.find((m) => m.id === activeId) || MINISTERS[0];
    const renderers: Record<Exclude<MinisterId, "explorer">, () => string> = {
      power: renderPower, economy: renderEconomy, labor: renderLabor, people: renderPeople,
      science: renderScience, land: renderLand, military: renderMilitary,
      commerce: renderCommerce, culture: renderCulture, hazards: renderHazards,
    };

    panel.innerHTML = `
      <div class="adv-head">
        <div>
          <div class="stat-k" style="color:var(--gold)">${t("councilTitle")}</div>
          <h2 class="panel-title">${svgIcon(cur.icon, { size: 18, color: cur.color })} ${t(`adv_${cur.id}_role`)}</h2>
        </div>
        <button class="icon-btn" id="adv-close" aria-label="Close Advisors">✕</button>
      </div>
      <div class="adv-tabs" role="tablist">
        ${MINISTERS.map((m) => `
          <button class="adv-tab${m.id === activeId ? " active" : ""}" data-adv="${m.id}" role="tab" aria-selected="${m.id === activeId}">
            ${svgIcon(m.icon, { size: 12, color: m.id === activeId ? "#ecd08e" : m.color })} ${t(`adv_${m.id}_name`)}
          </button>`).join("")}
      </div>
      <div class="adv-body" id="adv-body-host">${activeId === "explorer" ? "" : renderers[activeId]()}</div>
    `;

    panel.querySelector("#adv-close")?.addEventListener("click", close);
    panel.querySelectorAll<HTMLElement>("[data-adv]").forEach((tb) => {
      tb.addEventListener("click", () => {
        activeId = (tb.dataset.adv as MinisterId) || "power";
        const m = MINISTERS.find((x) => x.id === activeId);
        if (m?.lens) onSelectLens?.(m.lens);
        render();
      });
    });

    if (activeId === "explorer") {
      mountExplorer(panel.querySelector<HTMLElement>("#adv-body-host"), { cities, states, onSelectCity, onSelectDivision, onToast });
      return;
    }

    panel.querySelectorAll<HTMLElement>("[data-city]").forEach((row) => {
      row.addEventListener("click", () => {
        const target = cities.find((c) => c.id === row.dataset.city);
        if (target) onSelectCity?.(target);
      });
    });
    panel.querySelectorAll<HTMLElement>("[data-div]").forEach((row) => {
      row.addEventListener("click", () => {
        const dId = Number(row.dataset.div);
        if (Number.isFinite(dId)) onSelectDivision?.(dId);
      });
    });
    const layerForAdv: Partial<Record<MinisterId, "resources" | "infra" | "military" | "wonders">> = {
      power: "resources",
      science: "infra",
      military: "military",
      commerce: "infra",
      culture: "wonders",
    };
    panel.querySelectorAll<HTMLElement>("[data-fly-x]").forEach((row) => {
      row.addEventListener("click", () => {
        onFlyTo?.(Number(row.dataset.flyX), Number(row.dataset.flyY), row.dataset.flyLabel, layerForAdv[activeId]);
      });
    });
    panel.querySelectorAll<HTMLElement>("[data-cyclone-x]").forEach((row) => {
      row.addEventListener("click", () => {
        onShowCyclones?.();
        onFlyTo?.(Number(row.dataset.cycloneX), Number(row.dataset.cycloneY), row.dataset.flyLabel);
      });
    });
  }

  function open(id: MinisterId = activeId): void {
    activeId = id;
    onOpen?.();
    render();
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    const m = MINISTERS.find((x) => x.id === activeId);
    if (m?.lens) onSelectLens?.(m.lens);
  }

  function close(): void {
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
  }

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (panel.hidden) open();
    else close();
  });

  return { open, close, isOpen: () => !panel.hidden, refresh: () => { if (!panel.hidden) render(); } };
}
