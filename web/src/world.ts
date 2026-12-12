// Derived, render-ready data computed once from world.json (unpacks dense-v2 Bangladesh arrays + lens colors on demand).
import { makeGrid, hash01 } from "./hex";
import { css, mix, shade, rampColor, parseHex, STATE_PALETTE } from "./color";
import type {
  CensusYear,
  City,
  DistrictStats,
  FloodOverlayData,
  LensDef,
  PreparedWorld,
  ResourcesFile,
  RGB,
  StateCenter,
  UpazilaCenter,
  UpazilaMap,
  WorldJson,
  WorldRaw,
} from "./types";

export const WATER = -1;
export const FOREIGN = -2;

// Base terrain cover colors: 3=forest/mangrove, 5=grass, 6=tea/pasture, 7=cropland/paddy, 8=wetland/haor, 9=developed/urban
const COVER_RGB: Record<number, RGB> = {
  0: [48, 86, 62],
  3: [34, 88, 52],
  5: [92, 126, 64],
  6: [68, 120, 62],
  7: [84, 122, 62],
  8: [40, 102, 110],
  9: [112, 106, 94],
};

function unpackDenseWorld(raw: WorldJson): WorldRaw {
  const n = raw.grid.cols * raw.grid.rows;
  if (raw.format !== "dense-v2" || !raw.bdIdx) {
    return raw as WorldRaw;
  }
  const bdIdx = raw.bdIdx;
  const unpackInt = (src: number[] | undefined, fill = -1): Int16Array => {
    const out = new Int16Array(n).fill(fill);
    if (src) {
      for (let k = 0; k < bdIdx.length; k++) out[bdIdx[k]] = src[k] ?? fill;
    }
    return out;
  };
  const unpackNullable = (src: (number | null)[] | undefined): (number | null)[] => {
    const out = new Array<number | null>(n).fill(null);
    if (src) {
      for (let k = 0; k < bdIdx.length; k++) out[bdIdx[k]] = src[k] ?? null;
    }
    return out;
  };
  const lenses: Record<string, (number | null)[]> = {};
  for (const [lid, arr] of Object.entries(raw.lenses || {})) {
    lenses[lid] = unpackNullable(arr);
  }
  const pct = raw.pct
    ? {
        forest: unpackNullable(raw.pct.forest),
        crop: unpackNullable(raw.pct.crop),
        built: unpackNullable(raw.pct.built),
        wet: unpackNullable(raw.pct.wet),
      }
    : undefined;
  return {
    ...raw,
    district: unpackInt(raw.district, -1),
    upazila: unpackInt(raw.upazila, -1),
    pct,
    lenses,
  };
}

export function baseTerrainColor(i: number, w: PreparedWorld): RGB | null {
  const { water, relief, cover, elev, owner } = w.raw;
  if (water[i] || owner[i] === WATER) return null;
  let rgb: RGB = COVER_RGB[cover[i]] || COVER_RGB[7];
  if (owner[i] === FOREIGN) {
    rgb = mix(rgb, [32, 42, 52], 0.52);
  } else {
    const j = (hash01(i, 11) - 0.5) * 0.08;
    const eBoost = Math.min(0.28, (elev[i] || 0) / 800);
    if (relief[i] >= 2) rgb = mix(rgb, [132, 114, 84], 0.35 + eBoost);
    else if (relief[i] === 1) rgb = mix(rgb, [104, 116, 74], 0.22);
    rgb = shade(rgb, w.shadeK[i] + j);
  }
  return rgb;
}

export function getDensityScale(w: PreparedWorld, cell: number, censusYear: CensusYear | number): number {
  if (!censusYear || censusYear === 2022) return 1;
  const di = w.raw.district?.[cell] ?? -1;
  if (di < 0 || !w.distScale) return 1;
  if (censusYear === 1991 || censusYear === 2001 || censusYear === 2011) {
    return w.distScale[censusYear][di] || 1;
  }
  return 1;
}

export function applyLens(w: PreparedWorld, lens: LensDef | null, censusYear: CensusYear = 2022): (RGB | null)[] {
  const n = w.grid.size;
  const out = new Array<RGB | null>(n);
  if (!lens) {
    for (let i = 0; i < n; i++) out[i] = baseTerrainColor(i, w);
    return out;
  }
  const arr = w.raw.lenses?.[lens.id];
  const scaleDensity = lens.id === "density" && censusYear !== 2022;
  const stops = lens.scale === "log" ? lens.stops.map((v) => Math.log10(Math.max(1e-6, v))) : lens.stops;
  for (let i = 0; i < n; i++) {
    const o = w.raw.owner[i];
    if (o === WATER) { out[i] = null; continue; }
    if (o === FOREIGN) { out[i] = [26, 36, 46]; continue; }
    let rawVal = arr ? arr[i] : null;
    if (rawVal == null) { out[i] = [36, 48, 58]; continue; }
    if (scaleDensity) rawVal *= getDensityScale(w, i, censusYear);
    const v = lens.scale === "log" ? Math.log10(Math.max(1e-6, rawVal)) : rawVal;
    const rgb = rampColor(v, stops, lens.colors);
    out[i] = rgb ? shade(rgb, w.shadeK[i] * 0.55) : [36, 48, 58];
  }
  return out;
}

export function prepareWorld(
  worldJson: WorldJson,
  cities: City[],
  extras: { resources?: ResourcesFile | null; upazilas?: UpazilaMap | null } = {},
): PreparedWorld {
  const world = unpackDenseWorld(worldJson);
  const grid = makeGrid(world.grid);
  const n = grid.size;
  const { owner, elev, water } = world;

  // NW hill-shading from neighbor elevation differences
  const shadeK = new Float32Array(n);
  const e = (j: number, fallback: number): number => (j < 0 || water[j] ? fallback : elev[j]);
  for (let i = 0; i < n; i++) {
    if (water[i]) continue;
    const z = elev[i];
    const dzx = e(grid.neighbour(i, 0), z) - e(grid.neighbour(i, 3), z);
    const north = (e(grid.neighbour(i, 4), z) + e(grid.neighbour(i, 5), z)) / 2;
    const south = (e(grid.neighbour(i, 1), z) + e(grid.neighbour(i, 2), z)) / 2;
    const illum = dzx / (2 * grid.W) + (south - north) / (3 * grid.R);
    shadeK[i] = Math.max(-0.32, Math.min(0.32, illum * 0.045));
  }

  // Greedy graph coloring for Bangladesh's 8 Divisions
  const nStates = world.states.length;
  const adj = Array.from({ length: nStates }, () => new Set<number>());
  for (let i = 0; i < n; i++) {
    if (owner[i] < 0) continue;
    for (let d = 0; d < 3; d++) {
      const j = grid.neighbour(i, d);
      if (j >= 0 && owner[j] >= 0 && owner[j] !== owner[i]) {
        adj[owner[i]].add(owner[j]);
        adj[owner[j]].add(owner[i]);
      }
    }
  }
  const stateColor = new Array<string>(nStates);
  const order = [...Array(nStates).keys()].sort((a, b) => adj[b].size - adj[a].size);
  for (const s of order) {
    const used = new Set([...adj[s]].map((t) => stateColor[t]).filter(Boolean));
    let k = (s * 3) % STATE_PALETTE.length;
    for (let m = 0; m < STATE_PALETTE.length && used.has(STATE_PALETTE[k]); m++) {
      k = (k + 1) % STATE_PALETTE.length;
    }
    stateColor[s] = STATE_PALETTE[k];
  }

  // Batched border segments
  const bands = new Map<number, number[]>();
  const stateLines: number[] = [];
  const nationLines: number[] = [];
  const coastLines: number[] = [];
  const foreignCoast: number[] = [];
  const INSET = 0.16;
  for (let i = 0; i < n; i++) {
    const o = owner[i];
    if (o < 0) {
      if (o === FOREIGN) {
        const cx = grid.cx(i);
        const cy = grid.cy(i);
        for (let d = 0; d < 6; d++) {
          const j = grid.neighbour(i, d);
          if (j < 0 || owner[j] !== WATER) continue;
          const [ax, ay] = grid.corners[d];
          const [bx, by] = grid.corners[(d + 1) % 6];
          foreignCoast.push(cx + ax, cy + ay, cx + bx, cy + by);
        }
      }
      continue;
    }
    const cx = grid.cx(i);
    const cy = grid.cy(i);
    for (let d = 0; d < 6; d++) {
      const j = grid.neighbour(i, d);
      const oj = j < 0 ? WATER : owner[j];
      if (oj === o) continue;
      const [ax, ay] = grid.corners[d];
      const [bx, by] = grid.corners[(d + 1) % 6];
      const seg = [cx + ax, cy + ay, cx + bx, cy + by];
      let bArr = bands.get(o);
      if (!bArr) { bArr = []; bands.set(o, bArr); }
      bArr.push(...seg, cx + ax * (1 - INSET), cy + ay * (1 - INSET), cx + bx * (1 - INSET), cy + by * (1 - INSET));
      if (oj >= 0) {
        if (j > i) stateLines.push(...seg);
      } else if (oj === FOREIGN) {
        nationLines.push(...seg);
      } else {
        coastLines.push(...seg);
      }
    }
  }

  // District & Upazila border segments + per-district outer border polygons + hex terrain stats
  const dNames = world.districtNames || [];
  const uNames = world.upazilaNames || [];
  const districtLines: number[] = [];
  const upazilaLines: number[] = [];
  const districtBorderSegs = new Map<string, number[]>();
  const upazilaBorderSegs = new Map<number, number[]>();
  const distStatsAcc = new Map<string, {
    count: number; sumElev: number; maxElev: number; sumFlood: number;
    sumCrop: number; sumForest: number; sumBuilt: number; sumWet: number; satCount: number;
    coverCounts: Record<number, number>;
  }>();
  const cellsByDistrict = new Map<number, number[]>();
  const upaAcc = new Map<number, {
    id: number; name: string; districtIdx: number; sx: number; sy: number; cnt: number;
    sumElev: number; maxElev: number; sumFlood: number;
    sumCrop: number; sumForest: number; sumBuilt: number; sumWet: number; satCnt: number;
  }>();
  const stateAcc = new Map<number, { sx: number; sy: number; cnt: number }>();
  const distArr = world.district || [];
  const upaArr = world.upazila || [];
  const floodArr = world.lenses?.flood_exposure || [];
  const elevArr = world.elev || [];
  const covArr = world.cover || [];
  const pctObj = world.pct || null;

  for (let i = 0; i < n; i++) {
    const o = owner[i];
    if (o < 0) continue;
    const cx = grid.cx(i);
    const cy = grid.cy(i);

    let sa = stateAcc.get(o);
    if (!sa) stateAcc.set(o, (sa = { sx: 0, sy: 0, cnt: 0 }));
    sa.sx += cx; sa.sy += cy; sa.cnt += 1;

    const di = distArr[i] ?? -1;
    if (di >= 0) {
      let cList = cellsByDistrict.get(di);
      if (!cList) cellsByDistrict.set(di, (cList = []));
      cList.push(i);
    }
    const dName = di >= 0 ? dNames[di] : null;
    if (dName) {
      let ds = distStatsAcc.get(dName);
      if (!ds) distStatsAcc.set(dName, (ds = { count: 0, sumElev: 0, maxElev: 0, sumFlood: 0, sumCrop: 0, sumForest: 0, sumBuilt: 0, sumWet: 0, satCount: 0, coverCounts: {} }));
      ds.count += 1;
      const el = elevArr[i] || 0;
      ds.sumElev += el;
      if (el > ds.maxElev) ds.maxElev = el;
      ds.sumFlood += floodArr[i] || 0;
      if (pctObj && pctObj.crop?.[i] != null) {
        ds.sumCrop += pctObj.crop[i] || 0;
        ds.sumForest += pctObj.forest[i] || 0;
        ds.sumBuilt += pctObj.built[i] || 0;
        ds.sumWet += pctObj.wet[i] || 0;
        ds.satCount += 1;
      }
      const cv = covArr[i] || 7;
      ds.coverCounts[cv] = (ds.coverCounts[cv] || 0) + 1;
    }

    const ui = upaArr[i] ?? -1;
    if (ui >= 0) {
      let ua = upaAcc.get(ui);
      if (!ua) upaAcc.set(ui, (ua = { id: ui, name: uNames[ui] || "", districtIdx: di, sx: 0, sy: 0, cnt: 0, sumElev: 0, maxElev: 0, sumFlood: 0, sumCrop: 0, sumForest: 0, sumBuilt: 0, sumWet: 0, satCnt: 0 }));
      ua.sx += cx; ua.sy += cy; ua.cnt += 1;
      const el = elevArr[i] || 0;
      ua.sumElev += el;
      if (el > ua.maxElev) ua.maxElev = el;
      ua.sumFlood += floodArr[i] || 0;
      if (pctObj && pctObj.crop?.[i] != null) {
        ua.sumCrop += pctObj.crop[i] || 0;
        ua.sumForest += pctObj.forest[i] || 0;
        ua.sumBuilt += pctObj.built[i] || 0;
        ua.sumWet += pctObj.wet[i] || 0;
        ua.satCnt += 1;
      }
    }

    for (let d = 0; d < 6; d++) {
      const j = grid.neighbour(i, d);
      const oj = j < 0 ? WATER : owner[j];
      const dj = j < 0 || oj < 0 ? -1 : (distArr[j] ?? -1);
      const uj = j < 0 || oj < 0 ? -1 : (upaArr[j] ?? -1);
      if (dj !== di) {
        const [ax, ay] = grid.corners[d];
        const [bx, by] = grid.corners[(d + 1) % 6];
        const seg = [cx + ax, cy + ay, cx + bx, cy + by];
        if (dName) {
          let dSegs = districtBorderSegs.get(dName);
          if (!dSegs) { dSegs = []; districtBorderSegs.set(dName, dSegs); }
          dSegs.push(...seg);
        }
        if (d < 3 && j >= 0 && oj === o) {
          districtLines.push(...seg);
        }
      }
      if (ui >= 0 && uj !== ui) {
        const [ax, ay] = grid.corners[d];
        const [bx, by] = grid.corners[(d + 1) % 6];
        const seg = [cx + ax, cy + ay, cx + bx, cy + by];
        let uSegs = upazilaBorderSegs.get(ui);
        if (!uSegs) { uSegs = []; upazilaBorderSegs.set(ui, uSegs); }
        uSegs.push(...seg);
        if (d < 3 && j >= 0 && dj === di && uj >= 0) {
          upazilaLines.push(...seg);
        }
      }
    }
  }

  const upazilaCenters = new Map<number, UpazilaCenter>();
  for (const ua of upaAcc.values()) {
    const sc = Math.max(1, ua.satCnt);
    upazilaCenters.set(ua.id, {
      id: ua.id,
      name: ua.name,
      districtIdx: ua.districtIdx,
      x: ua.sx / ua.cnt,
      y: ua.sy / ua.cnt,
      hexCount: ua.cnt,
      meanElev: Math.round(ua.sumElev / ua.cnt),
      maxElev: ua.maxElev,
      meanFlood: Math.round(ua.sumFlood / ua.cnt),
      cropPct: ua.satCnt ? Math.round(ua.sumCrop / sc) : 0,
      forestPct: ua.satCnt ? Math.round(ua.sumForest / sc) : 0,
      builtPct: ua.satCnt ? Math.round(ua.sumBuilt / sc) : 0,
      wetPct: ua.satCnt ? Math.round(ua.sumWet / sc) : 0,
    });
  }

  const stateCenters: StateCenter[] = [];
  for (const [sIdx, sa] of stateAcc.entries()) {
    stateCenters.push({
      id: sIdx,
      name: world.states[sIdx],
      x: sa.sx / sa.cnt,
      y: sa.sy / sa.cnt,
      rgb: parseHex(stateColor[sIdx]),
    });
  }

  const districtStats = new Map<string, DistrictStats>();
  for (const [dName, ds] of distStatsAcc.entries()) {
    const cnt = Math.max(1, ds.count);
    const pct = (code: number) => Math.round(((ds.coverCounts[code] || 0) * 100) / cnt);
    const hasSat = ds.satCount > 0;
    const sCnt = Math.max(1, ds.satCount);
    districtStats.set(dName, {
      hexCount: ds.count,
      meanElev: Math.round(ds.sumElev / cnt),
      maxElev: ds.maxElev,
      meanFlood: Math.round(ds.sumFlood / cnt),
      croplandPct: hasSat ? Math.round(ds.sumCrop / sCnt) : pct(7),
      forestPct: hasSat ? Math.round(ds.sumForest / sCnt) : pct(3),
      wetlandPct: hasSat ? Math.max(pct(8), Math.round(ds.sumWet / sCnt)) : pct(8),
      teaPct: pct(6),
      urbanPct: hasSat ? Math.round(ds.sumBuilt / sCnt) : pct(9),
      satelliteBacked: hasSat,
    });
  }

  const cityByCell = new Map<number, City>();
  for (const c of cities) {
    if (c.cell >= 0) cityByCell.set(c.cell, c);
  }

  const cityByName = new Map<string, City>(cities.map((c) => [c.name, c]));
  const distScale: Record<1991 | 2001 | 2011, Float32Array> = {
    1991: new Float32Array(dNames.length).fill(1),
    2001: new Float32Array(dNames.length).fill(1),
    2011: new Float32Array(dNames.length).fill(1),
  };
  for (let di = 0; di < dNames.length; di++) {
    const c = cityByName.get(dNames[di]);
    if (c && c.pop > 0) {
      if (c.pop1991) distScale[1991][di] = c.pop1991 / c.pop;
      if (c.pop2001) distScale[2001][di] = c.pop2001 / c.pop;
      if (c.pop2011) distScale[2011][di] = c.pop2011 / c.pop;
    }
  }

  // Precompute per-hex estimated population & Bangladesh cell list for fast Flood Simulator impact stats
  const bdHexIndices: number[] = [];
  const bdHexPop = new Float32Array(n);
  const densArr = world.lenses?.density || [];
  let totalCropWeight = 0;
  for (let di = 0; di < dNames.length; di++) {
    const cells = cellsByDistrict.get(di);
    const cObj = cityByName.get(dNames[di]);
    if (!cells?.length || !cObj) continue;
    let sumD = 0;
    for (let k = 0; k < cells.length; k++) sumD += densArr[cells[k]] || cObj.density || 1;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k];
      bdHexIndices.push(i);
      bdHexPop[i] = ((densArr[i] || cObj.density || 1) / Math.max(1, sumD)) * cObj.pop;
      totalCropWeight += pctObj?.crop?.[i] ?? 0;
    }
  }

  const hasPath2D = typeof Path2D !== "undefined";
  const segsToPath = (segs: number[] | undefined): Path2D | null => {
    if (!hasPath2D || !segs?.length) return null;
    const p = new Path2D();
    for (let i = 0; i < segs.length; i += 4) {
      p.moveTo(segs[i], segs[i + 1]);
      p.lineTo(segs[i + 2], segs[i + 3]);
    }
    return p;
  };
  const bandPaths = new Map<number, Path2D>();
  if (hasPath2D) {
    for (const [sIdx, quads] of bands.entries()) {
      const p = new Path2D();
      for (let i = 0; i < quads.length; i += 8) {
        p.moveTo(quads[i], quads[i + 1]);
        p.lineTo(quads[i + 2], quads[i + 3]);
        p.lineTo(quads[i + 6], quads[i + 7]);
        p.lineTo(quads[i + 4], quads[i + 5]);
        p.closePath();
      }
      bandPaths.set(sIdx, p);
    }
  }
  const districtBorderPaths = new Map<string, Path2D>();
  for (const [dName, segs] of districtBorderSegs.entries()) {
    const p = segsToPath(segs);
    if (p) districtBorderPaths.set(dName, p);
  }
  const upazilaBorderPaths = new Map<number, Path2D>();
  for (const [ui, segs] of upazilaBorderSegs.entries()) {
    const p = segsToPath(segs);
    if (p) upazilaBorderPaths.set(ui, p);
  }

  const toCssArray = (cols: (RGB | null)[]) => cols.map((c) => (c ? css(c) : null));
  const upaBnByDist = new Map<string, Map<string, string>>();

  const w: PreparedWorld = {
    raw: world,
    grid,
    cities,
    cityByCell,
    cityByName,
    cellsByDistrict,
    upaBnByDist,
    distScale,
    stateCenters,
    districtBorderSegs,
    upazilaBorderSegs,
    districtBorderPaths,
    upazilaBorderPaths,
    upazilaCenters,
    districtStats,
    resources: null,
    shadeK,
    stateColor,
    stateRgb: stateColor.map(parseHex),
    bands,
    bandPaths,
    stateLines,
    districtLines,
    upazilaLines,
    nationLines,
    coastLines,
    foreignCoast,
    statePath: segsToPath(stateLines),
    districtPath: segsToPath(districtLines),
    upazilaPath: segsToPath(upazilaLines),
    nationPath: segsToPath(nationLines),
    coastPath: segsToPath(coastLines),
    foreignCoastPath: segsToPath(foreignCoast),
    terrainColors: [],
    terrainCss: [],
    lensCache: new Map(),
    lensCssCache: new Map(),
    bdHexIndices,
    bdHexPop,
    totalCropWeight: Math.max(1, totalCropWeight),
    floodCache: new Map(),
  };
  hydrateWorldExtras(w, extras);
  w.terrainColors = applyLens(w, null);
  w.terrainCss = toCssArray(w.terrainColors);
  return w;
}

export function hydrateWorldExtras(
  w: PreparedWorld,
  extras: { resources?: ResourcesFile | null; upazilas?: UpazilaMap | null },
): void {
  if (extras.resources !== undefined) {
    w.resources = extras.resources || null;
  }
  if (extras.upazilas) {
    w.upaBnByDist.clear();
    for (const [dName, list] of Object.entries(extras.upazilas)) {
      const m = new Map<string, string>();
      for (const u of list || []) {
        if (u.nameBn) m.set(u.name.toLowerCase(), u.nameBn);
      }
      w.upaBnByDist.set(dName, m);
    }
  }
}

export function getFloodOverlayData(w: PreparedWorld, levelM: number): FloodOverlayData | null {
  if (!levelM || levelM <= 0) return null;
  const existing = w.floodCache.get(levelM);
  if (existing) return existing;
  const g = w.grid;
  const elev = w.raw.elev;
  const crop = w.raw.pct?.crop;
  const corners = g.corners;
  const hasP2D = typeof Path2D !== "undefined";
  const path = hasP2D ? new Path2D() : null;
  const cells: number[] = [];
  let floodedPop = 0;
  let floodedCrop = 0;
  for (let k = 0; k < w.bdHexIndices.length; k++) {
    const i = w.bdHexIndices[k];
    if (elev[i] <= levelM) {
      cells.push(i);
      floodedPop += w.bdHexPop[i];
      floodedCrop += crop?.[i] ?? 0;
      if (path) {
        const cx = g.cx(i);
        const cy = g.cy(i);
        path.moveTo(cx + corners[0][0], cy + corners[0][1]);
        for (let m = 1; m < 6; m++) path.lineTo(cx + corners[m][0], cy + corners[m][1]);
        path.closePath();
      }
    }
  }
  const out: FloodOverlayData = {
    levelM,
    cells,
    path,
    landPct: (cells.length * 100) / Math.max(1, w.bdHexIndices.length),
    popM: floodedPop / 1e6,
    cropPct: (floodedCrop * 100) / w.totalCropWeight,
  };
  w.floodCache.set(levelM, out);
  return out;
}

export function getColorsForLens(w: PreparedWorld, lens: LensDef | null, censusYear: CensusYear = 2022): (RGB | null)[] {
  if (!lens) return w.terrainColors;
  const key = lens.id === "density" ? `${lens.id}:${censusYear}` : lens.id;
  let cached = w.lensCache.get(key);
  if (!cached) {
    cached = applyLens(w, lens, censusYear);
    w.lensCache.set(key, cached);
  }
  return cached;
}

export function getCssColorsForLens(w: PreparedWorld, lens: LensDef | null, censusYear: CensusYear = 2022): (string | null)[] {
  if (!lens) return w.terrainCss;
  const key = lens.id === "density" ? `${lens.id}:${censusYear}` : lens.id;
  let cached = w.lensCssCache.get(key);
  if (!cached) {
    const arr = getColorsForLens(w, lens, censusYear);
    cached = arr.map((c) => (c ? css(c) : null));
    w.lensCssCache.set(key, cached);
  }
  return cached;
}
