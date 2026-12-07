// Offscreen 1600x900 branded PNG snapshot renderer for BD-Pedia.
import { Camera } from "../camera";
import { drawStatic, drawOverlay, OCEAN_BG } from "./map";
import { drawBanners } from "./banners";
import { locName } from "../i18n";
import type { AppState, CameraView, PreparedWorld, StaticLayer, Viewport } from "../types";

export function renderSnapshotDataUrl(
  srcCam: CameraView,
  w: PreparedWorld,
  state: AppState,
  staticLayers: StaticLayer[],
  lensLabel?: string,
): string {
  const W = 1600;
  const H = 900;
  const HEADER_H = 54;
  const FOOTER_H = 38;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;

  const snapCam = new Camera(srcCam.worldW, srcCam.worldH);
  snapCam.setViewport(W, H - HEADER_H - FOOTER_H);
  snapCam.centerOn(srcCam.x, srcCam.y, srcCam.scale * (W / Math.max(400, srcCam.w)) * 0.92);

  const v = snapCam.view();
  const vp: Viewport = {
    x0: v.x0, y0: v.y0, x1: v.x1, y1: v.y1,
    s: snapCam.scale, dpr: 1, cssW: W, cssH: H - HEADER_H - FOOTER_H,
  };

  ctx.fillStyle = OCEAN_BG;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(0, HEADER_H);
  drawStatic(ctx, vp, w, {
    lens: state.lens,
    censusYear: state.censusYear,
    showResources: state.showResources,
    resourceFilter: state.resourceFilter,
    hits: {},
    layers: staticLayers,
  });
  ctx.setTransform(snapCam.scale, 0, 0, snapCam.scale, W / 2 - snapCam.x * snapCam.scale, HEADER_H + (H - HEADER_H - FOOTER_H) / 2 - snapCam.y * snapCam.scale);
  drawOverlay(ctx, snapCam, w, state);
  ctx.setTransform(1, 0, 0, 1, 0, HEADER_H);
  drawBanners(ctx, snapCam, w, state);
  ctx.restore();

  ctx.fillStyle = "rgba(11, 18, 27, 0.96)";
  ctx.fillRect(0, 0, W, HEADER_H);
  ctx.strokeStyle = "rgba(201, 164, 92, 0.65)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, HEADER_H); ctx.lineTo(W, HEADER_H); ctx.stroke();

  ctx.font = '700 22px "Palatino Linotype", Palatino, Georgia, serif';
  ctx.fillStyle = "#ecd08e";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("● BD-Pedia — Bangladesh Data-Pedia", 22, HEADER_H / 2);

  ctx.font = "600 15px -apple-system, 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#efe4c6";
  ctx.textAlign = "right";
  const rightLbl = `${lensLabel || "Physical Terrain & Divisions"}${state.lens?.id === "density" ? ` (${state.censusYear})` : ""}${state.selectedCity ? ` · ${locName(state.selectedCity)}` : ""}`;
  ctx.fillText(rightLbl, W - 22, HEADER_H / 2);

  ctx.fillStyle = "rgba(11, 18, 27, 0.96)";
  ctx.fillRect(0, H - FOOTER_H, W, FOOTER_H);
  ctx.beginPath(); ctx.moveTo(0, H - FOOTER_H); ctx.lineTo(W, H - FOOTER_H); ctx.stroke();
  ctx.font = "500 13px -apple-system, 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#b9ab88";
  ctx.textAlign = "left";
  ctx.fillText("Sources: BBS Census 1991–2022 · LFS 2022–24 · HIES 2022 · World Bank 2025 · Sentinel-2 10m · HDX · WRI · NOAA", 22, H - FOOTER_H / 2);
  ctx.textAlign = "right";
  ctx.fillStyle = "#c9a45c";
  ctx.fillText("BD-Pedia · Developed By Nurul Alam Reaz", W - 22, H - FOOTER_H / 2);

  return cv.toDataURL("image/png");
}
