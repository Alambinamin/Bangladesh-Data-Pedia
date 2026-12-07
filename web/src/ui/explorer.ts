// Interactive Cartographer / Explorer Advisor view: pick any X / Y / Color metric across 64 Districts or 8 Divisions,
// inspect an interactive SVG Scatter Plot with OLS regression trendline & Pearson r, sort/click rows, and export CSV.
import { locName, t } from "../i18n";
import type { City, StateDiv } from "../types";

type ExplorerDatum = City | StateDiv;

interface ColDef {
  key: string;
  labelKey: string;
  fn: (d: ExplorerDatum) => number;
  fmt: (v: number) => string;
}

const COLS: ColDef[] = [
  { key: "pop", labelKey: "col_pop", fn: (d) => +(d.pop / 1e6).toFixed(2), fmt: (v) => `${v.toFixed(2)}M` },
  { key: "density", labelKey: "col_density", fn: (d) => Math.round(d.pop / Math.max(1, d.areaKm2)), fmt: (v) => `${Math.round(v).toLocaleString()}/km²` },
  { key: "gdp_pc", labelKey: "col_gdp_pc", fn: (d) => Math.round(d.yields.gold / Math.max(1, d.pop)), fmt: (v) => `$${Math.round(v).toLocaleString()}` },
  { key: "literacy", labelKey: "col_literacy", fn: (d) => d.literacy, fmt: (v) => `${v.toFixed(1)}%` },
  { key: "unemp", labelKey: "col_unemp", fn: (d) => d.unemploymentRate ?? 0, fmt: (v) => `${v.toFixed(2)}%` },
  { key: "poverty", labelKey: "col_poverty", fn: (d) => d.poverty, fmt: (v) => `${v.toFixed(1)}%` },
  { key: "growth", labelKey: "col_growth", fn: (d) => ("growth11_22" in d ? d.growth11_22 : ((d.pop - d.pop2011) * 100 / Math.max(1, d.pop2011))), fmt: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%` },
  { key: "remit", labelKey: "col_remit", fn: (d) => ("remitPerCapita" in d ? (d.remitPerCapita ?? 0) : 0), fmt: (v) => `$${Math.round(v)}` },
  { key: "internet", labelKey: "col_internet", fn: (d) => ("internetPct" in d ? (d.internetPct ?? 0) : 0), fmt: (v) => `${v.toFixed(1)}%` },
  { key: "beds", labelKey: "col_beds", fn: (d) => ("healthBeds10k" in d ? (d.healthBeds10k ?? 9.2) : 9.2), fmt: (v) => v.toFixed(1) },
];

function lerpCol(tVal: number): string {
  const u = Math.max(0, Math.min(1, tVal));
  const r = Math.round(46 + (238 - 46) * u);
  const g = Math.round(134 + (111 - 134) * u);
  const b = Math.round(193 + (72 - 193) * u);
  return `rgb(${r},${g},${b})`;
}

function pearsonAndOls(pts: { x: number; y: number }[]): { r: number; slope: number; intercept: number } {
  const n = pts.length;
  if (n < 2) return { r: 0, slope: 0, intercept: 0 };
  let sx = 0, sy = 0;
  for (const p of pts) { sx += p.x; sy += p.y; }
  const mx = sx / n, my = sy / n;
  let num = 0, dx2 = 0, dy2 = 0;
  for (const p of pts) {
    const dx = p.x - mx, dy = p.y - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  const r = denom > 1e-12 ? num / denom : 0;
  const slope = dx2 > 1e-12 ? num / dx2 : 0;
  const intercept = my - slope * mx;
  return { r, slope, intercept };
}

function exportCsv(rowsRaw: ExplorerDatum[], level: "districts" | "divisions"): void {
  const esc = (v: unknown): string => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = ["Name", "Name_Bn", ...(level === "districts" ? ["Division"] : []), ...COLS.map((c) => c.key)];
  const lines = [headers.join(",")];
  for (const d of rowsRaw) {
    const divName = "division" in d ? d.division : "";
    const vals = [d.name, d.nameBn || "", ...(level === "districts" ? [divName] : []), ...COLS.map((c) => c.fn(d))];
    lines.push(vals.map(esc).join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bd-pedia-${level}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ExplorerOptions {
  cities: City[];
  states: StateDiv[];
  onSelectCity?: (c: City) => void;
  onSelectDivision?: (id: number) => void;
  onToast?: (msg: string) => void;
}

export function mountExplorer(host: HTMLElement | null, { cities, states, onSelectCity, onSelectDivision, onToast }: ExplorerOptions): void {
  if (!host) return;
  const st: { level: "districts" | "divisions"; xKey: string; yKey: string; cKey: string; sortKey: string; sortDir: number } = {
    level: "districts", xKey: "literacy", yKey: "gdp_pc", cKey: "unemp", sortKey: "gdp_pc", sortDir: -1,
  };

  function render(): void {
    const rowsRaw: ExplorerDatum[] = st.level === "divisions" ? (states || []) : cities;
    const xCol = COLS.find((c) => c.key === st.xKey) || COLS[3];
    const yCol = COLS.find((c) => c.key === st.yKey) || COLS[2];
    const cCol = COLS.find((c) => c.key === st.cKey) || COLS[4];
    const sCol = COLS.find((c) => c.key === st.sortKey) || COLS[2];
    const lbl = (col: ColDef) => t(col.labelKey);

    const pts = rowsRaw.map((d) => ({
      item: d,
      name: locName(d),
      x: xCol.fn(d),
      y: yCol.fn(d),
      c: cCol.fn(d),
      p: d.pop || 1,
    }));

    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), cs = pts.map((p) => p.c);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const c0 = Math.min(...cs), c1 = Math.max(...cs);
    const xSpan = Math.max(1e-6, x1 - x0), ySpan = Math.max(1e-6, y1 - y0), cSpan = Math.max(1e-6, c1 - c0);

    const W = 350, H = 185, padL = 38, padR = 12, padT = 10, padB = 24;
    const pw = W - padL - padR, ph = H - padT - padB;
    const toSx = (v: number) => padL + ((v - x0) / xSpan) * pw;
    const toSy = (v: number) => padT + ph - ((v - y0) / ySpan) * ph;

    const { r, slope, intercept } = pearsonAndOls(pts);
    const ly0 = Math.max(y0, Math.min(y1, intercept + slope * x0));
    const ly1 = Math.max(y0, Math.min(y1, intercept + slope * x1));
    const rCol = r >= 0.35 ? "#7ef095" : r <= -0.35 ? "#f28b6b" : "#ecd08e";
    const rStr = `${r >= 0 ? "+" : ""}${r.toFixed(2)}`;

    const circles = pts.map((pt, idx) => {
      const sx = toSx(pt.x);
      const sy = toSy(pt.y);
      const rad = Math.max(3.2, Math.min(11, Math.sqrt(pt.p / 1e6) * 2.6));
      const fill = lerpCol((pt.c - c0) / cSpan);
      return `<circle class="exp-dot" data-idx="${idx}" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${fill}" fill-opacity="0.82" stroke="#ecd08e" stroke-width="0.9">
        <title>${pt.name} | ${lbl(xCol)}: ${xCol.fmt(pt.x)} | ${lbl(yCol)}: ${yCol.fmt(pt.y)} | ${lbl(cCol)}: ${cCol.fmt(pt.c)}</title>
      </circle>`;
    }).join("");

    const sorted = [...pts].sort((a, b) => (sCol.fn(a.item) - sCol.fn(b.item)) * st.sortDir);
    const showCols = [xCol, yCol, cCol];
    const optsHtml = (sel: string) => COLS.map((c) => `<option value="${c.key}" ${c.key === sel ? "selected" : ""}>${lbl(c)}</option>`).join("");

    host!.innerHTML = `
      <div class="exp-controls">
        <select id="exp-lvl" class="exp-sel" aria-label="Level">
          <option value="districts" ${st.level === "districts" ? "selected" : ""}>${t("exp64Dist")}</option>
          <option value="divisions" ${st.level === "divisions" ? "selected" : ""}>${t("exp8Div")}</option>
        </select>
        <label class="exp-lbl">X <select id="exp-x" class="exp-sel">${optsHtml(st.xKey)}</select></label>
        <label class="exp-lbl">Y <select id="exp-y" class="exp-sel">${optsHtml(st.yKey)}</select></label>
        <label class="exp-lbl">${t("expColor")} <select id="exp-c" class="exp-sel">${optsHtml(st.cKey)}</select></label>
      </div>
      <div class="exp-meta-bar">
        <span class="exp-corr-pill" style="border-color:${rCol};color:${rCol};">${t("expCorrLabel")} = ${rStr}</span>
        <button id="exp-csv" class="btn exp-csv-btn" type="button">${t("expDownloadCsv")}</button>
      </div>
      <div class="adv-chart-box" style="padding:6px;">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
          <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ph}" stroke="rgba(201,164,92,.4)"/>
          <line x1="${padL}" y1="${padT + ph}" x2="${padL + pw}" y2="${padT + ph}" stroke="rgba(201,164,92,.4)"/>
          <line x1="${toSx(x0).toFixed(1)}" y1="${toSy(ly0).toFixed(1)}" x2="${toSx(x1).toFixed(1)}" y2="${toSy(ly1).toFixed(1)}" stroke="${rCol}" stroke-opacity="0.65" stroke-width="1.5" stroke-dasharray="4 3"/>
          <text x="${padL - 4}" y="${padT + 8}" text-anchor="end" font-size="8" fill="#b9ab88">${yCol.fmt(y1)}</text>
          <text x="${padL - 4}" y="${padT + ph}" text-anchor="end" font-size="8" fill="#b9ab88">${yCol.fmt(y0)}</text>
          <text x="${padL}" y="${H - 6}" text-anchor="start" font-size="8" fill="#b9ab88">${xCol.fmt(x0)}</text>
          <text x="${padL + pw}" y="${H - 6}" text-anchor="end" font-size="8" fill="#b9ab88">${xCol.fmt(x1)}</text>
          <text x="${padL + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="8.5" fill="#ecd08e">${lbl(xCol)}</text>
          ${circles}
        </svg>
        <div id="exp-hover" class="muted" style="font-size:11px;min-height:15px;">${t("expHint")}</div>
      </div>
      <div class="exp-table-wrap">
        <table class="exp-table">
          <thead>
            <tr>
              <th>${t("expName")}</th>
              ${showCols.map((col) => `<th><button class="exp-th" data-sort="${col.key}">${lbl(col)}${st.sortKey === col.key ? (st.sortDir < 0 ? "▾" : "▴") : ""}</button></th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${sorted.map((rRow) => `
              <tr class="exp-tr" data-id="${rRow.item.id}">
                <td><strong>${rRow.name}</strong></td>
                <td>${xCol.fmt(rRow.x)}</td>
                <td>${yCol.fmt(rRow.y)}</td>
                <td>${cCol.fmt(rRow.c)}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;

    host!.querySelector<HTMLSelectElement>("#exp-lvl")?.addEventListener("change", (e) => {
      st.level = (e.target as HTMLSelectElement).value as "districts" | "divisions";
      render();
    });
    host!.querySelector<HTMLSelectElement>("#exp-x")?.addEventListener("change", (e) => { st.xKey = (e.target as HTMLSelectElement).value; render(); });
    host!.querySelector<HTMLSelectElement>("#exp-y")?.addEventListener("change", (e) => { st.yKey = (e.target as HTMLSelectElement).value; render(); });
    host!.querySelector<HTMLSelectElement>("#exp-c")?.addEventListener("change", (e) => { st.cKey = (e.target as HTMLSelectElement).value; render(); });
    host!.querySelector("#exp-csv")?.addEventListener("click", () => {
      exportCsv(rowsRaw, st.level);
      onToast?.(t("expCsvSaved"));
    });

    host!.querySelectorAll<HTMLElement>(".exp-th").forEach((b) => {
      b.addEventListener("click", () => {
        const key = b.dataset.sort || "gdp_pc";
        if (st.sortKey === key) st.sortDir *= -1;
        else { st.sortKey = key; st.sortDir = -1; }
        render();
      });
    });

    const hovEl = host!.querySelector<HTMLElement>("#exp-hover");
    host!.querySelectorAll<SVGElement>(".exp-dot").forEach((dot) => {
      const pt = pts[Number(dot.dataset.idx)];
      dot.addEventListener("mouseenter", () => {
        if (hovEl) hovEl.innerHTML = `<strong style="color:var(--gold-bright)">${pt.name}</strong> · ${lbl(xCol)}: ${xCol.fmt(pt.x)} · ${lbl(yCol)}: ${yCol.fmt(pt.y)} · ${lbl(cCol)}: ${cCol.fmt(pt.c)}`;
      });
      dot.addEventListener("click", () => {
        if (st.level === "divisions") onSelectDivision?.((pt.item as StateDiv).id);
        else onSelectCity?.(pt.item as City);
      });
    });

    host!.querySelectorAll<HTMLElement>(".exp-tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const id = tr.dataset.id;
        if (st.level === "divisions") onSelectDivision?.(Number(id));
        else {
          const target = cities.find((c) => c.id === id);
          if (target) onSelectCity?.(target);
        }
      });
    });
  }

  render();
}
