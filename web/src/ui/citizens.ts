// Citizens pictograph rows: interactive mini human figures for workforce, ages, and faith.
import { locFaith, locName, t } from "../i18n";
import type { City } from "../types";

const FIG_PATH = "M6 2a1.7 1.7 0 1 1 0 3.4A1.7 1.7 0 0 1 6 2zm-2.4 4.3c0-.5.4-.9.9-.9h3c.5 0 .9.4.9.9v4.2h-1.1v4.3H4.7V10.5H3.6V6.3z";

interface CitizenGroup {
  label: string;
  val: number;
  color: string;
}

function allocateCounts(items: CitizenGroup[], totalFigs = 10): number[] {
  const sum = items.reduce((a, x) => a + Math.max(0, x.val), 0) || 1;
  const exact = items.map((x) => (Math.max(0, x.val) / sum) * totalFigs);
  const counts = exact.map((v) => Math.floor(v));
  const rem = totalFigs - counts.reduce((a, b) => a + b, 0);
  const rems = exact.map((v, i) => ({ i, r: v - counts[i] })).sort((a, b) => b.r - a.r);
  for (let k = 0; k < rem; k++) counts[rems[k % rems.length].i] += 1;
  return counts;
}

export function citizensHtml(c: City): string {
  const wfTot = Math.max(1, (c.yields.food || 0) + (c.yields.production || 0) + (c.yields.science || 0) + (c.yields.culture || 0));
  const coh = c.ageCohorts || [28, 20, 30, 16, 6];
  const rel = c.religion || { muslim: 90, hindu: 9, buddhist: 0.5, christian: 0.5, other: 0, minorityPct: 10, dominant: "Islam" };
  const distName = locName(c);

  const rows: { id: string; title: string; unit: string; groups: CitizenGroup[] }[] = [
    {
      id: "wf",
      title: t("citWorkforce"),
      unit: `${t("citWorkersUnit")} ${Math.round(wfTot / 10000)}${t("citWorkersWord")}`,
      groups: [
        { label: t("citAgri"), val: c.yields.food, color: "#7fbf3f" },
        { label: t("citInd"), val: c.yields.production, color: "#d9823b" },
        { label: t("citSciCul"), val: (c.yields.science || 0) + (c.yields.culture || 0), color: "#4fa3e0" },
      ],
    },
    {
      id: "age",
      title: t("citAge"),
      unit: t("citSample"),
      groups: [
        { label: t("citYouth"), val: coh[0], color: "#9d4edd" },
        { label: t("citWorkAge"), val: coh[1] + coh[2] + coh[3], color: "#52b788" },
        { label: t("citSenior"), val: coh[4], color: "#e76f51" },
      ],
    },
    {
      id: "rel",
      title: t("citFaith"),
      unit: `${locFaith(rel.dominant)} ${t("citMajority")}`,
      groups: [
        { label: t("citIslam"), val: rel.muslim || 0, color: "#2d9d78" },
        { label: t("citHindu"), val: rel.hindu || 0, color: "#e9c46a" },
        { label: t("citBudChr"), val: (rel.buddhist || 0) + (rel.christian || 0), color: "#4ea8de" },
        ...(rel.other >= 0.5 ? [{ label: t("citOther"), val: rel.other, color: "#b07ce0" }] : []),
      ],
    },
  ];

  return `
    <div class="section-h">${t("citProfile")}</div>
    <div class="cv-citizens">
      ${rows.map((r) => {
        const counts = allocateCounts(r.groups, 10);
        const totVal = r.groups.reduce((a, g) => a + g.val, 0) || 1;
        const figs: string[] = [];
        r.groups.forEach((g, gi) => {
          const pct = ((g.val / totVal) * 100).toFixed(1);
          for (let f = 0; f < counts[gi]; f++) {
            figs.push(`<svg class="cit-fig" width="12" height="16" viewBox="0 0 12 16" data-row="${r.id}" data-tip="${g.label}: ${pct}% (${distName})"><path d="${FIG_PATH}" fill="${g.color}"/></svg>`);
          }
        });
        return `
          <div class="cit-row">
            <div class="cit-head"><span><strong>${r.title}</strong></span><span class="muted">${r.unit}</span></div>
            <div class="cit-figs">${figs.join("")}</div>
            <div class="cit-readout muted" id="cit-ro-${r.id}">${r.groups.map((g) => `<span style="color:${g.color}">■</span> ${g.label}`).join(" · ")}</div>
          </div>`;
      }).join("")}
    </div>`;
}

export function mountCitizens(host: HTMLElement): void {
  host.querySelectorAll<SVGElement>(".cit-fig").forEach((el) => {
    const rid = el.dataset.row;
    const ro = host.querySelector<HTMLElement>(`#cit-ro-${rid}`);
    if (!ro) return;
    const def = ro.innerHTML;
    el.addEventListener("mouseenter", () => { ro.textContent = el.dataset.tip || ""; });
    el.addEventListener("mouseleave", () => { ro.innerHTML = def; });
  });
}
