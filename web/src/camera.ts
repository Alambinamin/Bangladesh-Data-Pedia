// 2D pan/zoom camera in world km with smooth flights, cursor-anchored damped wheel zoom, and clamped bounds.
import type { CameraView, Point2D } from "./types";

interface FlightAnim {
  x0: number;
  y0: number;
  s0: number;
  x1: number;
  y1: number;
  s1: number;
  t: number;
  dur: number;
}

interface ZoomAnim {
  s1: number;
  sx: number;
  sy: number;
}

export class Camera implements CameraView {
  worldW: number;
  worldH: number;
  w = 1280;
  h = 800;
  x: number;
  y: number;
  scale = 1.0;
  minScale = 0.5;
  maxScale = 18.0;
  flight: FlightAnim | null = null;
  zoomAnim: ZoomAnim | null = null;

  constructor(worldW: number, worldH: number) {
    this.worldW = worldW;
    this.worldH = worldH;
    this.x = worldW / 2;
    this.y = worldH / 2;
  }

  get moving(): boolean {
    return this.flight !== null || this.zoomAnim !== null;
  }

  setViewport(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
  }

  clampScale(s: number): number {
    return Math.max(this.minScale, Math.min(this.maxScale, s));
  }

  clampPos(): void {
    const pad = 40;
    this.x = Math.max(-pad, Math.min(this.worldW + pad, this.x));
    this.y = Math.max(-pad, Math.min(this.worldH + pad, this.y));
  }

  view(): { x0: number; y0: number; x1: number; y1: number } {
    const hw = this.w / (2 * this.scale);
    const hh = this.h / (2 * this.scale);
    return { x0: this.x - hw, y0: this.y - hh, x1: this.x + hw, y1: this.y + hh };
  }

  toScreen(wx: number, wy: number): Point2D {
    return [(wx - this.x) * this.scale + this.w / 2, (wy - this.y) * this.scale + this.h / 2];
  }

  toWorld(sx: number, sy: number): Point2D {
    return [(sx - this.w / 2) / this.scale + this.x, (sy - this.h / 2) / this.scale + this.y];
  }

  panBy(dxScreen: number, dyScreen: number): void {
    this.flight = null;
    this.zoomAnim = null;
    this.x -= dxScreen / this.scale;
    this.y -= dyScreen / this.scale;
    this.clampPos();
  }

  private _zoomStep(nextScale: number, sx: number, sy: number): void {
    const [wx, wy] = this.toWorld(sx, sy);
    this.scale = this.clampScale(nextScale);
    this.x = wx - (sx - this.w / 2) / this.scale;
    this.y = wy - (sy - this.h / 2) / this.scale;
    this.clampPos();
  }

  zoomAt(factor: number, sx: number, sy: number): void {
    this.flight = null;
    this.zoomAnim = null;
    this._zoomStep(this.scale * factor, sx, sy);
  }

  queueWheelZoom(deltaY: number, deltaMode: number, sx: number, sy: number): void {
    this.flight = null;
    const scaleUnit = deltaMode === 1 ? 18 : deltaMode === 2 ? 120 : 1;
    const dy = Math.max(-180, Math.min(180, deltaY * scaleUnit));
    const factor = Math.exp(-dy * 0.0018);
    const base = this.zoomAnim ? this.zoomAnim.s1 : this.scale;
    this.zoomAnim = {
      s1: this.clampScale(base * factor),
      sx,
      sy,
    };
  }

  centerOn(wx: number, wy: number, scale: number | null = null): void {
    this.flight = null;
    this.zoomAnim = null;
    this.x = wx;
    this.y = wy;
    if (scale != null) this.scale = this.clampScale(scale);
    this.clampPos();
  }

  flyTo(wx: number, wy: number, scale: number | null = null, duration = 0.42): void {
    this.zoomAnim = null;
    const s1 = scale != null ? this.clampScale(scale) : this.scale;
    this.flight = {
      x0: this.x,
      y0: this.y,
      s0: this.scale,
      x1: wx,
      y1: wy,
      s1,
      t: 0,
      dur: duration,
    };
  }

  step(dt: number): boolean {
    if (this.zoomAnim) {
      const { s1, sx, sy } = this.zoomAnim;
      const clampedDt = Math.min(0.08, Math.max(0.001, dt));
      const alpha = 1 - Math.exp(-clampedDt * 20);
      const nextS = this.scale * Math.pow(s1 / this.scale, alpha);
      if (Math.abs(nextS / s1 - 1) < 0.0025) {
        this._zoomStep(s1, sx, sy);
        this.zoomAnim = null;
        return false;
      }
      this._zoomStep(nextS, sx, sy);
      return true;
    }
    if (!this.flight) return false;
    const f = this.flight;
    f.t = Math.min(1, f.t + Math.max(0.001, dt) / f.dur);
    const u = 1 - Math.pow(1 - f.t, 3);
    this.x = f.x0 + (f.x1 - f.x0) * u;
    this.y = f.y0 + (f.y1 - f.y0) * u;
    this.scale = f.s0 * Math.pow(f.s1 / f.s0, u);
    this.clampPos();
    if (f.t >= 1) {
      this.flight = null;
      return false;
    }
    return true;
  }
}
