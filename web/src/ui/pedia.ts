// Data Source ("Civilopedia") explaining real Bangladesh data sources, yields, lenses, provenance badges, and hex projection.
import { locLensLabel, locMethod, locName, locYieldLabel, t } from "../i18n";
import type { LensFile, NationData, ResourcesFile, SourceEntry, StateDiv } from "../types";

function methodBadge(method?: string): string {
  const isDirect = method === "direct";
  return `<span class="prov-badge ${isDirect ? "direct" : "calibrated"}">${locMethod(method)}</span>`;
}

export interface PediaOptions {
  nation: NationData;
  lenses: LensFile;
  sources?: SourceEntry[] | null;
  resources?: ResourcesFile | null;
  states: StateDiv[];
}

export function initPedia(opts: PediaOptions) {
  const { nation, lenses, states } = opts;
  const modal = document.getElementById("pedia")!;
  const nav = document.getElementById("pedia-nav")!;
  const body = document.getElementById("pedia-body")!;
  const btn = document.getElementById("btn-pedia")!;
  let activeId = "overview";

  function buildPages(): { id: string; title: string; html: string }[] {
    const { sources, resources } = opts;
    return [
      {
        id: "overview",
        title: t("pediaOverviewTab"),
        html: `
          <h2>${t("pediaTitleOverview")}</h2>
          <p><strong>BD-Pedia</strong> renders the real geography, demographics, labor market, energy grid, 544 Upazila boundaries (ADM3), 10m Sentinel-2 land cover, and economy of <strong>Bangladesh</strong> onto an equal-area <code>odd-r</code> hexagonal grid (radius <strong>4.5 km</strong>, ~52.6 km² per hex), inspired by <em>usaciv</em>.</p>
          <div class="prov-callout">${t("pediaCaveatBox")}</div>
          <h3>Scale &amp; Anchors</h3>
          <ul>
            <li><strong>8 Divisions</strong> (ADM1) · <strong>64 Districts</strong> (ADM2) · <strong>544 Upazilas</strong> (ADM3)</li>
            <li><strong>Population:</strong> ${(nation.census2022 / 1e6).toFixed(2)}M enumerated (BBS 2022 Census) · ${(nation.population / 1e6).toFixed(1)}M national estimate (World Bank 2025)</li>
            <li><strong>GDP:</strong> $${(nation.gdpUsd / 1e9).toFixed(1)}B USD ($${nation.gdpPerCapita.toLocaleString()} / capita, World Bank 2025)</li>
            <li><strong>Resources:</strong> ${resources?.items?.length || 0} power plants, gas fields, and mines mapped to real coordinates</li>
          </ul>
        `,
      },
      {
        id: "yields",
        title: t("pediaYieldsTab"),
        html: `
          <h2>${t("pediaTitleYields")}</h2>
          ${nation.yields.map((y) => `<h3>${y.emoji} ${locYieldLabel(y)}</h3><p>${y.description || ""}</p>`).join("")}
          <p class="muted" style="margin-top:14px;">District yields are anchored to BBS 2022 working-age population (HDX COD-PS ADM2), World Bank 2025 ILO employment shares, and BEPZA/Port/Tech specialization weights so national sums reconcile cleanly to official totals.</p>
        `,
      },
      {
        id: "lenses",
        title: `${lenses.lenses.length} ${t("pediaLensesTab")}`,
        html: `
          <h2>${t("pediaTitleLenses")}</h2>
          <p class="muted">${t("pediaVintage")}: <strong>${lenses.vintage}</strong></p>
          <div class="prov-callout">${t("pediaMethodNote")}</div>
          ${lenses.lenses.map((l) => `
            <p style="margin-bottom:8px;">
              <strong>${locLensLabel(l)}</strong> (${l.unit}) ${methodBadge(l.method || "calibrated")}<br>
              <span class="muted" style="font-size:12px;">${l.granularity || ""} · Source: <code>${l.source || ""}</code></span>
            </p>`).join("")}
        `,
      },
      {
        id: "divisions",
        title: t("pediaDivsTab"),
        html: `
          <h2>${t("pediaTitleDivs")}</h2>
          ${(states || []).map((s) => `
            <p><strong>${locName(s)}</strong> (${t("capLabel")}: ${s.capital}) — ${t("popLabel")}: ${s.pop.toLocaleString()} · ${t("area")}: ${s.areaKm2.toLocaleString()} km² · ${t("literacy")}: ${s.literacy}% · Poverty: ${s.poverty}% (${s.extremePoverty}% ext)</p>
          `).join("")}
        `,
      },
      {
        id: "sources",
        title: t("pediaSourcesTab"),
        html: `
          <h2>${t("pediaTitleSources")}</h2>
          <div class="prov-callout">${t("pediaCaveatBox")}</div>
          ${(sources || []).map((src) => `
            <h3>${src.name} ${methodBadge(src.method || "direct")}</h3>
            <p><strong>${src.agency || ""}</strong> (${src.year || ""})<br>${src.note}</p>`).join("")}
        `,
      },
    ];
  }

  function show(id: string): void {
    activeId = id;
    const pages = buildPages();
    nav.innerHTML = pages.map((p) => `<button class="pedia-tab${p.id === activeId ? " active" : ""}" data-id="${p.id}">${p.title}</button>`).join("");
    nav.querySelectorAll<HTMLElement>(".pedia-tab").forEach((b) => b.addEventListener("click", () => show(b.dataset.id || "overview")));
    const p = pages.find((x) => x.id === id) || pages[0];
    body.innerHTML = p.html;
  }

  show("overview");

  function open(id = activeId): void { show(id); modal.hidden = false; }
  function close(): void { modal.hidden = true; }
  function refresh(): void { show(activeId); }

  btn.addEventListener("click", () => open("overview"));
  modal.querySelector("[data-close]")?.addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

  return { open, close, refresh, isOpen: () => !modal.hidden };
}
