// Highlighting and z-ordered extensible overlays.
import type { AppBus, AppState, CameraView, OverlayLayer, PreparedWorld } from "../types";

export function drawHighlight(
  ctx: CanvasRenderingContext2D,
  cam: CameraView,
  _w: PreparedWorld,
  state: AppState,
): void {
  const hl = state.highlight;
  if (!hl) return;
  const s = cam.scale;
  if (hl.cities) {
    for (const c of hl.cities) {
      ctx.strokeStyle = hl.color || "#ecd08e";
      ctx.lineWidth = 2.4 / s;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 10 / s, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawOverlays(
  ctx: CanvasRenderingContext2D,
  cam: CameraView,
  overlays: OverlayLayer[],
  app: AppBus,
  opts: { zMin?: number; zMax?: number } = {},
): void {
  const { zMin = -Infinity, zMax = Infinity } = opts;
  for (const o of overlays) {
    const z = o.z ?? 50;
    if (z < zMin || z >= zMax) continue;
    if (typeof o.visible === "function" && o.visible() === false) continue;
    try {
      o.draw(ctx, cam, app);
    } catch (err) {
      console.warn(`overlay ${o.id} error:`, err);
    }
  }
}
