// Screen-space bevelled multi-tier Civ-style city/district banners with division color cap,
// growth chevron, specialization medallion, zoom-in yield strip, and collision culling.
import { locName } from "../i18n";
import { drawVectorIcon } from "../icons";
import type { AppState, BannerHit, CameraView, City, PreparedWorld } from "../types";

const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const SANS = '-apple-system, "Segoe UI", system-ui, sans-serif';
const _txtWidthCache = new Map<string, number>();

function measureCached(ctx: CanvasRenderingContext2D, font: string, text: string): number {
  const key = `${font}|${text}`;
  let w = _txtWidthCache.get(key);
  if (w !== undefined) return w;
  if (_txtWidthCache.size > 1200) _txtWidthCache.clear();
  ctx.font = font;
  w = ctx.measureText(text).width;
  _txtWidthCache.set(key, w);
  return w;
}

function fmtPop(p: number): string {
  if (p >= 1e6) return `${(p / 1e6).toFixed(1)}M`;
  if (p >= 1e3) return `${Math.round(p / 1e3)}k`;
  return String(p);
}

function fmtCompact(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(Math.round(v));
}

function fmtUsd(v: number): string {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${Math.round(v / 1e6)}M`;
  return `$${Math.round(v)}`;
}

function specIconId(c: City): string {
  const sp = c.districts || [];
  if (sp.includes("Seaport")) return "port";
  if (sp.includes("Gas Basin")) return "gas";
  if (sp.includes("Industrial / RMG")) return "y-prod";
  if (sp.includes("Campus & Tech")) return "y-sci";
  if (sp.includes("Granary")) return "y-food";
  return "y-gold";
}

function growthGlyph(g: number | null | undefined): { ch: string; col: string } {
  if (g == null) return { ch: "◆", col: "#b9ab88" };
  if (g >= 20) return { ch: "▲▲", col: "#7ef095" };
  if (g >= 8) return { ch: "▲", col: "#9ae68c" };
  if (g >= 0) return { ch: "◆", col: "#d9cb9e" };
  return { ch: "▼", col: "#f28b6b" };
}

export function drawBanners(
  ctx: CanvasRenderingContext2D,
  cam: CameraView,
  w: PreparedWorld,
  state: AppState,
): BannerHit[] {
  const s = cam.scale;
  const hits: BannerHit[] = [];
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const bounds = state.bannerBounds || { x0: 8, x1: cam.w - 8 };
  const yr = state.censusYear || 2022;

  const maxShow = s < 1.05 ? 14 : s < 1.75 ? 28 : s < 2.7 ? 48 : 64;
  const baseList = w.cities.slice(0, maxShow);
  const ordered: City[] = [];
  const seen = new Set<string>();
  if (state.selectedCity) { ordered.push(state.selectedCity); seen.add(state.selectedCity.id); }
  for (const c of baseList) {
    if (!seen.has(c.id)) { ordered.push(c); seen.add(c.id); }
  }

  for (const c of ordered) {
    const [sx, sy] = cam.toScreen(c.x, c.y);
    if (sx < bounds.x0 - 40 || sx > bounds.x1 + 40 || sy < 48 || sy > cam.h - 24) continue;

    const divCol = w.stateColor?.[c.stateIdx] || "#c9a45c";
    ctx.fillStyle = c.nationalCapital ? "#f42a41" : c.capital ? "#ecd08e" : "#efe4c6";
    ctx.strokeStyle = "#0b121b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx, sy, c.nationalCapital ? 5.2 : c.capital ? 4.0 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const isSel = state.selectedCity?.id === c.id;
    const isHov = state.hoverCell === c.cell;
    const prefix = c.nationalCapital ? "★ " : c.capital ? "◆ " : "";
    const nameTxt = `${prefix}${locName(c).toUpperCase()}`;

    const popVal = yr === 1991 ? (c.pop1991 || c.pop) : yr === 2001 ? (c.pop2001 || c.pop) : yr === 2011 ? (c.pop2011 || c.pop) : c.pop;
    const popStr = fmtPop(popVal);
    const gv = growthGlyph(c.growth11_22);
    const showGrowth = s >= 1.35 || isSel || isHov;
    const growthTxt = showGrowth && c.growth11_22 != null
      ? `${c.growth11_22 >= 0 ? "+" : ""}${c.growth11_22.toFixed(1)}%`
      : "";
    const showTier2 = isSel || isHov || (s >= 1.75 && c.rank <= 18);

    ctx.textBaseline = "middle";
    const fPop = `700 10.5px ${SANS}`;
    const fName = `700 11px ${SERIF}`;
    const fGr = `600 10px ${SANS}`;
    const popW = measureCached(ctx, fPop, `${popStr} ${gv.ch}`) + 12;
    const nameW = measureCached(ctx, fName, nameTxt);
    const grW = growthTxt ? measureCached(ctx, fGr, growthTxt) + 8 : 0;

    const medW = 20;
    const boxW = Math.ceil(popW + nameW + grW + medW + 14);
    const boxH = 22;
    const bx = Math.round(sx - boxW / 2);
    const tier2H = showTier2 ? 17 : 0;
    const by = Math.round(sy - boxH - tier2H - 8);
    const totalH = boxH + (showTier2 ? tier2H + 2 : 0);

    if (!isSel) {
      let overlaps = false;
      for (const p of placed) {
        if (bx < p.x1 + 5 && bx + boxW > p.x0 - 5 && by < p.y1 + 4 && by + totalH > p.y0 - 4) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
    }
    placed.push({ x0: bx, y0: by, x1: bx + boxW, y1: by + totalH });

    ctx.save();
    if (state.selectedCity && !isSel && !isHov) ctx.globalAlpha = 0.56;
    ctx.fillStyle = "rgba(6, 10, 16, 0.55)";
    ctx.beginPath();
    ctx.roundRect(bx + 1, by + 2, boxW, boxH, 4);
    ctx.fill();

    ctx.fillStyle = isSel ? "rgba(38, 56, 76, 0.97)" : "rgba(14, 22, 33, 0.94)";
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 4);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx + 1, by + 1, popW, boxH - 2, [3, 0, 0, 3]);
    ctx.fillStyle = divCol;
    ctx.fill();
    ctx.fillStyle = "rgba(8, 14, 22, 0.66)";
    ctx.fill();
    ctx.restore();

    ctx.textAlign = "left";
    ctx.font = `700 10.5px ${SANS}`;
    ctx.fillStyle = "#efe4c6";
    ctx.fillText(popStr, bx + 6, by + boxH / 2 + 0.5);
    const numW = ctx.measureText(popStr).width;
    ctx.font = `700 8.5px ${SANS}`;
    ctx.fillStyle = gv.col;
    ctx.fillText(gv.ch, bx + 8 + numW, by + boxH / 2);

    const nameX = bx + popW + 7;
    ctx.font = `700 11px ${SERIF}`;
    ctx.fillStyle = isSel || c.capital ? "#f5db97" : "#efe4c6";
    ctx.fillText(nameTxt, nameX, by + boxH / 2 + 0.5);

    if (growthTxt) {
      ctx.font = `600 9.5px ${SANS}`;
      ctx.fillStyle = gv.col;
      ctx.fillText(growthTxt, nameX + nameW + 6, by + boxH / 2 + 0.5);
    }

    const medX = bx + boxW - medW / 2 - 2;
    const medY = by + boxH / 2;
    ctx.fillStyle = "rgba(201, 164, 92, 0.16)";
    ctx.beginPath();
    ctx.arc(medX, medY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    drawVectorIcon(ctx, specIconId(c), medX, medY, 11, "#ecd08e");

    ctx.strokeStyle = isSel ? "#f8e098" : c.capital ? "rgba(218, 180, 102, 0.85)" : "rgba(182, 148, 84, 0.55)";
    ctx.lineWidth = isSel ? 1.6 : 1.05;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 4);
    ctx.stroke();

    if (showTier2) {
      const yRowTxt = `🌾 ${fmtCompact(c.yields.food)} · ⚙️ ${fmtCompact(c.yields.production)} · 💰 ${fmtUsd(c.yields.gold)} · 🔬 ${fmtCompact(c.yields.science)}`;
      const fTier2 = `600 9.5px ${SANS}`;
      const yW = Math.ceil(measureCached(ctx, fTier2, yRowTxt) + 14);
      ctx.font = fTier2;
      const yX = Math.round(sx - yW / 2);
      const yY = by + boxH + 1;

      ctx.fillStyle = "rgba(10, 17, 26, 0.92)";
      ctx.strokeStyle = "rgba(201, 164, 92, 0.45)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.roundRect(yX, yY, yW, 16, 3);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#d9cb9e";
      ctx.fillText(yRowTxt, sx, yY + 8.5);
    }

    ctx.restore();
    hits.push({ city: c, x0: bx, y0: by, x1: bx + boxW, y1: by + totalH, sx, sy });
  }
  return hits;
}
