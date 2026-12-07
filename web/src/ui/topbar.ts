// Topbar national stats (Population, 5 Civ Yields, Unemployment) + responsive Stats popover + yield breakdown trigger.
import { locYieldLabel, t } from "../i18n";
import type { City, NationData, YieldDef } from "../types";

function fmtCompact(key: string, val: number): string {
  if (key === "gold") {
    if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
    if (val >= 1e9) return `$${(val / 1e9).toFixed(1)}B`;
    return `$${Math.round(val / 1e6)}M`;
  }
  if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
  if (val >= 1e3) return `${Math.round(val / 1e3)}k`;
  return String(Math.round(val));
}

function fmtLong(key: string, val: number): string {
  if (key === "gold") return `$${(val / 1e9).toFixed(2)}B`;
  if (key === "unemp") return `${Number(val).toFixed(2)}%`;
  return Math.round(val).toLocaleString();
}

let docBound = false;

export function renderTopbar(
  nation: NationData,
  cities: City[],
  { onYieldClick }: { onYieldClick: (def: YieldDef, total: number) => void },
): Record<string, number> {
  const el = document.getElementById("yields")!;
  const popEl = document.getElementById("yields-pop");
  const turnEl = document.getElementById("turn")!;
  turnEl.textContent = nation.turn ? `${t("dataLabel")} ${nation.turn}` : "";

  const totals: Record<string, number> = {};
  for (const y of nation.yields) totals[y.key] = 0;
  let totPop = 0;
  for (const c of cities) {
    totPop += c.pop || 0;
    for (const y of nation.yields) totals[y.key] += c.yields[y.key] || 0;
  }

  const uRate = nation.labor?.unemploymentRate ?? 3.78;
  const entries: { primary: boolean; short: string; total: number; def: YieldDef; title: string }[] = [
    {
      primary: true,
      short: `${(totPop / 1e6).toFixed(1)}M`,
      total: totPop,
      def: {
        key: "pop",
        emoji: "👥",
        label: t("popLabel"),
        color: "#efe4c6",
        description: `Enumerated BBS 2022 Census population across all 64 districts (World Bank 2025 estimate: ${(nation.population / 1e6).toFixed(1)}M).`,
      },
      title: "Total BBS 2022 Census Population across 64 districts",
    },
    ...nation.yields.map((y) => ({
      primary: y.key === "gold",
      short: fmtCompact(y.key, totals[y.key]),
      total: totals[y.key],
      def: y,
      title: `${locYieldLabel(y)}: ${y.description || ""}`,
    })),
    {
      primary: true,
      short: `${uRate.toFixed(1)}%`,
      total: uRate,
      def: {
        key: "unemp",
        emoji: "📉",
        label: t("unempRate"),
        color: "#f4a261",
        description: `National unemployment: ${uRate}% (World Bank ILO 2025), 3.53% (BBS LFS 2022 · Urban 4.19% vs Rural 3.32% · Youth 15–24: ${nation.labor?.youthUnemp ?? 9.38}%).`,
      },
      title: `Unemployment Rate (${uRate}% WB ILO 2025 · ${nation.labor?.bbsLfs2022Rate ?? 3.53}% BBS LFS 2022)`,
    },
  ];

  el.innerHTML = "";
  for (const item of entries) {
    const btn = document.createElement("button");
    btn.className = `yield-chip${item.primary ? " yield-primary" : " yield-secondary"}`;
    btn.title = item.title;
    btn.innerHTML = `<span>${item.def.emoji}</span><span class="val" style="color:${item.def.color}">${item.short}</span>`;
    btn.addEventListener("click", () => {
      if (popEl) popEl.hidden = true;
      onYieldClick(item.def, item.total);
    });
    el.appendChild(btn);
  }

  const moreBtn = document.createElement("button");
  moreBtn.className = "yield-chip yield-more-btn";
  moreBtn.type = "button";
  moreBtn.setAttribute("aria-haspopup", "dialog");
  moreBtn.setAttribute("aria-expanded", "false");
  moreBtn.textContent = t("allStats");
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!popEl) return;
    const willOpen = popEl.hidden;
    popEl.hidden = !willOpen;
    moreBtn.setAttribute("aria-expanded", String(willOpen));
  });
  el.appendChild(moreBtn);

  if (popEl) {
    popEl.innerHTML = `
      <div class="stat-k" style="margin-bottom:6px;color:var(--gold);">${t("allStatsTitle")}</div>
      ${entries.map((item, idx) => `
        <button class="list-link" data-y-idx="${idx}">
          <span>${item.def.emoji} <strong>${locYieldLabel(item.def)}</strong></span>
          <span style="color:${item.def.color};font-weight:700;">${fmtLong(item.def.key, item.total)}</span>
        </button>`).join("")}
    `;
    popEl.querySelectorAll<HTMLElement>("[data-y-idx]").forEach((row) => {
      row.addEventListener("click", () => {
        const item = entries[Number(row.dataset.yIdx)];
        popEl.hidden = true;
        moreBtn.setAttribute("aria-expanded", "false");
        if (item) onYieldClick(item.def, item.total);
      });
    });

    if (!docBound) {
      docBound = true;
      document.addEventListener("click", (e) => {
        const p = document.getElementById("yields-pop");
        const target = e.target as Element | null;
        if (p && !p.hidden && target && !p.contains(target) && !target.closest(".yield-more-btn")) {
          p.hidden = true;
          const b = document.querySelector(".yield-more-btn");
          if (b) b.setAttribute("aria-expanded", "false");
        }
      });
    }
  }

  return totals;
}
