// Offscreen 1600x900 branded PNG snapshot renderer for BD-Pedia.
import { Camera } from "../camera";
import { drawStatic, drawOverlay, OCEAN_BG } from "./map";
import { drawBanners } from "./banners";
import { getFloodOverlayData } from "../world";
import { locName, t } from "../i18n";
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

  // Render active data-lens color legend and/or Flood Simulator impact card onto the exported PNG
  const l = state.lens;
  const flImpact = state.floodLevelM > 0 ? getFloodOverlayData(w, state.floodLevelM) : null;
  if (l || flImpact) {
    const cardX = 22;
    const cardW = flImpact && l ? 520 : flImpact ? 360 : 310;
    const cardH = flImpact && l ? 88 : 66;
    const cardY = H - FOOTER_H - cardH - 16;

    ctx.save();
    ctx.fillStyle = "rgba(12, 20, 30, 0.93)";
    ctx.strokeStyle = "rgba(201, 164, 92, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 6);
    ctx.fill();
    ctx.stroke();

    let curY = cardY + 18;
    if (l) {
      ctx.font = "700 13px -apple-system, 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#ecd08e";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const title = `${lensLabel || l.label}${l.id === "density" ? ` (${state.censusYear})` : ""} · ${l.unit}`;
      ctx.fillText(title, cardX + 14, curY);

      const barX = cardX + 14;
      const barY = curY + 12;
      const barW = cardW - 28;
      const barH = 11;
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      const cols = l.colors;
      cols.forEach((col, idx) => grad.addColorStop(cols.length > 1 ? idx / (cols.length - 1) : 0, col));
      ctx.fillStyle = grad;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 3);
      ctx.fill();
      ctx.stroke();

      const first = l.stops[0];
      const mid = l.stops[Math.floor(l.stops.length / 2)];
      const last = l.stops[l.stops.length - 1];
      ctx.font = "600 11px -apple-system, 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#b9ab88";
      ctx.textAlign = "left";
      ctx.fillText(String(first), barX, barY + barH + 10);
      ctx.textAlign = "center";
      ctx.fillText(String(mid), barX + barW / 2, barY + barH + 10);
      ctx.textAlign = "right";
      ctx.fillText(`${last}+`, barX + barW, barY + barH + 10);
      curY = barY + barH + 26;
    }

    if (flImpact) {
      ctx.font = "700 12.5px -apple-system, 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#90e0ef";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const flTxt = `🌊 ${t("floodSimLabel")} +${state.floodLevelM}m: ${flImpact.landPct.toFixed(1)}% ${t("floodLand")} · ~${flImpact.popM.toFixed(1)}M ${t("floodPop")} · ${flImpact.cropPct.toFixed(0)}% ${t("floodCrop")}`;
      ctx.fillText(flTxt, cardX + 14, l ? curY : cardY + cardH / 2);
    }
    ctx.restore();
  }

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
