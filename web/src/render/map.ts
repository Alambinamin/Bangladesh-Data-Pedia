// Static map rasterizer + dynamic hover/selection renderer (painterly terrain art, rivers, vector resource medallions, division watermarks).
import { getCssColorsForLens, getFloodOverlayData, WATER, FOREIGN } from "../world";
import { css } from "../color";
import { hash01 } from "../hex";
import { drawVectorIcon } from "../icons";
import { drawCityTile } from "./art/city";
import { drawCityViewOverlay } from "../ext/cityViewMap";
import type {
  AppBus,
  AppState,
  CameraView,
  CensusYear,
  LensDef,
  PreparedWorld,
  ResourceHit,
  StaticLayer,
  Viewport,
} from "../types";

export const OCEAN_BG = "#0b243c";
export const Z = { RIVERS: 20, BORDERS: 40, ROADS: 52, RAIL: 54, HUBS: 64, RESOURCES: 70, MILITARY: 74, WONDERS: 78, TRADE: 84 };

const RES_VEC: Record<string, string> = {
  nuclear: "nuclear",
  hydro: "hydro",
  coal_plant: "coal",
  gas_plant: "gas",
  oil_plant: "gas",
  solar: "solar",
  gas_field: "gas",
  coal_mine: "coal",
};

export function resourceFilterSig(f: { types?: Set<string> } | null | undefined): string {
  if (!f || !f.types) return "";
  return [...f.types].sort().join(",");
}

export function layerActive(l: StaticLayer): boolean {
  return typeof l.visible !== "function" || l.visible() !== false;
}

export function layerError(l: StaticLayer, phase: string, err: unknown): void {
  console.warn(`layer ${l.id} (${phase}) error:`, err);
}

function strokeSegs(ctx: CanvasRenderingContext2D, segs?: number[] | null): void {
  if (!segs || !segs.length) return;
  ctx.beginPath();
  for (let i = 0; i < segs.length; i += 4) {
    ctx.moveTo(segs[i], segs[i + 1]);
    ctx.lineTo(segs[i + 2], segs[i + 3]);
  }
  ctx.stroke();
}

function strokePath(ctx: CanvasRenderingContext2D, path: Path2D | null | undefined, segs?: number[] | null): void {
  if (path) ctx.stroke(path);
  else strokeSegs(ctx, segs);
}

export interface DrawStaticOptions {
  lens?: LensDef | null;
  censusYear?: CensusYear;
  showResources?: boolean;
  resourceFilter?: { types?: Set<string> } | null;
  hits?: { resources?: ResourceHit[] };
  layers?: StaticLayer[];
  app?: AppBus | null;
}

export function drawStatic(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  w: PreparedWorld,
  opts: DrawStaticOptions = {},
): void {
  const { lens = null, censusYear = 2022, showResources = true, resourceFilter = null, hits = {}, layers = [], app = null } = opts;
  const g = w.grid;
  const { s, dpr, x0, y0, x1, y1, cssW, cssH } = vp;
  const { r0, r1, c0, c1 } = g.range(x0, y0, x1, y1);
  const corners = g.corners;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = OCEAN_BG;
  ctx.fillRect(0, 0, Math.ceil(cssW * dpr), Math.ceil(cssH * dpr));

  ctx.setTransform(dpr * s, 0, 0, dpr * s, -x0 * dpr * s, -y0 * dpr * s);

  if (s >= 0.7) {
    ctx.strokeStyle = "rgba(105, 185, 232, 0.08)";
    ctx.lineWidth = 1.0 / s;
    ctx.beginPath();
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * g.cols + c;
        if (w.raw.owner[i] !== WATER || hash01(i, 7) < 0.62) continue;
        const cx = g.cx(i);
        const cy = g.cy(i);
        const wv = g.R * 0.42;
        ctx.moveTo(cx - wv, cy);
        ctx.quadraticCurveTo(cx - wv * 0.35, cy - g.R * 0.14, cx, cy);
        ctx.quadraticCurveTo(cx + wv * 0.35, cy + g.R * 0.14, cx + wv, cy);
      }
    }
    ctx.stroke();
  }

  const colorCss = getCssColorsForLens(w, lens, censusYear);
  const padScale = 1.018;
  const px0 = corners[0][0] * padScale, py0 = corners[0][1] * padScale;
  const px1 = corners[1][0] * padScale, py1 = corners[1][1] * padScale;
  const px2 = corners[2][0] * padScale, py2 = corners[2][1] * padScale;
  const px3 = corners[3][0] * padScale, py3 = corners[3][1] * padScale;
  const px4 = corners[4][0] * padScale, py4 = corners[4][1] * padScale;
  const px5 = corners[5][0] * padScale, py5 = corners[5][1] * padScale;
  const buckets = new Map<string, number[]>();
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const i = r * g.cols + c;
      const col = colorCss[i];
      if (!col) continue;
      let list = buckets.get(col);
      if (!list) buckets.set(col, (list = []));
      list.push(i);
    }
  }
  for (const [col, cells] of buckets.entries()) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k];
      const cx = g.cx(i);
      const cy = g.cy(i);
      ctx.moveTo(cx + px0, cy + py0);
      ctx.lineTo(cx + px1, cy + py1);
      ctx.lineTo(cx + px2, cy + py2);
      ctx.lineTo(cx + px3, cy + py3);
      ctx.lineTo(cx + px4, cy + py4);
      ctx.lineTo(cx + px5, cy + py5);
      ctx.closePath();
    }
    ctx.fill();
  }

  if (s >= 1.25) {
    ctx.strokeStyle = "rgba(8, 16, 26, 0.22)";
    ctx.lineWidth = 0.6 / s;
    ctx.beginPath();
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * g.cols + c;
        if (w.raw.owner[i] === WATER) continue;
        const cx = g.cx(i);
        const cy = g.cy(i);
        ctx.moveTo(cx + corners[0][0], cy + corners[0][1]);
        for (let k = 1; k < 6; k++) ctx.lineTo(cx + corners[k][0], cy + corners[k][1]);
        ctx.closePath();
      }
    }
    ctx.stroke();
  }

  if (!lens && s >= 0.65) {
    const { owner, cover, relief } = w.raw;
    const R = g.R;
    const mLitBd: number[] = [], mLitFg: number[] = [], mShdBd: number[] = [], mShdFg: number[] = [];
    const foothills: number[] = [], treesDarkBd: number[] = [], treesDarkFg: number[] = [], treesHiBd: number[] = [];
    const teaArcs: number[] = [], haorSegs: number[] = [], urbanRects: number[] = [], paddySegs: number[] = [];

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * g.cols + c;
        if (owner[i] === WATER) continue;
        const isForeign = owner[i] === FOREIGN;
        const cx = g.cx(i);
        const cy = g.cy(i);
        const h1 = hash01(i, 3);
        const h2 = hash01(i, 19);

        if (relief[i] >= 2) {
          const pkH = R * (relief[i] >= 3 ? 0.62 : 0.46);
          const pkW = R * 0.46;
          (isForeign ? mLitFg : mLitBd).push(cx, cy - pkH * 0.72, cx, cy + pkH * 0.42, cx - pkW, cy + pkH * 0.42);
          (isForeign ? mShdFg : mShdBd).push(cx, cy - pkH * 0.72, cx + pkW, cy + pkH * 0.42, cx, cy + pkH * 0.42);
        } else if (relief[i] === 1 && h1 > 0.35 && !isForeign) {
          foothills.push(cx, cy + R * 0.18, R * 0.36);
        }

        const cv = cover[i];
        if (cv === 3 && h1 > 0.25) {
          const ox = (h2 - 0.5) * R * 0.25;
          const td = isForeign ? treesDarkFg : treesDarkBd;
          td.push(
            cx - R * 0.22 + ox, cy + R * 0.08, R * 0.21,
            cx + R * 0.20 + ox, cy + R * 0.05, R * 0.19,
            cx + ox, cy - R * 0.15, R * 0.22,
          );
          if (!isForeign) treesHiBd.push(cx + ox - R * 0.04, cy - R * 0.19, R * 0.13);
        } else if (cv === 6 && !isForeign) {
          teaArcs.push(cx, cy, R);
        } else if (cv === 8 && !isForeign) {
          haorSegs.push(cx - R * 0.32, cy, cx + R * 0.12, cy, cx - R * 0.12, cy + R * 0.18, cx + R * 0.32, cy + R * 0.18);
        } else if (cv === 9 && !isForeign) {
          urbanRects.push(cx, cy);
        } else if (cv === 7 && s >= 1.2 && !isForeign && h1 > 0.45) {
          paddySegs.push(cx - R * 0.35, cy - R * 0.1, cx + R * 0.32, cy - R * 0.1, cx - R * 0.1, cy - R * 0.32, cx - R * 0.1, cy + R * 0.28);
        }
      }
    }

    const fillTris = (arr: number[], col: string) => {
      if (!arr.length) return;
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 6) {
        ctx.moveTo(arr[k], arr[k + 1]);
        ctx.lineTo(arr[k + 2], arr[k + 3]);
        ctx.lineTo(arr[k + 4], arr[k + 5]);
        ctx.closePath();
      }
      ctx.fill();
    };
    const fillCircles = (arr: number[], col: string) => {
      if (!arr.length) return;
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let k = 0; k < arr.length; k += 3) {
        const x = arr[k], y = arr[k + 1], rad = arr[k + 2];
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    fillTris(mLitBd, "rgba(218, 194, 148, 0.42)");
    fillTris(mLitFg, "rgba(218, 194, 148, 0.18)");
    fillTris(mShdBd, "rgba(68, 56, 38, 0.46)");
    fillTris(mShdFg, "rgba(68, 56, 38, 0.19)");

    if (foothills.length) {
      ctx.strokeStyle = "rgba(188, 174, 122, 0.28)";
      ctx.lineWidth = 0.9 / s;
      ctx.beginPath();
      const a0 = Math.PI * 1.15, a1 = Math.PI * 1.85;
      const ca = Math.cos(a0), sa = Math.sin(a0);
      for (let k = 0; k < foothills.length; k += 3) {
        const x = foothills[k], y = foothills[k + 1], rad = foothills[k + 2];
        ctx.moveTo(x + rad * ca, y + rad * sa);
        ctx.arc(x, y, rad, a0, a1);
      }
      ctx.stroke();
    }

    fillCircles(treesDarkBd, "rgba(14, 48, 26, 0.52)");
    fillCircles(treesDarkFg, "rgba(14, 48, 26, 0.22)");
    fillCircles(treesHiBd, "rgba(74, 152, 86, 0.32)");

    if (teaArcs.length) {
      ctx.strokeStyle = "rgba(130, 198, 96, 0.32)";
      ctx.lineWidth = 0.7 / s;
      ctx.beginPath();
      const a0 = Math.PI * 1.2, a1 = Math.PI * 1.8;
      const ca = Math.cos(a0), sa = Math.sin(a0);
      for (let k = 0; k < teaArcs.length; k += 3) {
        const x = teaArcs[k], y = teaArcs[k + 1], rad = teaArcs[k + 2];
        const r1a = rad * 0.42, r2a = rad * 0.30;
        ctx.moveTo(x + r1a * ca, y + rad * 0.22 + r1a * sa);
        ctx.arc(x, y + rad * 0.22, r1a, a0, a1);
        ctx.moveTo(x + r2a * ca, y + rad * 0.05 + r2a * sa);
        ctx.arc(x, y + rad * 0.05, r2a, a0, a1);
      }
      ctx.stroke();
    }

    if (haorSegs.length) {
      ctx.strokeStyle = "rgba(110, 212, 224, 0.34)";
      ctx.lineWidth = 0.75 / s;
      strokeSegs(ctx, haorSegs);
    }

    if (urbanRects.length) {
      ctx.fillStyle = "rgba(236, 208, 142, 0.28)";
      const b = R * 0.17;
      ctx.beginPath();
      for (let k = 0; k < urbanRects.length; k += 2) {
        const cx = urbanRects[k], cy = urbanRects[k + 1];
        ctx.rect(cx - b * 1.5, cy - b * 1.2, b * 1.2, b);
        ctx.rect(cx + b * 0.2, cy - b * 1.4, b * 1.1, b * 1.3);
        ctx.rect(cx - b * 0.8, cy + b * 0.3, b * 1.7, b * 0.9);
      }
      ctx.fill();
    }

    if (paddySegs.length) {
      ctx.strokeStyle = "rgba(168, 196, 102, 0.16)";
      ctx.lineWidth = 0.55 / s;
      strokeSegs(ctx, paddySegs);
    }
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(88, 185, 228, 0.22)";
  ctx.lineWidth = 4.6 / s;
  strokePath(ctx, w.coastPath, w.coastLines);
  ctx.strokeStyle = "rgba(218, 232, 210, 0.34)";
  ctx.lineWidth = 1.4 / s;
  strokePath(ctx, w.coastPath, w.coastLines);
  ctx.strokeStyle = "rgba(110, 185, 220, 0.15)";
  ctx.lineWidth = 2.0 / s;
  strokePath(ctx, w.foreignCoastPath, w.foreignCoast);

  for (const rv of w.raw.rivers || []) {
    if (!rv.pts || rv.pts.length < 2) continue;
    const baseW = (rv.width * 1.18 + 0.55) / Math.max(0.75, Math.pow(s, 0.42));
    ctx.beginPath();
    ctx.moveTo(rv.pts[0][0], rv.pts[0][1]);
    for (let k = 1; k < rv.pts.length; k++) ctx.lineTo(rv.pts[k][0], rv.pts[k][1]);
    ctx.strokeStyle = "rgba(10, 34, 58, 0.55)";
    ctx.lineWidth = baseW * 1.45;
    ctx.stroke();
    ctx.strokeStyle = "rgba(38, 138, 204, 0.88)";
    ctx.lineWidth = baseW;
    ctx.stroke();
    ctx.strokeStyle = "rgba(135, 212, 248, 0.38)";
    ctx.lineWidth = Math.max(0.4 / s, baseW * 0.32);
    ctx.stroke();
  }

  for (const [sIdx, segs] of w.bands.entries()) {
    ctx.fillStyle = css(w.stateRgb[sIdx], lens ? 0.16 : 0.32);
    const bp = w.bandPaths?.get(sIdx);
    if (bp) {
      ctx.fill(bp);
    } else {
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 8) {
        ctx.moveTo(segs[i], segs[i + 1]);
        ctx.lineTo(segs[i + 2], segs[i + 3]);
        ctx.lineTo(segs[i + 6], segs[i + 7]);
        ctx.lineTo(segs[i + 4], segs[i + 5]);
        ctx.closePath();
      }
      ctx.fill();
    }
  }

  if (s >= 1.85 && w.upazilaLines?.length) {
    ctx.save();
    ctx.strokeStyle = "rgba(239, 228, 198, 0.14)";
    ctx.lineWidth = 0.55 / s;
    strokePath(ctx, w.upazilaPath, w.upazilaLines);
    ctx.restore();
  }

  if (s >= 1.1 && w.districtLines.length) {
    ctx.save();
    ctx.setLineDash([2.4 / s, 2.4 / s]);
    ctx.strokeStyle = "rgba(239, 228, 198, 0.24)";
    ctx.lineWidth = 0.85 / s;
    strokePath(ctx, w.districtPath, w.districtLines);
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(239, 228, 198, 0.52)";
  ctx.lineWidth = 1.3 / s;
  strokePath(ctx, w.statePath, w.stateLines);

  ctx.strokeStyle = "rgba(236, 208, 142, 0.88)";
  ctx.lineWidth = 2.1 / s;
  strokePath(ctx, w.nationPath, w.nationLines);

  if (!lens && s >= 0.95) {
    for (const c of w.cities) {
      if (c.x < x0 - 20 || c.x > x1 + 20 || c.y < y0 - 20 || c.y > y1 + 20) continue;
      if (c.cell < 0) continue;
      drawCityTile(ctx, c, g.cx(c.cell), g.cy(c.cell), g.R, { s, stateRgb: w.stateRgb[c.stateIdx] });
    }
  }

  const ordered = [...layers].sort((a, b) => (a.z ?? 60) - (b.z ?? 60));
  for (const l of ordered) {
    if (!layerActive(l)) continue;
    try {
      l.draw(ctx, vp, w, app);
    } catch (err) {
      layerError(l, "draw", err);
    }
  }

  hits.resources = [];
  if (showResources && w.resources?.items) {
    const typeMap = new Map(w.resources.types.map((t) => [t.id, t]));
    const radiusPx = s >= 2.2 ? 9.5 : s >= 1.2 ? 8 : 6.5;
    for (const item of w.resources.items) {
      if (item.x < x0 - 15 || item.x > x1 + 15 || item.y < y0 - 15 || item.y > y1 + 15) continue;
      if (resourceFilter?.types && !resourceFilter.types.has(item.type)) continue;
      const t = typeMap.get(item.type);
      const rWorld = radiusPx / s;

      ctx.fillStyle = "rgba(10, 17, 26, 0.90)";
      ctx.strokeStyle = t?.color || "#ecd08e";
      ctx.lineWidth = 1.4 / s;
      ctx.beginPath();
      ctx.arc(item.x, item.y, rWorld, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const vecId = RES_VEC[item.type] || "gas";
      drawVectorIcon(ctx, vecId, item.x, item.y, rWorld * 1.32, t?.color || "#ecd08e");

      hits.resources.push({ item, x: item.x, y: item.y, r: rWorld });
    }
  }

  if (w.stateCenters && s >= 0.55 && s <= 2.4) {
    const alpha = s < 1.3 ? 0.34 : 0.22;
    const fontSize = Math.max(9, Math.min(18, 12.5)) / s;
    ctx.save();
    ctx.font = `700 ${fontSize}px "Palatino Linotype", Palatino, Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const sc of w.stateCenters) {
      if (sc.x < x0 - 80 || sc.x > x1 + 80 || sc.y < y0 - 60 || sc.y > y1 + 60) continue;
      const txt = sc.name.toUpperCase().split("").join(" ");
      ctx.fillStyle = `rgba(10, 18, 28, ${alpha * 0.9})`;
      ctx.fillText(txt, sc.x + 1 / s, sc.y + 1 / s);
      ctx.fillStyle = `rgba(239, 228, 198, ${alpha})`;
      ctx.fillText(txt, sc.x, sc.y);
    }
    ctx.restore();
  }
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  cam: CameraView,
  w: PreparedWorld,
  state: AppState,
): void {
  const g = w.grid;
  const s = cam.scale;

  if (state.floodLevelM > 0) {
    const fl = getFloodOverlayData(w, state.floodLevelM);
    if (fl) {
      ctx.save();
      ctx.fillStyle = "rgba(24, 146, 232, 0.56)";
      ctx.strokeStyle = "rgba(130, 224, 255, 0.65)";
      ctx.lineWidth = 0.8 / s;
      if (fl.path) {
        ctx.fill(fl.path);
        ctx.stroke(fl.path);
      } else {
        ctx.beginPath();
        for (const i of fl.cells) {
          const cx = g.cx(i);
          const cy = g.cy(i);
          ctx.moveTo(cx + g.corners[0][0], cy + g.corners[0][1]);
          for (let k = 1; k < 6; k++) ctx.lineTo(cx + g.corners[k][0], cy + g.corners[k][1]);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawCityViewOverlay(ctx, cam, w, state);

  if (state.hoverCell >= 0 && w.raw.owner[state.hoverCell] >= 0) {
    if (s >= 1.85) {
      const hui = w.raw.upazila?.[state.hoverCell] ?? -1;
      const uSegs = hui >= 0 ? w.upazilaBorderSegs?.get(hui) : null;
      const uPath = hui >= 0 ? w.upazilaBorderPaths?.get(hui) : null;
      if (uPath || uSegs?.length) {
        ctx.strokeStyle = "rgba(111, 212, 232, 0.45)";
        ctx.lineWidth = 1.25 / s;
        strokePath(ctx, uPath, uSegs);
      }
    }
    const cx = g.cx(state.hoverCell);
    const cy = g.cy(state.hoverCell);
    ctx.strokeStyle = "rgba(236, 208, 142, 0.85)";
    ctx.lineWidth = 2.0 / s;
    ctx.beginPath();
    ctx.moveTo(cx + g.corners[0][0], cy + g.corners[0][1]);
    for (let k = 1; k < 6; k++) ctx.lineTo(cx + g.corners[k][0], cy + g.corners[k][1]);
    ctx.closePath();
    ctx.stroke();
  }

  if (state.selectedCity) {
    const segs = w.districtBorderSegs?.get(state.selectedCity.name);
    const dPath = w.districtBorderPaths?.get(state.selectedCity.name);
    if (dPath || (segs && segs.length)) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(236, 208, 142, 0.35)";
      ctx.lineWidth = 5.5 / s;
      strokePath(ctx, dPath, segs);
      ctx.strokeStyle = "rgba(248, 224, 152, 0.96)";
      ctx.lineWidth = 2.2 / s;
      strokePath(ctx, dPath, segs);
      ctx.restore();
    }
    if (state.selectedUpazila != null) {
      const uSegs = w.upazilaBorderSegs?.get(state.selectedUpazila);
      const uPath = w.upazilaBorderPaths?.get(state.selectedUpazila);
      if (uPath || uSegs?.length) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(105, 214, 232, 0.92)";
        ctx.lineWidth = 1.85 / s;
        strokePath(ctx, uPath, uSegs);
        ctx.restore();
      }
    }
  } else if (state.selectedState != null) {
    const segs = w.bands.get(state.selectedState);
    if (segs) {
      const pulse = 0.55 + 0.35 * Math.sin(performance.now() * 0.005);
      ctx.strokeStyle = `rgba(236, 208, 142, ${pulse})`;
      ctx.lineWidth = 3.2 / s;
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 8) {
        ctx.moveTo(segs[i], segs[i + 1]);
        ctx.lineTo(segs[i + 2], segs[i + 3]);
      }
      ctx.stroke();
    }
  }

  if (state.ruler?.a) {
    const [ax, ay] = state.ruler.a;
    ctx.save();
    if (state.ruler.b) {
      const [bx, by] = state.ruler.b;
      ctx.strokeStyle = "rgba(10, 18, 28, 0.7)";
      ctx.lineWidth = 4.2 / s;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.setLineDash([6 / s, 4 / s]);
      ctx.strokeStyle = "#f8e098";
      ctx.lineWidth = 2.0 / s;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.setLineDash([]);
      const pts: [number, number, string][] = [[ax, ay, "A"], [bx, by, "B"]];
      for (const [px, py, ch] of pts) {
        ctx.fillStyle = "#0b1826";
        ctx.strokeStyle = "#f8e098";
        ctx.lineWidth = 1.6 / s;
        ctx.beginPath(); ctx.arc(px, py, 7 / s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f8e098";
        ctx.font = `700 ${9 / s}px sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(ch, px, py);
      }
    } else {
      ctx.fillStyle = "#0b1826";
      ctx.strokeStyle = "#f8e098";
      ctx.lineWidth = 1.6 / s;
      ctx.beginPath(); ctx.arc(ax, ay, 7 / s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#f8e098";
      ctx.font = `700 ${9 / s}px sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("A", ax, ay);
    }
    ctx.restore();
  }
}
