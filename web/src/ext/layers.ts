// Static map layers: Roads & Railroads, Protected Reserve / Range Hatching, Infrastructure (Ports, Land Ports, EPZs, Bridges, Campuses),
// Military Forts, Wonders, Trade Corridors, Cyclones, plus line hit-testing for hover tooltips.
import { t } from "../i18n";
import { drawVectorIcon } from "../icons";
import type {
  CycloneTrack,
  InfraItem,
  MilitaryItem,
  PolylineItem,
  ProtectedZone,
  StaticLayer,
  TradeRoute,
  Viewport,
  WonderItem,
} from "../types";

export type LayerKey = "roads" | "rail" | "infra" | "military" | "wonders" | "trade" | "cyclones";

export const DEFAULT_LAYERS: readonly LayerKey[] = ["infra", "wonders"];
const ALL_LAYER_KEYS: readonly LayerKey[] = ["roads", "rail", "infra", "military", "wonders", "trade", "cyclones"];

function prepBounds(lines: PolylineItem[] | null | undefined): void {
  if (!lines) return;
  for (const item of lines) {
    const pts = item.pts;
    if (!pts || pts.length < 2 || item.box) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0], y = pts[i][1];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    item.box = [x0, y0, x1, y1];
  }
}

function drawPolylines(ctx: CanvasRenderingContext2D, lines: PolylineItem[] | null | undefined, vp: Viewport): void {
  if (!lines?.length) return;
  ctx.beginPath();
  for (let k = 0; k < lines.length; k++) {
    const item = lines[k];
    const pts = item.pts;
    if (!pts || pts.length < 2) continue;
    const b = item.box;
    if (b && vp && (b[2] < vp.x0 || b[0] > vp.x1 || b[3] < vp.y0 || b[1] > vp.y1)) continue;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();
}

function distToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const u = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + u * dx), py - (y1 + u * dy));
}

export interface LayersManagerOptions {
  infra?: InfraItem[] | null;
  wonders?: WonderItem[] | null;
  trade?: TradeRoute[] | null;
  cyclones?: CycloneTrack[] | null;
  roads?: PolylineItem[] | null;
  rail?: PolylineItem[] | null;
  military?: MilitaryItem[] | null;
  protectedZones?: ProtectedZone[] | null;
  onChange: () => void;
  onOpen?: () => void;
}

export interface LayersManager {
  staticLayers: StaticLayer[];
  refresh: () => void;
  prepData: () => void;
  hitLine: (wx: number, wy: number, s: number) => { kind: string; title: string; note: string } | null;
  isVisible: (id: LayerKey) => boolean;
  showLayer: (id: LayerKey) => void;
  getActiveKeys: () => LayerKey[];
  setActiveKeys: (keys: readonly LayerKey[], notify?: boolean) => void;
  isDefaultLayers: () => boolean;
  toggleAll: () => boolean;
  closePop: () => void;
}

export function createLayersManager(opts: LayersManagerOptions): LayersManager {
  const { onChange, onOpen } = opts;
  function prepData(): void {
    prepBounds(opts.roads);
    prepBounds(opts.rail);
  }
  prepData();
  const btn = document.getElementById("btn-layers")!;
  const pop = document.getElementById("layers-pop")!;

  const toggles: Record<LayerKey, boolean> = {
    roads: false,
    rail: false,
    infra: true,
    military: false,
    wonders: true,
    trade: false,
    cyclones: false,
  };

  const PRESETS: Record<string, readonly LayerKey[]> = {
    clean: DEFAULT_LAYERS,
    transport: ["roads", "rail", "infra", "trade"],
    climate: ["cyclones", "infra"],
    all: ALL_LAYER_KEYS,
  };

  function matchesSet(keys: readonly LayerKey[]): boolean {
    const set = new Set(keys);
    return ALL_LAYER_KEYS.every((k) => toggles[k] === set.has(k));
  }

  function applyKeys(keys: readonly LayerKey[], notify = true): void {
    const set = new Set(keys);
    for (const k of ALL_LAYER_KEYS) toggles[k] = set.has(k);
    renderPop();
    if (notify) onChange();
  }

  function renderPop(): void {
    const pBtn = (id: string, lbl: string) =>
      `<button type="button" class="layer-preset${matchesSet(PRESETS[id]) ? " active" : ""}" data-preset="${id}">${lbl}</button>`;
    pop.innerHTML = `
      <div style="font-family:var(--serif);color:var(--gold-bright);font-weight:700;margin-bottom:6px;">${t("strategicLayers")}</div>
      <div class="layer-presets" role="group" aria-label="Layer presets">
        ${pBtn("clean", t("presetClean"))}
        ${pBtn("transport", t("presetTransport"))}
        ${pBtn("climate", t("presetClimate"))}
        ${pBtn("all", t("presetAll"))}
      </div>
      <div class="layer-row"><label><input type="checkbox" data-k="roads" ${toggles.roads ? "checked" : ""}> ${t("layerRoads")}</label></div>
      <div class="layer-row"><label><input type="checkbox" data-k="rail" ${toggles.rail ? "checked" : ""}> ${t("layerRail")}</label></div>
      <div class="layer-row"><label><input type="checkbox" data-k="infra" ${toggles.infra ? "checked" : ""}> ${t("layerInfra")}</label></div>
      <div class="layer-row"><label><input type="checkbox" data-k="military" ${toggles.military ? "checked" : ""}> ${t("layerMilitary")}</label></div>
      <div class="layer-row"><label><input type="checkbox" data-k="wonders" ${toggles.wonders ? "checked" : ""}> ${t("layerWonders")}</label></div>
      <div class="layer-row"><label><input type="checkbox" data-k="trade" ${toggles.trade ? "checked" : ""}> ${t("layerTrade")}</label></div>
      <div class="layer-row"><label><input type="checkbox" data-k="cyclones" ${toggles.cyclones ? "checked" : ""}> ${t("layerCyclones")}</label></div>
    `;
    pop.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((b) => {
      b.addEventListener("click", () => {
        const p = b.dataset.preset;
        if (p && PRESETS[p]) applyKeys(PRESETS[p], true);
      });
    });
    pop.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const k = cb.dataset.k as LayerKey | undefined;
        if (k && k in toggles) {
          toggles[k] = cb.checked;
          renderPop();
          onChange();
        }
      });
    });
  }

  function togglePop(force?: boolean): void {
    const open = force !== undefined ? force : pop.hidden;
    if (open) onOpen?.();
    pop.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  }

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePop();
  });

  document.addEventListener("click", (e) => {
    const target = e.target as Node | null;
    if (!pop.hidden && target && !pop.contains(target) && target !== btn) togglePop(false);
  });

  renderPop();

  function drawHatchZone(ctx: CanvasRenderingContext2D, zone: ProtectedZone, strokeCol: string, fillCol: string, s: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, zone.r, 0, Math.PI * 2);
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 0.85 / s;
    const step = 4.5 / Math.min(2.2, Math.max(0.7, s * 0.65));
    ctx.beginPath();
    for (let d = -zone.r * 2; d <= zone.r * 2; d += step) {
      ctx.moveTo(zone.x - zone.r, zone.y + d);
      ctx.lineTo(zone.x + zone.r, zone.y + d - zone.r * 0.8);
    }
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.setLineDash([3 / s, 2.5 / s]);
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.1 / s;
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, zone.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const staticLayers: StaticLayer[] = [
    {
      id: "roads",
      z: 52,
      visible: () => toggles.roads,
      sig: () => `${toggles.roads ? 1 : 0}:${opts.roads?.length ?? 0}`,
      draw(ctx, vp) {
        const roads = opts.roads;
        if (!roads?.length || vp.s < 0.72) return;
        const s = vp.s;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(18, 12, 6, 0.50)";
        ctx.lineWidth = (s >= 2 ? 2.4 : 1.7) / s;
        drawPolylines(ctx, roads, vp);
        ctx.strokeStyle = "rgba(224, 178, 102, 0.72)";
        ctx.lineWidth = (s >= 2 ? 1.2 : 0.85) / s;
        drawPolylines(ctx, roads, vp);
        ctx.restore();
      },
    },
    {
      id: "rail",
      z: 54,
      visible: () => toggles.rail,
      sig: () => `${toggles.rail ? 1 : 0}:${opts.rail?.length ?? 0}`,
      draw(ctx, vp) {
        const rail = opts.rail;
        if (!rail?.length || vp.s < 0.85) return;
        const s = vp.s;
        ctx.save();
        ctx.strokeStyle = "rgba(26, 28, 34, 0.72)";
        ctx.lineWidth = 1.6 / s;
        drawPolylines(ctx, rail, vp);
        ctx.setLineDash([2.2 / s, 3.2 / s]);
        ctx.strokeStyle = "rgba(220, 214, 198, 0.72)";
        ctx.lineWidth = 1.0 / s;
        drawPolylines(ctx, rail, vp);
        ctx.restore();
      },
    },
    {
      id: "zones",
      z: 58,
      visible: () => toggles.wonders || toggles.military,
      sig: () => `${toggles.wonders ? 1 : 0}:${toggles.military ? 1 : 0}:${opts.protectedZones?.length ?? 0}`,
      draw(ctx, vp) {
        const protectedZones = opts.protectedZones;
        if (!protectedZones?.length) return;
        for (const z of protectedZones) {
          if (z.x + z.r < vp.x0 || z.x - z.r > vp.x1 || z.y + z.r < vp.y0 || z.y - z.r > vp.y1) continue;
          if (z.kind === "protected" && toggles.wonders) {
            drawHatchZone(ctx, z, "rgba(82, 183, 136, 0.42)", "rgba(32, 92, 58, 0.14)", vp.s);
          } else if (z.kind === "restricted" && toggles.military) {
            drawHatchZone(ctx, z, "rgba(217, 107, 107, 0.45)", "rgba(120, 32, 32, 0.15)", vp.s);
          }
        }
      },
    },
    {
      id: "infra",
      z: 64,
      visible: () => toggles.infra,
      sig: () => `${toggles.infra ? 1 : 0}:${opts.infra?.length ?? 0}`,
      draw(ctx, vp) {
        const infra = opts.infra;
        if (!infra?.length) return;
        const s = vp.s;
        const rWorld = (s >= 1.5 ? 8.5 : 6.5) / s;
        const vecMap: Record<string, string> = { seaport: "port", airport: "airport", epz: "epz", bridge: "bridge", landport: "landport", campus: "campus" };
        const colMap: Record<string, string> = { seaport: "#5ec4f2", airport: "#efe4c6", epz: "#f59e42", bridge: "#ecd08e", landport: "#52b788", campus: "#4fa3e0" };
        for (const item of infra) {
          if (item.x < vp.x0 - 20 || item.x > vp.x1 + 20 || item.y < vp.y0 - 20 || item.y > vp.y1 + 20) continue;
          const col = colMap[item.kind] || "#b9ab88";
          ctx.fillStyle = "rgba(15, 27, 41, 0.92)";
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.3 / s;
          ctx.beginPath();
          ctx.roundRect(item.x - rWorld, item.y - rWorld, rWorld * 2, rWorld * 2, 2.5 / s);
          ctx.fill();
          ctx.stroke();
          drawVectorIcon(ctx, vecMap[item.kind] || "epz", item.x, item.y, rWorld * 1.45, col);
        }
      },
    },
    {
      id: "military",
      z: 74,
      visible: () => toggles.military,
      sig: () => `${toggles.military ? 1 : 0}:${opts.military?.length ?? 0}`,
      draw(ctx, vp) {
        const military = opts.military;
        if (!military?.length || vp.s < 0.75) return;
        const s = vp.s;
        const rWorld = (s >= 1.5 ? 8.5 : 6.5) / s;
        for (const m of military) {
          if (m.x < vp.x0 - 20 || m.x > vp.x1 + 20 || m.y < vp.y0 - 20 || m.y > vp.y1 + 20) continue;
          ctx.fillStyle = "rgba(42, 20, 22, 0.92)";
          ctx.strokeStyle = "#d96b6b";
          ctx.lineWidth = 1.3 / s;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y - rWorld * 1.08);
          ctx.lineTo(m.x + rWorld, m.y - rWorld * 0.45);
          ctx.lineTo(m.x + rWorld * 0.72, m.y + rWorld * 0.95);
          ctx.lineTo(m.x, m.y + rWorld * 1.18);
          ctx.lineTo(m.x - rWorld * 0.72, m.y + rWorld * 0.95);
          ctx.lineTo(m.x - rWorld, m.y - rWorld * 0.45);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          drawVectorIcon(ctx, "fort", m.x, m.y, rWorld * 1.35, "#f2b8b8");
        }
      },
    },
    {
      id: "wonders",
      z: 78,
      visible: () => toggles.wonders,
      sig: () => `${toggles.wonders ? 1 : 0}:${opts.wonders?.length ?? 0}`,
      draw(ctx, vp) {
        const wonders = opts.wonders;
        if (!wonders?.length) return;
        const s = vp.s;
        const rWorld = (s >= 1.5 ? 9.5 : 7.5) / s;
        for (const wItem of wonders) {
          if (wItem.x < vp.x0 - 20 || wItem.x > vp.x1 + 20 || wItem.y < vp.y0 - 20 || wItem.y > vp.y1 + 20) continue;
          ctx.fillStyle = "rgba(56, 36, 12, 0.94)";
          ctx.strokeStyle = "#ecd08e";
          ctx.lineWidth = 1.6 / s;
          ctx.beginPath();
          ctx.arc(wItem.x, wItem.y, rWorld, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          drawVectorIcon(ctx, "wonder", wItem.x, wItem.y, rWorld * 1.38, "#f8e098");
        }
      },
    },
    {
      id: "trade",
      z: 84,
      visible: () => toggles.trade,
      sig: () => `${toggles.trade ? 1 : 0}:${opts.trade?.length ?? 0}`,
      draw(ctx, vp) {
        const trade = opts.trade;
        if (!trade?.length) return;
        const s = vp.s;
        ctx.save();
        ctx.setLineDash([5 / s, 4 / s]);
        ctx.strokeStyle = "rgba(242, 201, 76, 0.46)";
        ctx.lineWidth = 1.6 / s;
        for (const tr of trade) {
          ctx.beginPath();
          ctx.moveTo(tr.x0, tr.y0);
          const mx = (tr.x0 + tr.x1) / 2;
          const my = (tr.y0 + tr.y1) / 2 - 12;
          ctx.quadraticCurveTo(mx, my, tr.x1, tr.y1);
          ctx.stroke();
        }
        ctx.restore();
      },
    },
    {
      id: "cyclones",
      z: 88,
      visible: () => toggles.cyclones,
      sig: () => `${toggles.cyclones ? 1 : 0}:${opts.cyclones?.length ?? 0}`,
      draw(ctx, vp) {
        const cyclones = opts.cyclones;
        if (!cyclones?.length) return;
        const s = vp.s;
        ctx.save();
        for (const cyc of cyclones) {
          const pts = cyc.pts;
          if (!pts || pts.length < 2) continue;
          ctx.strokeStyle = cyc.maxWindKt >= 90 ? "rgba(231, 76, 60, 0.80)" : "rgba(243, 156, 18, 0.72)";
          ctx.lineWidth = (cyc.maxWindKt >= 90 ? 2.1 : 1.4) / s;
          ctx.setLineDash([4 / s, 3 / s]);
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.stroke();

          const last = pts[pts.length - 1];
          ctx.setLineDash([]);
          ctx.fillStyle = "#ff6b6b";
          ctx.beginPath();
          ctx.arc(last[0], last[1], 3 / s, 0, Math.PI * 2);
          ctx.fill();

          if (s >= 0.85) {
            ctx.font = `600 ${Math.max(8, 10) / s}px sans-serif`;
            ctx.fillStyle = "rgba(255, 224, 210, 0.92)";
            ctx.textAlign = "left";
            ctx.fillText(`${cyc.name} '${String(cyc.season).slice(-2)}`, last[0] + 4 / s, last[1]);
          }
        }
        ctx.restore();
      },
    },
  ];

  function hitLine(wx: number, wy: number, s: number): { kind: string; title: string; note: string } | null {
    const { trade, rail, roads } = opts;
    const tol = 7 / s;
    if (toggles.trade && trade?.length) {
      for (const tr of trade) {
        const mx = (tr.x0 + tr.x1) / 2;
        const my = (tr.y0 + tr.y1) / 2 - 12;
        if (Math.min(distToSeg(wx, wy, tr.x0, tr.y0, mx, my), distToSeg(wx, wy, mx, my, tr.x1, tr.y1)) <= tol) {
          return { kind: "Trade Corridor", title: `${tr.from} ↔ ${tr.to}`, note: tr.label };
        }
      }
    }
    if (toggles.rail && rail?.length && s >= 0.85) {
      for (const r of rail) {
        const b = r.box;
        if (b && (wx < b[0] - tol || wx > b[2] + tol || wy < b[1] - tol || wy > b[3] + tol)) continue;
        for (let i = 0; i < r.pts.length - 1; i++) {
          if (distToSeg(wx, wy, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) <= tol) {
            return { kind: "Bangladesh Railway", title: "🚂 Rail Line (Natural Earth 10m)", note: r.kind || "Broad / Meter Gauge Corridor" };
          }
        }
      }
    }
    if (toggles.roads && roads?.length && s >= 0.72) {
      for (const rd of roads) {
        const b = rd.box;
        if (b && (wx < b[0] - tol || wx > b[2] + tol || wy < b[1] - tol || wy > b[3] + tol)) continue;
        for (let i = 0; i < rd.pts.length - 1; i++) {
          if (distToSeg(wx, wy, rd.pts[i][0], rd.pts[i][1], rd.pts[i + 1][0], rd.pts[i + 1][1]) <= tol) {
            return { kind: "Highway Network", title: `🛣️ ${rd.kind || "National Highway"}`, note: "Natural Earth 10m Primary Road Corridor" };
          }
        }
      }
    }
    return null;
  }

  return {
    staticLayers,
    refresh: renderPop,
    prepData,
    hitLine,
    isVisible(id: LayerKey) {
      return !!toggles[id];
    },
    showLayer(id: LayerKey) {
      if (id in toggles && !toggles[id]) {
        toggles[id] = true;
        renderPop();
        onChange();
      }
    },
    getActiveKeys() {
      return ALL_LAYER_KEYS.filter((k) => toggles[k]);
    },
    setActiveKeys(keys: readonly LayerKey[], notify = true) {
      applyKeys(keys.filter((k): k is LayerKey => ALL_LAYER_KEYS.includes(k)), notify);
    },
    isDefaultLayers() {
      return matchesSet(DEFAULT_LAYERS);
    },
    toggleAll() {
      const next = !(toggles.roads || toggles.rail || toggles.infra || toggles.military || toggles.wonders || toggles.trade);
      toggles.roads = toggles.rail = toggles.infra = toggles.military = toggles.wonders = toggles.trade = next;
      renderPop();
      onChange();
      return next;
    },
    closePop: () => togglePop(false),
  };
}
