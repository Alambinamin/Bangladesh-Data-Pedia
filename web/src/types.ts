// Shared TypeScript interfaces for BD-Pedia (Bangladesh Data-Pedia).

export type RGB = [number, number, number];
export type Point2D = [number, number];
export type Lang = "en" | "bn";
export type CensusYear = 1991 | 2001 | 2011 | 2022;

export interface GridSpec {
  radius: number;
  cols: number;
  rows: number;
}

export interface GridRange {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

export interface HexGrid {
  R: number;
  W: number;
  H: number;
  cols: number;
  rows: number;
  size: number;
  corners: Point2D[];
  cx(i: number): number;
  cy(i: number): number;
  neighbour(i: number, d: number): number;
  cellAt(x: number, y: number): number;
  range(x0: number, y0: number, x1: number, y1: number): GridRange;
}

export interface RiverPath {
  name: string;
  width: number;
  pts: Point2D[];
}

export interface WorldPctRaw {
  forest: (number | null)[];
  crop: (number | null)[];
  built: (number | null)[];
  wet: (number | null)[];
}

export interface WorldJson {
  format?: string;
  name: string;
  grid: GridSpec;
  width: number;
  height: number;
  states: string[];
  owner: number[];
  bdIdx?: number[];
  district?: number[];
  districtNames?: string[];
  upazila?: number[];
  upazilaNames?: string[];
  elev: number[];
  water: number[];
  relief: number[];
  cover: number[];
  pct?: WorldPctRaw;
  rivers?: RiverPath[];
  lenses?: Record<string, (number | null)[]>;
}

export interface WorldRaw extends Omit<WorldJson, "district" | "upazila"> {
  district?: Int16Array | number[];
  upazila?: Int16Array | number[];
}

export interface Yields {
  food: number;
  production: number;
  gold: number;
  science: number;
  culture: number;
  [key: string]: number;
}

export interface ReligionSplit {
  muslim: number;
  hindu: number;
  buddhist: number;
  christian: number;
  other: number;
  minorityPct: number;
  dominant: string;
}

export interface City {
  id: string;
  name: string;
  nameBn?: string;
  division: string;
  divisionBn?: string;
  stateIdx: number;
  x: number;
  y: number;
  cell: number;
  pop: number;
  pop1991: number;
  pop2001: number;
  pop2011: number;
  growth11_22: number;
  areaKm2: number;
  density: number;
  literacy: number;
  poverty: number;
  extremePoverty: number;
  mpi?: number;
  mpiHeadcount?: number;
  workingAgePct: number;
  youthPct: number;
  ageCohorts?: number[];
  cityType?: string;
  upazilas: number;
  seats: number;
  est: number;
  capital?: boolean;
  nationalCapital?: boolean;
  yields: Yields;
  districts: string[];
  rank: number;
  laborForce?: number;
  unemployed?: number;
  unemploymentRate?: number;
  informalShare?: number;
  religion?: ReligionSplit;
  urbanPct?: number;
  internetPct?: number;
  puccaHousingPct?: number;
  remitUsdM?: number;
  remitPerCapita?: number;
  healthBeds10k?: number;
  sectors?: Record<string, number>;
  peers?: string[];
}

export interface StateDiv {
  id: number;
  name: string;
  nameBn?: string;
  capital: string;
  pop: number;
  pop1991: number;
  pop2001: number;
  pop2011: number;
  areaKm2: number;
  districtsCount: number;
  literacy: number;
  poverty: number;
  extremePoverty: number;
  mpi?: number;
  mpiHeadcount?: number;
  laborForce?: number;
  unemployed?: number;
  unemploymentRate?: number;
  informalMillions?: number;
  yields: Yields;
  topDistricts: string[];
}

export interface YieldDef {
  key: string;
  label: string;
  emoji: string;
  color: string;
  unit?: string;
  description?: string;
}

export interface NationLabor {
  unemploymentRate?: number;
  bbsLfs2022Rate?: number;
  urbanRate?: number;
  ruralRate?: number;
  youthUnemp?: number;
  gradUnemp?: number;
  lfpr?: number;
  informalPct?: number;
  vulnerablePct?: number;
  history?: { year: string; rate: number }[];
}

export interface NationData {
  name: string;
  turn?: string;
  population: number;
  census2022: number;
  gdpUsd: number;
  gdpPerCapita: number;
  remittancesUsd?: number;
  internetPct?: number;
  broadbandPer100?: number;
  hospitalBedsPer1k?: number;
  physiciansPer1k?: number;
  elecKwhPerCapita?: number;
  labor?: NationLabor;
  yields: YieldDef[];
}

export interface LensGroup {
  id: string;
  label: string;
}

export interface LensDef {
  id: string;
  group: string;
  label: string;
  unit: string;
  scale?: "log" | "linear";
  stops: number[];
  colors: string[];
  method?: "direct" | "calibrated";
  granularity?: string;
  source?: string;
  note?: string;
}

export interface LensFile {
  vintage: string;
  groups: LensGroup[];
  lenses: LensDef[];
}

export interface UpazilaRecord {
  name: string;
  nameBn?: string;
  pop: number;
  workingAgePct: number;
  youthPct: number;
  x?: number;
  y?: number;
}

export type UpazilaMap = Record<string, UpazilaRecord[]>;

export interface UpazilaCenter {
  id: number;
  name: string;
  districtIdx: number;
  x: number;
  y: number;
  hexCount: number;
  meanElev: number;
  maxElev: number;
  meanFlood: number;
  cropPct: number;
  forestPct: number;
  builtPct: number;
  wetPct: number;
}

export interface DistrictStats {
  hexCount: number;
  meanElev: number;
  maxElev: number;
  meanFlood: number;
  croplandPct: number;
  forestPct: number;
  wetlandPct: number;
  teaPct: number;
  urbanPct: number;
  satelliteBacked: boolean;
}

export interface StateCenter {
  id: number;
  name: string;
  x: number;
  y: number;
  rgb: RGB;
}

export interface ResourceItem {
  id?: string;
  name: string;
  type: string;
  kind?: string;
  fuel?: string;
  capacityMw?: number | null;
  district?: string;
  x: number;
  y: number;
  detail: string;
}

export interface ResourceTypeMeta {
  id: string;
  name: string;
  color: string;
  emoji?: string;
  group?: string;
}

export interface ResourcesFile {
  types: ResourceTypeMeta[];
  items: ResourceItem[];
}

export interface InfraItem {
  name: string;
  kind: string;
  emoji: string;
  x: number;
  y: number;
  note: string;
}

export interface WonderItem {
  name: string;
  emoji: string;
  x: number;
  y: number;
  note: string;
}

export interface MilitaryItem {
  name: string;
  role: string;
  x: number;
  y: number;
  note: string;
}

export interface TradeRoute {
  from: string;
  to: string;
  label: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface CycloneTrack {
  name: string;
  season: number;
  maxWindKt: number;
  cat?: string;
  note?: string;
  pts: Point2D[];
}

export interface PolylineItem {
  name?: string;
  kind?: string;
  pts: Point2D[];
  box?: [number, number, number, number];
}

export interface ProtectedZone {
  name: string;
  kind: string;
  x: number;
  y: number;
  r: number;
}

export interface SourceEntry {
  name: string;
  agency?: string;
  year?: string;
  url?: string;
  method?: string;
  note: string;
}

export interface FloodOverlayData {
  levelM: number;
  cells: number[];
  path: Path2D | null;
  landPct: number;
  popM: number;
  cropPct: number;
}

export interface PreparedWorld {
  raw: WorldRaw;
  grid: HexGrid;
  cities: City[];
  cityByCell: Map<number, City>;
  cityByName: Map<string, City>;
  cellsByDistrict: Map<number, number[]>;
  upaBnByDist: Map<string, Map<string, string>>;
  distScale: Record<1991 | 2001 | 2011, Float32Array>;
  stateCenters: StateCenter[];
  districtBorderSegs: Map<string, number[]>;
  upazilaBorderSegs: Map<number, number[]>;
  districtBorderPaths: Map<string, Path2D>;
  upazilaBorderPaths: Map<number, Path2D>;
  upazilaCenters: Map<number, UpazilaCenter>;
  districtStats: Map<string, DistrictStats>;
  resources: ResourcesFile | null;
  shadeK: Float32Array;
  stateColor: string[];
  stateRgb: RGB[];
  bands: Map<number, number[]>;
  bandPaths: Map<number, Path2D>;
  stateLines: number[];
  districtLines: number[];
  upazilaLines: number[];
  nationLines: number[];
  coastLines: number[];
  foreignCoast: number[];
  statePath: Path2D | null;
  districtPath: Path2D | null;
  upazilaPath: Path2D | null;
  nationPath: Path2D | null;
  coastPath: Path2D | null;
  foreignCoastPath: Path2D | null;
  terrainColors: (RGB | null)[];
  terrainCss: (string | null)[];
  lensCache: Map<string, (RGB | null)[]>;
  lensCssCache: Map<string, (string | null)[]>;
  bdHexIndices: number[];
  bdHexPop: Float32Array;
  totalCropWeight: number;
  floodCache: Map<number, FloodOverlayData>;
}

export interface RulerState {
  a: Point2D | null;
  b: Point2D | null;
}

export interface BannerBounds {
  x0: number;
  x1: number;
}

export interface AppState {
  cities: City[];
  lens: LensDef | null;
  censusYear: CensusYear;
  hoverCell: number;
  selectedCity: City | null;
  selectedState: number | null;
  selectedUpazila: number | null;
  selectedUpazilaName: string | null;
  showResources: boolean;
  floodLevelM: number;
  rulerMode: boolean;
  ruler: RulerState | null;
  highlight: { cities?: City[]; point?: { x: number; y: number; label?: string }; color?: string } | null;
  resourceFilter: { types?: Set<string> } | null;
  bannerBounds: BannerBounds | null;
}

export interface Viewport {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  s: number;
  dpr: number;
  cssW: number;
  cssH: number;
}

export interface ResourceHit {
  x: number;
  y: number;
  r: number;
  item: ResourceItem;
}

export interface BannerHit {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  sx: number;
  sy: number;
  city: City;
}

export interface StaticLayer {
  id: string;
  z?: number;
  visible: () => boolean;
  sig: () => string;
  draw: (ctx: CanvasRenderingContext2D, vp: Viewport, w: PreparedWorld, app?: AppBus | null) => void;
}

export interface OverlayLayer {
  id?: string;
  z?: number;
  visible?: () => boolean;
  draw: (ctx: CanvasRenderingContext2D, cam: CameraView, app?: AppBus | null) => void;
}

export interface CameraView {
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
  minScale: number;
  maxScale: number;
  worldW: number;
  worldH: number;
  moving: boolean;
  flight: { x0: number; y0: number; s0: number; x1: number; y1: number; s1: number; t: number; dur: number } | null;
  view(): { x0: number; y0: number; x1: number; y1: number };
  toScreen(wx: number, wy: number): Point2D;
  toWorld(sx: number, sy: number): Point2D;
  centerOn(wx: number, wy: number, scale?: number | null): void;
  flyTo(wx: number, wy: number, scale?: number | null, duration?: number): void;
}

export interface AppBus {
  emit: (event: string, payload?: unknown) => void;
  on: (event: string, fn: (payload?: unknown) => void) => () => void;
  mode?: string;
  setMode?: (mode: string) => void;
}
