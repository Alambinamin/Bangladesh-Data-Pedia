// Crisp vector SVG & Canvas icon set for BD-Pedia (yields, energy, transport, specializations, military).

interface ShapeDef {
  d: string;
  stroke?: boolean;
  fill?: boolean;
}

const PATHS: Record<string, ShapeDef[]> = {
  "y-food": [
    { d: "M12 21V8M12 10c-3 0-5-2.2-5-5 3 0 5 2 5 5zm0 4c3 0 5-2.2 5-5-3 0-5 2-5 5zm0 4c-3 0-5-2.2-5-5 3 0 5 2 5 5z", stroke: true },
  ],
  "y-prod": [
    { d: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.5 4.8v-2.6l-2.1-.5a6.6 6.6 0 0 0-.6-1.5l1.2-1.8-1.8-1.8-1.8 1.2a6.6 6.6 0 0 0-1.5-.6L13.3 3.5h-2.6l-.5 2.1a6.6 6.6 0 0 0-1.5.6L6.9 5 5.1 6.8l1.2 1.8a6.6 6.6 0 0 0-.6 1.5l-2.2.6v2.6l2.1.5a6.6 6.6 0 0 0 .6 1.5L5 17.1l1.8 1.8 1.8-1.2a6.6 6.6 0 0 0 1.5.6l.6 2.2h2.6l.5-2.1a6.6 6.6 0 0 0 1.5-.6l1.8 1.2 1.8-1.8-1.2-1.8a6.6 6.6 0 0 0 .6-1.5l2.2-.6z", stroke: true },
  ],
  "y-gold": [
    { d: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v10m-2.8-7.5c0-1.1 1.2-2 2.8-2s2.8.8 2.8 1.9c0 1.2-1.2 1.8-2.8 2.1-1.6.3-2.8.9-2.8 2.2 0 1.1 1.2 1.9 2.8 1.9s2.8-.8 2.8-2", stroke: true },
  ],
  "y-sci": [
    { d: "M9 3h6m-4 0v5.5L6.2 18.2A2 2 0 0 0 8 21h8a2 2 0 0 0 1.8-2.8L13 8.5V3", stroke: true },
    { d: "M7.8 15h8.4", stroke: true },
  ],
  "y-cul": [
    { d: "M5 5h6v6a3 3 0 0 1-6 0V5zm8 3h6v6a3 3 0 0 1-6 0V8zM7.5 8h.1m2 0h.1m-2.5 2.4c.5.5 1.3.5 1.8 0", stroke: true },
  ],
  port: [
    { d: "M12 4v14m-4-11h8M6 13a6 6 0 0 0 12 0m-6-9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z", stroke: true },
  ],
  airport: [
    { d: "M12 3l1.5 6 6.5 3v2l-6.5-1.5V17l2.5 2v1.5L12 19.5 8 20.5V19l2.5-2v-4.5L4 14v-2l6.5-3L12 3z", fill: true },
  ],
  epz: [
    { d: "M4 20V10l5 3V10l5 3V7h6v13H4zm4-4h2m4 0h2", stroke: true },
  ],
  bridge: [
    { d: "M3 16h18M5 16c1.5-5 4-7 7-7s5.5 2 7 7M8 10v6m4-7v7m4-6v6", stroke: true },
  ],
  fort: [
    { d: "M5 20V8h2V6h3v2h4V6h3v2h2v12H5zm5 0v-5h4v5", stroke: true },
  ],
  wonder: [
    { d: "M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6.1-5.4-3-5.4 3 1.2-6.1-4.5-4.2 6.1-.8L12 3z", fill: true },
  ],
  nuclear: [
    { d: "M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", fill: true },
    { d: "M12 4a8 8 0 0 1 6.9 4l-3.4 2A4 4 0 0 0 12 8V4zm-6.9 4A8 8 0 0 1 12 4v4a4 4 0 0 0-3.5 2L5.1 8zm6.9 12a8 8 0 0 1-6.9-4l3.4-2a4 4 0 0 0 7 0l3.4 2a8 8 0 0 1-6.9 4z", fill: true },
  ],
  gas: [
    { d: "M12 3c2.5 3.5 5 6.2 5 9.5a5 5 0 1 1-10 0c0-3.3 2.5-6 5-9.5zm0 8a2 2 0 0 0-2 2.2c0 1.2.9 2.3 2 2.3s2-1.1 2-2.3c0-.9-.7-1.7-2-2.2z", fill: true },
  ],
  solar: [
    { d: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0-4v2m0 14v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M3 12h2m14 0h2M4.9 19.1l1.4-1.4m11.4-11.4l1.4-1.4", stroke: true },
  ],
  hydro: [
    { d: "M12 3.5c3.2 4.5 5.5 7.4 5.5 10.5a5.5 5.5 0 1 1-11 0c0-3.1 2.3-6 5.5-10.5z", fill: true },
  ],
  coal: [
    { d: "M5 17l3-8 5-2 6 4-2 7-7 2-5-3z", fill: true },
  ],
  shield: [
    { d: "M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z", stroke: true },
  ],
  landport: [
    { d: "M4 17V7h10v10M14 10h4l2 3v4h-6M7 17a1.5 1.5 0 1 0 3 0M16 17a1.5 1.5 0 1 0 3 0", stroke: true },
  ],
  campus: [
    { d: "M2 10l10-5 10 5-10 5-10-5zm4 2.5V17c0 1.8 2.7 3 6 3s6-1.2 6-3v-4.5", stroke: true },
  ],
  compass: [
    { d: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3.5 5.5l-2 5-5 2 2-5 5-2z", stroke: true },
  ],
};

const P2D_CACHE = new Map<string, { p: Path2D; fill: boolean }[]>();

export function hasIcon(id: string): boolean {
  return !!PATHS[id];
}

export function svgIcon(id: string, { size = 15, color = "currentColor", title = "" } = {}): string {
  const shapes = PATHS[id];
  if (!shapes) return "";
  const body = shapes.map((s) =>
    s.fill
      ? `<path d="${s.d}" fill="${color}"/>`
      : `<path d="${s.d}" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`,
  ).join("");
  const aria = title ? `role="img" aria-label="${title}"` : `aria-hidden="true"`;
  return `<svg class="civ-ic" width="${size}" height="${size}" viewBox="0 0 24 24" ${aria}>${body}</svg>`;
}

export function drawVectorIcon(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  sizePx: number,
  color = "#efe4c6",
): boolean {
  const shapes = PATHS[id];
  if (!shapes) return false;
  let cached = P2D_CACHE.get(id);
  if (!cached) {
    cached = shapes.map((s) => ({ p: new Path2D(s.d), fill: !!s.fill }));
    P2D_CACHE.set(id, cached);
  }
  ctx.save();
  ctx.translate(x - sizePx / 2, y - sizePx / 2);
  ctx.scale(sizePx / 24, sizePx / 24);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.0;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const item of cached) {
    if (item.fill) ctx.fill(item.p);
    else ctx.stroke(item.p);
  }
  ctx.restore();
  return true;
}
