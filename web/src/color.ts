// Color parsing, mixing, shading, color ramps, and graph-coloring palette for Divisions.
import type { RGB } from "./types";

export const STATE_PALETTE: readonly string[] = [
  "#2f6f6d", // deep teal (Sundarbans / Delta)
  "#3d5a80", // slate blue
  "#8c5a3c", // terracotta
  "#6b705c", // sage olive
  "#7b4b7a", // royal plum
  "#b58338", // ochre gold
  "#4a7c59", // forest green
  "#9e4747", // crimson clay
];

export function parseHex(hex: string): RGB {
  const s = hex.startsWith("#") ? hex.slice(1) : hex;
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function css(rgb: RGB, a = 1): string {
  const [r, g, b] = rgb;
  return a < 1 ? `rgba(${r | 0},${g | 0},${b | 0},${a})` : `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function shade(rgb: RGB, k: number): RGB {
  if (k >= 0) return mix(rgb, [255, 248, 224], k);
  return mix(rgb, [10, 18, 28], -k);
}

export function rampColor(val: number | null | undefined, stops: number[], colors: string[]): RGB | null {
  if (val == null || !Number.isFinite(val)) return null;
  if (val <= stops[0]) return parseHex(colors[0]);
  const last = stops.length - 1;
  if (val >= stops[last]) return parseHex(colors[last]);
  for (let i = 0; i < last; i++) {
    if (val <= stops[i + 1]) {
      const t = (val - stops[i]) / Math.max(1e-9, stops[i + 1] - stops[i]);
      return mix(parseHex(colors[i]), parseHex(colors[i + 1]), t);
    }
  }
  return parseHex(colors[last]);
}
