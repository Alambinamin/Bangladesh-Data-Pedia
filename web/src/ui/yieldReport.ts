// National yield & stat breakdown popover when clicking Population, a Yield, or Unemployment in the topbar.
import { locDiv, locName, locYieldLabel, t } from "../i18n";
import type { City, YieldDef } from "../types";

function fmtVal(key: string, val: number): string {
  if (key === "gold") return `$${(val / 1e9).toFixed(2)}B`;
  if (key === "unemp") return `${Number(val).toFixed(2)}%`;
  return Math.round(val).toLocaleString();
}

export function initYieldReports(cities: City[], { onSelectCity }: { onSelectCity: (c: City) => void }) {
  const el = document.getElementById("yield-report")!;

  function open(yieldDef: YieldDef, total: number): void {
    const valOf = (c: City): number => {
      if (yieldDef.key === "pop") return c.pop || 0;
      if (yieldDef.key === "unemp") return c.unemploymentRate || 0;
      return c.yields[yieldDef.key] || 0;
    };
    const top = [...cities].sort((a, b) => valOf(b) - valOf(a)).slice(0, 14);
    el.innerHTML = `
      <div class="panel-head">
        <div>
          <h3 class="panel-title" style="font-size:17px;">${yieldDef.emoji} ${locYieldLabel(yieldDef)} ${t("yrLeaders")}</h3>
          <div class="panel-sub">${yieldDef.key === "unemp" ? t("yrNatRate") : t("yrNatTotal")} <strong>${fmtVal(yieldDef.key, total)}</strong></div>
        </div>
        <button class="icon-btn" id="yr-close" aria-label="Close report">✕</button>
      </div>
      <p class="muted" style="font-size:12px;margin-top:0;">${yieldDef.description || ""}</p>
      <div>
        ${top.map((c, idx) => `
          <button class="list-link" data-city="${c.id}">
            <span><strong>#${idx + 1} ${locName(c)}</strong> <span class="muted">(${locDiv(c)})</span></span>
            <span style="color:${yieldDef.color};font-weight:600;">${fmtVal(yieldDef.key, valOf(c))}</span>
          </button>`).join("")}
      </div>
    `;
    el.hidden = false;
    el.querySelector("#yr-close")?.addEventListener("click", close);
    el.querySelectorAll<HTMLElement>("[data-city]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = cities.find((x) => x.id === b.dataset.city);
        if (c) onSelectCity(c);
        close();
      });
    });
  }

  function close(): void { el.hidden = true; }

  document.addEventListener("click", (e) => {
    const target = e.target as Element | null;
    if (!el.hidden && target && !el.contains(target) && !target.closest(".yield-chip") && !target.closest("#yields-pop")) close();
  });

  return { open, close, isOpen: () => !el.hidden };
}
