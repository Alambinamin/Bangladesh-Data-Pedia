// Clickable minimap showing Bangladesh divisions + current camera viewport box.
import { css } from "../color";
import type { CameraView, PreparedWorld } from "../types";

export class Minimap {
  cv: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: PreparedWorld;
  cam: CameraView;
  onJump: (wx: number, wy: number) => void;
  bg: HTMLCanvasElement;
  ready = false;
  dpr: number;
  cssW: number;
  cssH: number;
  s: number;
  ox: number;
  oy: number;

  constructor(canvas: HTMLCanvasElement, w: PreparedWorld, cam: CameraView, onJump: (wx: number, wy: number) => void) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.w = w;
    this.cam = cam;
    this.onJump = onJump;
    this.bg = document.createElement("canvas");

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = 148;
    const cssH = 186;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    this.bg.width = canvas.width;
    this.bg.height = canvas.height;
    this.dpr = dpr;
    this.cssW = cssW;
    this.cssH = cssH;

    const sx = cssW / w.raw.width;
    const sy = cssH / w.raw.height;
    this.s = Math.min(sx, sy);
    this.ox = (cssW - w.raw.width * this.s) / 2;
    this.oy = (cssH - w.raw.height * this.s) / 2;

    this.bake();

    let dragging = false;
    const jump = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const wx = (mx - this.ox) / this.s;
      const wy = (my - this.oy) / this.s;
      onJump(wx, wy);
    };
    canvas.addEventListener("pointerdown", (e) => { dragging = true; canvas.setPointerCapture(e.pointerId); jump(e); });
    canvas.addEventListener("pointermove", (e) => { if (dragging) jump(e); });
    canvas.addEventListener("pointerup", () => { dragging = false; });
  }

  bake(): void {
    const bctx = this.bg.getContext("2d")!;
    bctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    bctx.fillStyle = "#091b2e";
    bctx.fillRect(0, 0, this.cssW, this.cssH);

    const g = this.w.grid;
    const own = this.w.raw.owner;
    const step = Math.max(1.8, g.W * this.s * 1.15);
    for (let i = 0; i < g.size; i++) {
      const o = own[i];
      if (o === -1) continue;
      bctx.fillStyle = o === -2 ? "#1b2836" : css(this.w.stateRgb[o], 0.9);
      const x = this.ox + g.cx(i) * this.s;
      const y = this.oy + g.cy(i) * this.s;
      bctx.fillRect(x - step / 2, y - step / 2, step, step);
    }
    this.ready = true;
  }

  draw(): void {
    if (!this.ready) return;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const v = this.cam.view();
    const x0 = this.ox + v.x0 * this.s;
    const y0 = this.oy + v.y0 * this.s;
    const rw = (v.x1 - v.x0) * this.s;
    const rh = (v.y1 - v.y0) * this.s;

    ctx.strokeStyle = "#ecd08e";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x0, y0, rw, rh);
  }
}
