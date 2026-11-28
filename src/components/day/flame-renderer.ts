// Canvas painter for «Огонь дня». Consumes pure geometry from
// flame-shape.ts and owns one requestAnimationFrame loop. The loop is
// stopped from outside when the surface is off-screen or the document is
// hidden (DayFlame watches both); reduced motion paints one static frame
// instead of animating.

import type { FlameTier } from "./flame";
import {
  FLAME_VIEW_HEIGHT,
  FLAME_VIEW_WIDTH,
  flameFrame,
  type FlameFrame,
  type FlameTongue,
} from "./flame-shape";

/** Static frame time for reduced motion. */
const REDUCED_FRAME_T = 620;

const LAYER_COLORS = {
  outer: { top: "#ff6a18", bottom: "#ff9b38" },
  mid: { top: "#ffa32b", bottom: "#ffcb55" },
  core: { top: "#ffd75a", bottom: "#fff3a6" },
} as const;

type LayerName = keyof typeof LAYER_COLORS;

export class FlameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly view: Window | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private raf: number | null = null;
  private tier: FlameTier = "spark";
  private ignitedAt: number | null = null;
  private reduced = false;

  private readonly step = (now: number): void => {
    this.renderAt(now);
    const view = this.view ?? window;
    this.raf = view.requestAnimationFrame(this.step);
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.view = canvas.ownerDocument.defaultView;
    this.ctx = canvas.getContext("2d");
  }

  setTier(tier: FlameTier): void {
    if (tier === this.tier) {
      return;
    }
    this.tier = tier;
    this.resize();
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  /** Remember the ignition moment; the spark fan plays out on its own. */
  ignite(now: number): void {
    this.ignitedAt = now;
  }

  /** Deterministic paint — the flame lab and reduced motion use this. */
  renderAt(t: number, sinceIgnite: number | null = null): void {
    const since =
      sinceIgnite ?? (this.ignitedAt === null ? null : Math.max(0, t - this.ignitedAt));
    const frame = flameFrame({ t, tier: this.tier, sinceIgnite: since });
    this.drawFrame(frame);
  }

  start(): void {
    if (this.reduced) {
      this.renderAt(REDUCED_FRAME_T);
      return;
    }
    if (this.raf !== null || this.ctx === null) {
      return;
    }
    const view = this.view ?? window;
    this.raf = view.requestAnimationFrame(this.step);
  }

  stop(): void {
    if (this.raf === null) {
      return;
    }
    (this.view ?? window).cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent || this.ctx === null) {
      return;
    }
    const cssWidth = parent.clientWidth;
    const cssHeight = parent.clientHeight;
    if (cssWidth <= 0 || cssHeight <= 0) {
      return;
    }
    const dpr = Math.min(2, (this.view ?? window).devicePixelRatio || 1);
    const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width !== pixelWidth) {
      this.canvas.width = pixelWidth;
    }
    if (this.canvas.height !== pixelHeight) {
      this.canvas.height = pixelHeight;
    }
    if (this.reduced) {
      this.renderAt(REDUCED_FRAME_T);
    }
  }

  private drawFrame(frame: FlameFrame): void {
    const ctx = this.ctx;
    if (!ctx || this.canvas.width === 0 || this.canvas.height === 0) {
      return;
    }
    const dpr = Math.min(2, (this.view ?? window).devicePixelRatio || 1);
    const scaleX = this.canvas.width / (dpr * FLAME_VIEW_WIDTH);
    const scaleY = this.canvas.height / (dpr * FLAME_VIEW_HEIGHT);
    ctx.setTransform(dpr * scaleX, 0, 0, dpr * scaleY, 0, 0);
    ctx.clearRect(0, 0, FLAME_VIEW_WIDTH, FLAME_VIEW_HEIGHT);

    // Glow stays well inside the canvas: a radial gradient that reaches
    // zero before the edges never reads as a rectangular backdrop.
    const glow = ctx.createRadialGradient(50, 100, 2, 50, 100, 30);
    glow.addColorStop(0, `rgba(255, 176, 64, ${(0.5 * frame.glow).toFixed(3)})`);
    glow.addColorStop(1, "rgba(255, 176, 64, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, FLAME_VIEW_WIDTH, FLAME_VIEW_HEIGHT);

    const upperGlow = ctx.createRadialGradient(50, 62, 4, 50, 62, 24);
    upperGlow.addColorStop(0, `rgba(255, 176, 64, ${(0.16 * frame.glow).toFixed(3)})`);
    upperGlow.addColorStop(1, "rgba(255, 176, 64, 0)");
    ctx.fillStyle = upperGlow;
    ctx.fillRect(0, 0, FLAME_VIEW_WIDTH, FLAME_VIEW_HEIGHT);

    this.paintTongues(frame.outer, "outer");
    this.paintTongues(frame.mid, "mid");
    this.paintTongues(frame.core, "core");

    for (const spark of frame.sparks) {
      ctx.globalAlpha = Math.max(0, Math.min(1, spark.alpha));
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private paintTongues(tongues: FlameTongue[], layer: LayerName): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const colors = LAYER_COLORS[layer];
    for (const tongue of tongues) {
      if (tongue.points.length < 3) {
        continue;
      }
      const gradient = ctx.createLinearGradient(0, 14, 0, FLAME_VIEW_HEIGHT);
      gradient.addColorStop(0, colors.top);
      gradient.addColorStop(1, colors.bottom);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      const first = tongue.points[0];
      if (!first) {
        continue;
      }
      ctx.moveTo(first[0], first[1]);
      for (let i = 1; i < tongue.points.length; i += 1) {
        const point = tongue.points[i];
        if (!point) {
          continue;
        }
        ctx.lineTo(point[0], point[1]);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
}
