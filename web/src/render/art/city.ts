// Procedural Civ-style city hex art: pseudo-isometric street blocks, skylines by city tier, and domed capitals.
import { css } from "../../color";
import { hash01 } from "../../hex";
import type { City, RGB } from "../../types";

export function cityClass(pop: number): { id: string; towers: number; h: number } {
  if (pop >= 8_000_000) return { id: "megalopolis", towers: 8, h: 0.95 };
  if (pop >= 3_500_000) return { id: "metropolis", towers: 6, h: 0.72 };
  if (pop >= 2_200_000) return { id: "city", towers: 4, h: 0.54 };
  if (pop >= 1_200_000) return { id: "town", towers: 3, h: 0.40 };
  return { id: "village", towers: 2, h: 0.28 };
}

export function drawCityTile(
  ctx: CanvasRenderingContext2D,
  city: City,
  cx: number,
  cy: number,
  R: number,
  { s, stateRgb }: { s: number; stateRgb?: RGB },
): void {
  if (s < 0.95) return;
  const cls = cityClass(city.pop || 0);
  const accent = stateRgb ? css(stateRgb, 0.85) : "#c9a45c";
  const count = cls.towers;

  ctx.save();
  ctx.fillStyle = "rgba(28, 34, 42, 0.68)";
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = css(stateRgb || [201, 164, 92], 0.52);
  ctx.lineWidth = 0.8 / s;
  ctx.stroke();

  const seed = city.cell || 17;
  for (let b = 0; b < count; b++) {
    const ang = (b / count) * Math.PI * 2 + hash01(seed, b * 3 + 1) * 0.45;
    const dist = (b === 0 && count >= 4 ? 0.08 : 0.24 + hash01(seed, b * 5 + 2) * 0.16) * R;
    const bx = cx + Math.cos(ang) * dist;
    const by = cy + Math.sin(ang) * dist * 0.78;
    const bw = R * (b === 0 ? 0.20 : 0.14);
    const bh = R * cls.h * (b === 0 ? 0.62 : 0.34 + 0.3 * hash01(seed, b * 7));

    ctx.fillStyle = b === 0 && city.capital ? "#6c7a89" : "#4b5968";
    ctx.fillRect(bx - bw / 2, by - bh, bw, bh);
    ctx.fillStyle = b === 0 ? accent : "#d5c7a1";
    ctx.fillRect(bx - bw / 2, by - bh, bw, Math.max(0.35 / s, bw * 0.28));
  }

  if (city.nationalCapital || city.capital) {
    ctx.fillStyle = city.nationalCapital ? "#f42a41" : "#ecd08e";
    ctx.beginPath();
    ctx.arc(cx, cy - R * cls.h * 0.66, R * (city.nationalCapital ? 0.14 : 0.10), Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();
}
