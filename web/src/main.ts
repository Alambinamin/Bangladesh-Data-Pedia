import { Camera } from "./camera";
import { prepareWorld } from "./world";
import * as mapRender from "./render/map";
import { drawBanners } from "./render/banners";
import { drawHighlight, drawOverlays } from "./render/overlays";
import { renderTopbar } from "./ui/topbar";
import { showCellTooltip, showCityTooltip, showHtmlTooltip, hideTooltip } from "./ui/tooltip";
import { initLensDock } from "./ui/lenses";
import { openCityPanel, openStatePanel, closeCityPanel, getActiveCityTab, type CityTab } from "./ui/cityPanel";
import { initPedia } from "./ui/pedia";
import { initYieldReports } from "./ui/yieldReport";
import { Minimap } from "./ui/minimap";
import { initSearch } from "./app/search";
import { createEmitter, createHashState, createModes } from "./app/api";
import { initShare } from "./app/share";
import { initHelp } from "./app/help";
import { createLayersManager } from "./ext/layers";
import { initAdvisors } from "./ui/advisors";
import { initRuler } from "./ui/ruler";
import { getLang, setLang, t } from "./i18n";
import type {
  AppBus,
  AppState,
  BannerHit,
  CensusYear,
  City,
  CycloneTrack,
  InfraItem,
  LensFile,
  MilitaryItem,
  NationData,
  OverlayLayer,
  PolylineItem,
  ProtectedZone,
  ResourceHit,
  ResourceItem,
  ResourcesFile,
  SourceEntry,
  StateDiv,
  StaticLayer,
  TradeRoute,
  UpazilaMap,
  Viewport,
  WonderItem,
  WorldJson,
} from "./types";

const { drawStatic, drawOverlay, OCEAN_BG, resourceFilterSig } = mapRender;

async function loadJSON<T>(name: string, optional = false): Promise<T | null> {
  try {
    const r = await fetch(`data/${name}.json`);
    if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}`);
    return (await r.json()) as T;
  } catch (err) {
    if (optional) return null;
    throw err;
  }
}

const CACHE_MARGIN = 200;
const PAN_LEAD = 0.6;
const SELECT_ANIM_MS = 33;
const TOPBAR_H = 42;
const PANEL_W = 392;
const isMobile = () => matchMedia("(max-width: 700px)").matches;

async function main(): Promise<void> {
  const [world, cities, nation, lenses, sources, resources, statesData, infra, wonders, trade, upazilas, cyclones, roads, rail, military, protectedZones] = await Promise.all([
    loadJSON<WorldJson>("world"),
    loadJSON<City[]>("cities"),
    loadJSON<NationData>("nation"),
    loadJSON<LensFile>("lenses", true),
    loadJSON<SourceEntry[]>("sources", true),
    loadJSON<ResourcesFile>("resources", true),
    loadJSON<StateDiv[]>("states", true),
    loadJSON<InfraItem[]>("infrastructure", true),
    loadJSON<WonderItem[]>("wonders", true),
    loadJSON<TradeRoute[]>("trade", true),
    loadJSON<UpazilaMap>("upazilas", true),
    loadJSON<CycloneTrack[]>("cyclones", true),
    loadJSON<PolylineItem[]>("roads", true),
    loadJSON<PolylineItem[]>("rail", true),
    loadJSON<MilitaryItem[]>("military", true),
    loadJSON<ProtectedZone[]>("protected", true),
  ]);

  if (!world || !cities || !nation) {
    throw new Error("Missing core world/cities/nation datasets.");
  }

  const lensFile: LensFile = lenses && Array.isArray(lenses.lenses) ? lenses : { vintage: "", groups: [], lenses: [] };
  const w = prepareWorld(world, cities, { resources, upazilas });
  const states: StateDiv[] = Array.isArray(statesData) ? statesData : [];
  const lensById = new Map(lensFile.lenses.map((l) => [l.id, l]));
  const cityByName = new Map(cities.map((c) => [c.name.toLowerCase(), c]));

  const state: AppState = {
    cities,
    lens: null,
    censusYear: 2022,
    hoverCell: -1,
    selectedCity: null,
    selectedState: null,
    selectedUpazila: null,
    selectedUpazilaName: null,
    showResources: !!w.resources,
    floodLevelM: 0,
    rulerMode: false,
    ruler: null,
    highlight: null,
    resourceFilter: null,
    bannerBounds: null,
  };

  const events = createEmitter();
  const app: AppBus = { emit: events.emit, on: events.on };
  createModes(app);
  events.on("mode", () => hideTooltip());

  const canvas = document.getElementById("map") as HTMLCanvasElement;
  const ctx = canvas.getContext("2d")!;
  const cam = new Camera(world.width, world.height);

  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let hits: BannerHit[] = [];
  let queued = false;
  let gestureZoom = false;
  let wheelSettling = false;
  let wheelTimer = 0;
  let lastFrame = 0;
  let animTimer = 0;
  let lastUrlCamSig = "";

  function triggerWheelZoom(deltaY: number, deltaMode: number, sx: number, sy: number): void {
    cam.queueWheelZoom(deltaY, deltaMode, sx, sy);
    wheelSettling = true;
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => {
      wheelSettling = false;
      requestDraw();
    }, 125);
    requestDraw();
  }

  const toastEl = document.getElementById("toast")!;
  let toastTimer = 0;
  function showToast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  // --- Static Offscreen Cache ---
  const cache: { cv: HTMLCanvasElement; key: string | null; vp: Viewport | null; hits: { resources: ResourceHit[] } } = {
    cv: document.createElement("canvas"),
    key: null,
    vp: null,
    hits: { resources: [] },
  };
  const cctx = cache.cv.getContext("2d")!;
  const staticLayers: StaticLayer[] = [];
  const overlays: OverlayLayer[] = [];

  const layersMgr = createLayersManager({
    infra,
    wonders,
    trade,
    cyclones,
    roads,
    rail,
    military,
    protectedZones,
    onOpen() {
      lensUi?.closePicker();
      share?.close();
    },
    onChange() {
      invalidateStatic();
      requestDraw();
    },
  });
  staticLayers.push(...layersMgr.staticLayers);

  function layersSig(): string {
    return staticLayers.map((l) => `${l.id}:${l.visible() ? 1 : 0}:${l.sig()}`).join(";");
  }

  function cacheKey(): string {
    return `${state.lens?.id ?? "terrain"}:${state.censusYear}|${state.showResources ? 1 : 0}|${dpr}|${cam.w}x${cam.h}|${resourceFilterSig(state.resourceFilter)}|${layersSig()}`;
  }

  function invalidateStatic(): void {
    cache.key = null;
  }

  function renderStatic(lead: [number, number] | null = null): void {
    const s = cam.scale;
    const v = cam.view();
    const m = CACHE_MARGIN / s;
    const ox = lead ? lead[0] * PAN_LEAD * m : 0;
    const oy = lead ? lead[1] * PAN_LEAD * m : 0;
    const vp: Viewport = {
      x0: v.x0 - m + ox, y0: v.y0 - m + oy,
      x1: v.x1 + m + ox, y1: v.y1 + m + oy,
      s, dpr,
      cssW: cam.w + 2 * CACHE_MARGIN,
      cssH: cam.h + 2 * CACHE_MARGIN,
    };
    const W = Math.ceil(vp.cssW * dpr);
    const H = Math.ceil(vp.cssH * dpr);
    if (cache.cv.width !== W || cache.cv.height !== H) {
      cache.cv.width = W;
      cache.cv.height = H;
    }
    const hitsOut: { resources?: ResourceHit[] } = {};
    drawStatic(cctx, vp, w, {
      lens: state.lens,
      censusYear: state.censusYear,
      showResources: state.showResources,
      resourceFilter: state.resourceFilter,
      hits: hitsOut,
      layers: staticLayers,
      app,
    });
    cache.hits = { resources: hitsOut.resources || [] };
    cache.vp = vp;
    cache.key = cacheKey();
  }

  // --- Camera framing ---
  const landBox = (() => {
    const g = w.grid, own = w.raw.owner;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < g.size; i++) {
      if (own[i] < 0) continue;
      const x = g.cx(i), y = g.cy(i);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return { x0: x0 - g.R, y0: y0 - g.R, x1: x1 + g.R, y1: y1 + g.R };
  })();

  function homeScale(): number {
    const panelPad = (!isMobile() && (state.selectedCity || state.selectedState != null)) ? PANEL_W : 0;
    const availW = Math.max(260, cam.w - panelPad - 120);
    const availH = Math.max(260, cam.h - TOPBAR_H - 96);
    const s = Math.min(availW / (landBox.x1 - landBox.x0), availH / (landBox.y1 - landBox.y0));
    return Math.max(0.4, Math.min(8, s));
  }

  function resetHome(animate = true): void {
    const cx = (landBox.x0 + landBox.x1) / 2;
    const cy = (landBox.y0 + landBox.y1) / 2;
    const s = homeScale();
    cam.minScale = Math.min(0.45, s * 0.65);
    if (animate) cam.flyTo(cx, cy, s);
    else cam.centerOn(cx, cy, s);
    requestDraw();
  }

  // --- UI wiring ---
  const url = createHashState(cam, state, {
    getExtras: () => ({
      cyclones: layersMgr.isVisible("cyclones"),
      lang: getLang(),
    }),
    onApply(p) {
      const lng = p.get("lang");
      if (lng === "bn" || lng === "en") setLang(lng);
      const yr = Number(p.get("yr"));
      if (yr === 1991 || yr === 2001 || yr === 2011 || yr === 2022) state.censusYear = yr as CensusYear;
      const fl = Number(p.get("fl"));
      if (fl >= 1 && fl <= 10) state.floodLevelM = Math.round(fl);
      if (p.get("cy") === "1") layersMgr.showLayer("cyclones");
      const x = parseFloat(p.get("x") || "");
      const y = parseFloat(p.get("y") || "");
      const z = parseFloat(p.get("z") || "");
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        cam.centerOn(x, y, z);
      }
      const lId = p.get("lens");
      if (lId && lensById.has(lId)) lensUi.selectLens(lensById.get(lId)!);
      if (p.get("res") === "0") { state.showResources = false; lensUi.syncResources(); }
      const cName = p.get("city");
      const dIdx = p.get("div");
      if (cName && cityByName.has(cName.toLowerCase())) {
        selectCity(cityByName.get(cName.toLowerCase())!, false);
      } else if (dIdx != null && states[Number(dIdx)]) {
        selectDivision(Number(dIdx), false);
      }
    },
  });

  function selectCity(
    c: City,
    fly = true,
    selectedUpa?: { id?: number | null; name: string } | null,
    initialTab: CityTab | null = null,
  ): void {
    if (isMobile()) advisors?.close();
    state.selectedCity = c;
    state.selectedState = c.stateIdx;
    state.highlight = { cities: [c] };
    if (selectedUpa !== undefined && selectedUpa !== null) {
      state.selectedUpazila = selectedUpa.id ?? null;
      state.selectedUpazilaName = selectedUpa.name;
    } else if (state.selectedUpazila != null) {
      const ua = w.upazilaCenters?.get(state.selectedUpazila);
      const dIdx = w.raw.districtNames?.indexOf(c.name) ?? -1;
      if (!ua || ua.districtIdx !== dIdx) {
        state.selectedUpazila = null;
        state.selectedUpazilaName = null;
      }
    }
    openCityPanel(c, nation!, {
      initialTab,
      onClose: clearSelection,
      onSelectDivision: (sIdx) => selectDivision(sIdx, true),
      onSelectUpazila: (uName, uObj = null) => {
        const dIdx = w.raw.districtNames?.indexOf(c.name) ?? -1;
        let hitUa = null;
        for (const ua of w.upazilaCenters?.values() || []) {
          if (ua.districtIdx === dIdx && ua.name.toLowerCase() === uName.toLowerCase()) {
            hitUa = ua;
            break;
          }
        }
        const tx = hitUa?.x ?? uObj?.x;
        const ty = hitUa?.y ?? uObj?.y;
        if (tx != null && ty != null && Number.isFinite(tx) && Number.isFinite(ty)) {
          state.selectedUpazila = hitUa ? hitUa.id : null;
          state.selectedUpazilaName = uName;
          const cellAtPt = w.grid.cellAt(tx, ty);
          if (!hitUa && cellAtPt >= 0) state.hoverCell = cellAtPt;
          cam.flyTo(tx, ty, Math.max(cam.scale, hitUa ? 2.6 : 3.4));
          const dispU = getLang() === "bn" && uObj?.nameBn ? uObj.nameBn : uName;
          showToast(`${dispU} ${t("upazilaWord")}`);
          selectCity(c, false, { id: hitUa ? hitUa.id : null, name: uName }, "assets");
        }
      },
      selectedUpazilaId: state.selectedUpazila,
      selectedUpazilaName: state.selectedUpazilaName,
      onClearUpazila: () => {
        state.selectedUpazila = null;
        state.selectedUpazilaName = null;
        selectCity(c, false, null, "assets");
      },
      onFlyTo: (wx, wy, label) => {
        cam.flyTo(wx, wy, Math.max(cam.scale, 3.0));
        if (label) showToast(label);
        requestDraw();
      },
      upazilas: upazilas || {},
      allCities: cities!,
      resources,
      infra: infra || [],
      wonders: wonders || [],
      military: military || [],
      w,
      censusYear: state.censusYear,
    });
    if (fly) cam.flyTo(c.x, c.y, Math.max(cam.scale, 2.2));
    url.schedule();
    requestDraw();
  }

  function selectDivision(sIdx: number, fly = true): void {
    const divObj = states[sIdx];
    if (!divObj) return;
    if (isMobile()) advisors?.close();
    state.selectedCity = null;
    state.selectedState = sIdx;
    state.selectedUpazila = null;
    state.selectedUpazilaName = null;
    state.highlight = null;
    openStatePanel(divObj, cities!, nation!, {
      onClose: clearSelection,
      onSelectCity: (c) => selectCity(c, true),
      censusYear: state.censusYear,
    });
    if (fly) {
      const cap = cities!.find((c) => c.name === divObj.capital);
      if (cap) cam.flyTo(cap.x, cap.y, Math.max(cam.scale, 1.45));
    }
    url.schedule();
    requestDraw();
  }

  function clearSelection(): void {
    state.selectedCity = null;
    state.selectedState = null;
    state.selectedUpazila = null;
    state.selectedUpazilaName = null;
    state.highlight = null;
    closeCityPanel();
    url.schedule();
    requestDraw();
  }

  const yieldReport = initYieldReports(cities, { onSelectCity: (c) => selectCity(c, true) });
  renderTopbar(nation, cities, {
    onYieldClick: (y, total) => yieldReport.open(y, total),
  });

  const lensUi = initLensDock(lensFile, state, w, {
    onOpenPicker() {
      layersMgr.closePop();
      share?.close();
    },
    onChange() {
      invalidateStatic();
      if (state.selectedCity) selectCity(state.selectedCity, false, undefined, getActiveCityTab());
      else if (state.selectedState != null) selectDivision(state.selectedState, false);
      url.schedule();
      requestDraw();
    },
    onToggleResources() {
      invalidateStatic();
      url.schedule();
      requestDraw();
    },
    onFloodChange() {
      url.schedule();
      requestDraw();
    },
  });

  const ruler = initRuler(w, state, {
    onChange: () => requestDraw(),
    showToast,
  });

  const minimap = new Minimap(document.getElementById("minimap") as HTMLCanvasElement, w, cam, (x, y) => {
    cam.centerOn(x, y);
    requestDraw();
    url.schedule();
  });

  const mmWrap = document.getElementById("minimap-wrap")!;
  const mmBtn = document.getElementById("btn-minimap")!;
  mmBtn.addEventListener("click", () => {
    const next = mmWrap.hidden;
    mmWrap.hidden = !next;
    mmBtn.setAttribute("aria-pressed", String(next));
  });

  const langBtn = document.getElementById("btn-lang")!;
  function applyLangUi(): void {
    const cur = getLang();
    langBtn.textContent = cur === "bn" ? "EN" : "বাং";
    const brandTxt = document.querySelector(".brand-text");
    if (brandTxt) brandTxt.textContent = t("brand");
    const searchInput = document.getElementById("search-input") as HTMLInputElement | null;
    if (searchInput) searchInput.placeholder = t("searchPlaceholder");
    document.getElementById("btn-advisors")!.textContent = t("advisors");
    document.getElementById("btn-layers")!.textContent = t("layers");
    document.getElementById("btn-share")!.textContent = t("share");
    document.getElementById("btn-pedia")!.textContent = t("almanac");
    mmBtn.textContent = t("mapToggle");
    renderTopbar(nation!, cities!, { onYieldClick: (y, total) => yieldReport.open(y, total) });
    lensUi.refresh();
    ruler.refresh();
    layersMgr.refresh();
    pedia?.refresh?.();
    help?.refresh?.();
    share?.refresh?.();
    search?.refresh?.();
    advisors?.refresh();
    renderMobileMenu();
    if (state.selectedCity) selectCity(state.selectedCity, false, undefined, getActiveCityTab());
    else if (state.selectedState != null) selectDivision(state.selectedState, false);
    url.schedule();
    requestDraw();
  }
  langBtn.addEventListener("click", () => {
    setLang(getLang() === "en" ? "bn" : "en");
    applyLangUi();
  });

  const menuBtn = document.getElementById("btn-menu");
  const menuPop = document.getElementById("mobile-menu-pop");
  function closeMobileMenu(): void {
    if (menuPop) menuPop.hidden = true;
    if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
  }
  function renderMobileMenu(): void {
    if (!menuPop) return;
    menuPop.innerHTML = `
      <button class="btn" data-mact="layers">${t("layers")}</button>
      <button class="btn" data-mact="share">${t("share")}</button>
      <button class="btn" data-mact="pedia">${t("almanac")}</button>
      <button class="btn" data-mact="help">? ${t("helpTitle")}</button>
    `;
    menuPop.querySelectorAll<HTMLElement>("[data-mact]").forEach((b) => {
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        closeMobileMenu();
        const act = b.dataset.mact;
        if (act === "layers") document.getElementById("btn-layers")?.click();
        else if (act === "share") share.open();
        else if (act === "pedia") pedia.open();
        else if (act === "help") help.open();
      });
    });
  }
  if (menuBtn && menuPop) {
    renderMobileMenu();
    menuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = menuPop.hidden;
      layersMgr.closePop();
      lensUi.closePicker();
      share?.close();
      const yp = document.getElementById("yields-pop");
      if (yp) yp.hidden = true;
      menuPop.hidden = !willOpen;
      menuBtn.setAttribute("aria-expanded", String(willOpen));
    });
    document.addEventListener("click", (e) => {
      const target = e.target as Node | null;
      if (!menuPop.hidden && target && !menuPop.contains(target) && target !== menuBtn) closeMobileMenu();
    });
  }

  const pedia = initPedia({ nation, lenses: lensFile, sources, resources, states });
  const help = initHelp();
  const share = initShare({
    cam,
    w,
    state,
    staticLayers,
    getUrl: () => location.href,
    showToast,
    onOpen() {
      layersMgr.closePop();
      lensUi.closePicker();
      closeMobileMenu();
      const yp = document.getElementById("yields-pop");
      if (yp) yp.hidden = true;
    },
  });
  const advisors = initAdvisors({
    cities,
    states,
    nation,
    resources,
    infra,
    military,
    wonders,
    trade,
    cyclones,
    w,
    onOpen() {
      if (isMobile()) closeCityPanel();
      layersMgr.closePop();
      lensUi.closePicker();
      share.close();
      closeMobileMenu();
      yieldReport.close();
    },
    onSelectCity: (c) => selectCity(c, true),
    onSelectDivision: (sIdx) => selectDivision(sIdx, true),
    onFlyTo: (wx, wy, label) => {
      cam.flyTo(wx, wy, Math.max(cam.scale, 2.8));
      if (label) showToast(label);
      requestDraw();
    },
    onSelectLens: (id) => {
      const l = lensById.get(id);
      if (l) lensUi.selectLens(l);
    },
    onShowCyclones: () => { layersMgr.showLayer("cyclones"); url.schedule(); },
    onToast: showToast,
  });

  const search = initSearch({
    cities,
    states,
    upazilas,
    resources,
    infra,
    wonders,
    military,
    onSelect(res) {
      if (res.type === "city") selectCity(res.item, true);
      else if (res.type === "division") selectDivision(res.item.id, true);
      else if (res.type === "upazila" && res.city) {
        const u = res.upazila;
        const dIdx = w.raw.districtNames?.indexOf(res.city.name) ?? -1;
        let hitUa = null;
        for (const ua of w.upazilaCenters?.values() || []) {
          if (ua.districtIdx === dIdx && ua.name.toLowerCase() === u.name.toLowerCase()) { hitUa = ua; break; }
        }
        const tx = hitUa?.x ?? u.x;
        const ty = hitUa?.y ?? u.y;
        selectCity(res.city, false, { id: hitUa ? hitUa.id : null, name: u.name }, "assets");
        if (tx != null && ty != null && Number.isFinite(tx) && Number.isFinite(ty)) {
          cam.flyTo(tx, ty, Math.max(cam.scale, hitUa ? 2.6 : 3.4));
          showToast(`${getLang() === "bn" && u.nameBn ? u.nameBn : u.name} ${t("upazilaWord")}`);
        }
      } else if (res.type === "point") {
        clearSelection();
        cam.flyTo(res.x, res.y, Math.max(cam.scale, 2.8));
        showToast(res.label);
        requestDraw();
      }
    },
  });
  if (getLang() === "bn") applyLangUi();

  // --- Frame Render Loop ---
  function draw(): void {
    const v = cam.view();
    const c = cache.vp;
    const sameKey = !!c && cache.key === cacheKey();
    const covers = sameKey && v.x0 >= c.x0 && v.y0 >= c.y0 && v.x1 <= c.x1 && v.y1 <= c.y1;
    const ratio = c ? cam.scale / c.s : 1;
    const settling = cam.moving || gestureZoom || wheelSettling;
    const extremeRatio = ratio > 3.0 || ratio < 0.35;

    if (!c || !sameKey || !covers || (!settling && Math.abs(ratio - 1) > 1e-3) || extremeRatio) {
      const pan: [number, number] | null = sameKey && cam.scale === c.s && !gestureZoom && !wheelSettling
        ? [v.x0 < c.x0 ? -1 : v.x1 > c.x1 ? 1 : 0, v.y0 < c.y0 ? -1 : v.y1 > c.y1 ? 1 : 0]
        : null;
      renderStatic(pan);
    }

    const vp = cache.vp!;
    const k = cam.scale / vp.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = OCEAN_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    const [dx, dy] = cam.toScreen(vp.x0, vp.y0);
    ctx.drawImage(cache.cv, dx, dy, vp.cssW * k, vp.cssH * k);

    const s = cam.scale;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (cam.w / 2 - cam.x * s), dpr * (cam.h / 2 - cam.y * s));
    drawOverlay(ctx, cam, w, state);
    if (state.highlight) drawHighlight(ctx, cam, w, state);
    if (overlays.length) drawOverlays(ctx, cam, overlays, app, { zMax: 100 });

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const panelOpen = !document.getElementById("city-panel")!.hidden;
    const advOpen = !document.getElementById("advisor-panel")!.hidden;
    state.bannerBounds = !isMobile() && (panelOpen || advOpen)
      ? { x0: advOpen ? 426 : 8, x1: panelOpen ? cam.w - PANEL_W : cam.w - 8 }
      : null;
    hits = drawBanners(ctx, cam, w, state);
    if (overlays.length) drawOverlays(ctx, cam, overlays, app, { zMin: 100 });
    minimap.draw();
  }

  function frame(now: number): void {
    queued = false;
    const dt = lastFrame ? (now - lastFrame) / 1000 : 1 / 60;
    const moving = cam.step(dt);
    draw();
    lastFrame = moving ? now : 0;

    const f = cam.flight;
    const urlCamSig = f ? `f${f.x1.toFixed(1)},${f.y1.toFixed(1)},${f.s1.toFixed(2)}` : `${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.scale.toFixed(2)}`;
    if (urlCamSig !== lastUrlCamSig) {
      lastUrlCamSig = urlCamSig;
      url.schedule();
    }

    if (moving) {
      requestDraw();
    } else if (state.selectedState != null && !state.selectedCity && !matchMedia("(prefers-reduced-motion: reduce)").matches && !animTimer) {
      animTimer = window.setTimeout(() => { animTimer = 0; requestDraw(); }, SELECT_ANIM_MS);
    }
  }

  function requestDraw(): void {
    if (!queued) {
      queued = true;
      requestAnimationFrame(frame);
    }
  }

  function resize(): void {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const wCss = window.innerWidth;
    const hCss = window.innerHeight;
    canvas.width = Math.ceil(wCss * dpr);
    canvas.height = Math.ceil(hCss * dpr);
    cam.setViewport(wCss, hCss);
    invalidateStatic();
    requestDraw();
  }

  window.addEventListener("resize", resize);

  // --- Pointer & Wheel Controls ---
  let drag: { x0: number; y0: number; lastX: number; lastY: number; moved: boolean } | null = null;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDist0 = 0;

  function hitBanner(sx: number, sy: number): City | null {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (sx >= h.x0 && sx <= h.x1 && sy >= h.y0 && sy <= h.y1) return h.city;
    }
    return null;
  }

  function hitResource(wx: number, wy: number): ResourceItem | null {
    for (const r of cache.hits.resources || []) {
      if (Math.hypot(wx - r.x, wy - r.y) <= r.r * 1.4) return r.item;
    }
    return null;
  }

  function hitLandmark(wx: number, wy: number): { kind: string; title: string; note: string } | null {
    const tol = 11 / cam.scale;
    if (layersMgr.isVisible("wonders")) {
      for (const wn of wonders || []) {
        if (Math.hypot(wx - wn.x, wy - wn.y) <= tol) return { kind: t("tagWonder"), title: `${wn.emoji} ${wn.name}`, note: wn.note };
      }
    }
    if (layersMgr.isVisible("infra")) {
      for (const inf of infra || []) {
        if (Math.hypot(wx - inf.x, wy - inf.y) <= tol) return { kind: inf.kind.toUpperCase(), title: `${inf.emoji} ${inf.name}`, note: inf.note };
      }
    }
    if (layersMgr.isVisible("military")) {
      for (const mil of military || []) {
        if (Math.hypot(wx - mil.x, wy - mil.y) <= tol) return { kind: mil.role, title: `🛡️ ${mil.name}`, note: mil.note };
      }
    }
    return null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    wheelSettling = false;
    window.clearTimeout(wheelTimer);
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drag = { x0: e.clientX, y0: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
      canvas.classList.add("dragging");
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinchDist0 = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      gestureZoom = true;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointers.size === 2 && pinchDist0 > 0) {
      const pts = [...pointers.values()];
      const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      cam.zoomAt(d / pinchDist0, cx, cy);
      pinchDist0 = d;
      hideTooltip();
      requestDraw();
      return;
    }
    if (drag) {
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 4) drag.moved = true;
      if (drag.moved) {
        cam.panBy(dx, dy);
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        hideTooltip();
        requestDraw();
      }
      return;
    }

    const bCity = hitBanner(e.clientX, e.clientY);
    if (bCity) {
      state.hoverCell = bCity.cell;
      showCityTooltip(bCity, e.clientX, e.clientY, state.censusYear);
      requestDraw();
      return;
    }
    const [wx, wy] = cam.toWorld(e.clientX, e.clientY);
    const lm = hitLandmark(wx, wy);
    if (lm) {
      showHtmlTooltip(`<strong>${lm.title}</strong><br><span class="muted">${lm.kind}</span><br>${lm.note}`, e.clientX, e.clientY);
      return;
    }
    const res = state.showResources ? hitResource(wx, wy) : null;
    if (res) {
      showHtmlTooltip(`<strong>${res.name}</strong><br>${res.detail}`, e.clientX, e.clientY);
      return;
    }
    const ln = layersMgr.hitLine(wx, wy, cam.scale);
    if (ln) {
      showHtmlTooltip(`<strong>${ln.title}</strong><br><span class="muted">${ln.kind}</span><br>${ln.note}`, e.clientX, e.clientY);
      return;
    }
    const cell = w.grid.cellAt(wx, wy);
    if (cell !== state.hoverCell) {
      state.hoverCell = cell;
      requestDraw();
    }
    if (cell >= 0 && w.raw.owner[cell] >= 0) showCellTooltip(cell, w, state, e.clientX, e.clientY);
    else hideTooltip();
  });

  canvas.addEventListener("pointerup", (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2 && gestureZoom) {
      gestureZoom = false;
      requestDraw();
    }
    if (drag && !drag.moved && pointers.size === 0) {
      if (state.rulerMode || e.shiftKey) {
        const [wx, wy] = cam.toWorld(e.clientX, e.clientY);
        ruler.handlePoint(wx, wy);
      } else {
        const bCity = hitBanner(e.clientX, e.clientY);
        if (bCity) {
          selectCity(bCity, true);
        } else {
          const [wx, wy] = cam.toWorld(e.clientX, e.clientY);
          const cell = w.grid.cellAt(wx, wy);
          if (cell >= 0 && w.raw.owner[cell] >= 0) {
            const di = w.raw.district?.[cell] ?? -1;
            const ui = w.raw.upazila?.[cell] ?? -1;
            const selectedUpa = cam.scale >= 1.75 && ui >= 0 ? w.upazilaCenters?.get(ui) || null : null;
            if (di >= 0) {
              const dName = w.raw.districtNames?.[di] || "";
              const distCity = cityByName.get(dName.toLowerCase());
              if (distCity) {
                const openAssets: CityTab | null = selectedUpa && state.selectedCity?.id === distCity.id ? "assets" : null;
                selectCity(distCity, true, selectedUpa, openAssets);
              } else selectDivision(w.raw.owner[cell], true);
            } else {
              selectDivision(w.raw.owner[cell], true);
            }
          } else {
            clearSelection();
          }
        }
      }
    }
    drag = null;
    canvas.classList.remove("dragging");
  });

  canvas.addEventListener("pointerleave", () => {
    if (!drag) {
      state.hoverCell = -1;
      hideTooltip();
      requestDraw();
    }
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    triggerWheelZoom(e.deltaY, e.deltaMode, e.clientX, e.clientY);
  }, { passive: false });

  // --- Keyboard Shortcuts ---
  const quickOrder = ["density", "gdp_density", "industrial", "literacy", "poverty", "flood_exposure"];
  window.addEventListener("keydown", (e) => {
    const tgt = e.target as HTMLElement | null;
    if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA")) return;
    if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      search.focus();
    } else if (e.key === "Escape") {
      pedia.close();
      help.close();
      yieldReport.close();
      const yp = document.getElementById("yields-pop");
      if (yp) yp.hidden = true;
      closeMobileMenu();
      advisors.close();
      lensUi.closePicker();
      layersMgr.closePop();
      share.close();
      ruler.clear(true);
      if (state.floodLevelM > 0) {
        state.floodLevelM = 0;
        lensUi.refresh();
      }
      clearSelection();
    } else if (e.key.toLowerCase() === "d") {
      ruler.toggle();
    } else if (e.key.toLowerCase() === "a") {
      document.getElementById("btn-advisors")?.click();
    } else if (e.key === "?") {
      if (help.isOpen()) help.close();
      else help.open();
    } else if (e.key.toLowerCase() === "r") {
      document.getElementById("btn-res")?.click();
    } else if (e.key.toLowerCase() === "i") {
      const on = layersMgr.toggleAll();
      showToast(on ? "Strategic layers shown" : "Strategic layers hidden");
    } else if (e.key.toLowerCase() === "m") {
      mmBtn.click();
    } else if (e.key.toLowerCase() === "h") {
      resetHome(true);
    } else if (e.key === "+" || e.key === "=") {
      triggerWheelZoom(-125, 0, cam.w / 2, cam.h / 2);
    } else if (e.key === "-") {
      triggerWheelZoom(125, 0, cam.w / 2, cam.h / 2);
    } else if (e.key === "0") {
      lensUi.selectLens(null);
    } else if (/^[1-6]$/.test(e.key)) {
      const l = lensById.get(quickOrder[Number(e.key) - 1]);
      if (l) lensUi.selectLens(l);
    }
  });

  // Boot! Keep the "Bangladesh Data-Pedia" splash briefly visible then fade smoothly.
  resize();
  if (!url.applyFromHash()) {
    resetHome(false);
  }
  requestDraw();
  const loadEl = document.getElementById("loading")!;
  window.setTimeout(() => {
    loadEl.style.transition = "opacity 0.25s ease";
    loadEl.style.opacity = "0";
    window.setTimeout(() => { loadEl.hidden = true; }, 260);
  }, 380);

  // Register Offline PWA Service Worker (gracefully ignored in unsupported/file:// contexts)
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => { /* ignore */ });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  const el = document.getElementById("loading");
  if (el) el.textContent = `Survey failed: ${err instanceof Error ? err.message : String(err)}`;
});
