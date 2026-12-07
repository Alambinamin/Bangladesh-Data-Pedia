// On-map City View overlay: per-hex population yields inside the selected district
// and schematic District Specialization Plaques around the city core.
import { drawVectorIcon } from "../icons";
import type { AppState, CameraView, PreparedWorld } from "../types";

const SPEC_META: Record<string, { label: string; icon: string; color: string }> = {
  "Industrial / RMG": { label: "RMG Zone", icon: "y-prod", color: "#d9823b" },
  "Campus & Tech": { label: "Campus", icon: "campus", color: "#4fa3e0" },
  Seaport: { label: "Harbor", icon: "port", color: "#5ec4f2" },
  "Gas Basin": { label: "Gas Basin", icon: "gas", color: "#06d6a0" },
  Granary: { label: "Granary", icon: "y-food", color: "#7fbf3f" },
  "Heritage & Eco": { label: "Heritage", icon: "wonder", color: "#b07ce0" },
  "Agri & Trade": { label: "Bazaar", icon: "y-gold", color: "#f2c94c" },
};

function fmtMini(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(Math.round(n));
}

export function drawCityViewOverlay(
  ctx: CanvasRenderingContext2D,
  cam: CameraView,
  w: PreparedWorld,
  state: AppState,
): void {
  const c = state.selectedCity;
  if (!c) return;
  const g = w.grid;
  const s = cam.scale;
  const dNames = w.raw.districtNames || [];
  const dIdx = dNames.indexOf(c.name);
  if (dIdx < 0) return;

  const yr = state.censusYear || 2022;
  const popTot = yr === 1991 ? (c.pop1991 || c.pop) : yr === 2001 ? (c.pop2001 || c.pop) : yr === 2011 ? (c.pop2011 || c.pop) : c.pop;

  if (s >= 1.65) {
    const rawCells = w.cellsByDistrict?.get(dIdx) || [];
    const distCells: { i: number; d: number }[] = [];
    let sumDens = 0;
    const densArr = w.raw.lenses?.density;
    for (let k = 0; k < rawCells.length; k++) {
      const i = rawCells[k];
      const d = densArr?.[i] || c.density;
      distCells.push({ i, d });
      sumDens += d;
    }
    const v = cam.view();
    ctx.save();
    ctx.font = `600 ${Math.max(7.5, 9.5) / s}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const item of distCells) {
      if (item.i === c.cell) continue;
      const wx = g.cx(item.i);
      const wy = g.cy(item.i);
      if (wx < v.x0 - 15 || wx > v.x1 + 15 || wy < v.y0 - 15 || wy > v.y1 + 15) continue;
      const hexPop = (item.d / Math.max(1, sumDens)) * popTot;
      ctx.fillStyle = "rgba(8, 15, 24, 0.72)";
      const pw = 22 / s;
      const ph = 11 / s;
      ctx.beginPath();
      ctx.roundRect(wx - pw / 2, wy + g.R * 0.25, pw, ph, 2.5 / s);
      ctx.fill();
      ctx.fillStyle = "#efe4c6";
      ctx.fillText(fmtMini(hexPop), wx, wy + g.R * 0.25 + ph / 2);
    }
    ctx.restore();
  }

  const specs = (c.districts || []).slice(0, 6);
  const dirs = [1, 3, 5, 0, 2, 4];
  if (specs.length && c.cell >= 0 && s >= 1.35) {
    ctx.save();
    const rPlaque = Math.min(g.R * 0.44, 11 / s);
    specs.forEach((sp, k) => {
      const meta = SPEC_META[sp] || SPEC_META["Agri & Trade"];
      const nb = g.neighbour(c.cell, dirs[k % 6]);
      const tx = nb >= 0 ? g.cx(nb) : c.x + Math.cos(k * 1.3) * g.R * 1.6;
      const ty = nb >= 0 ? g.cy(nb) : c.y + Math.sin(k * 1.3) * g.R * 1.6;

      ctx.fillStyle = "rgba(12, 20, 30, 0.92)";
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 1.4 / s;
      ctx.beginPath();
      ctx.arc(tx, ty, rPlaque, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawVectorIcon(ctx, meta.icon, tx, ty, rPlaque * 1.25, meta.color);

      if (s >= 2.1) {
        ctx.font = `700 ${8.5 / s}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#f8e098";
        ctx.fillText(meta.label, tx, ty + rPlaque + 7 / s);
      }
    });
    ctx.restore();
  }
}
