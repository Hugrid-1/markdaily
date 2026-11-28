// Pure «Огонь дня» geometry — no Obsidian, React or canvas imports, covered
// by unit tests. Every number is a deterministic function of time, so the
// same (t, tier) always yields the same frame: the renderer just paints
// these polygons, and the flame lab reproduces exact frames for review.

import type { FlameTier } from "./flame";

/** Working coordinate space: 100 wide × 130 tall, flame base at the bottom. */
export const FLAME_VIEW_WIDTH = 100;
export const FLAME_VIEW_HEIGHT = 130;

const FLAME_BASE_Y = 122;

export type FlamePoint = [number, number];

export interface FlameTongue {
  points: FlamePoint[];
}

export interface FlameSpark {
  x: number;
  y: number;
  size: number;
  alpha: number;
}

export interface FlameFrame {
  /** Outer orange tongues — drawn first, largest. */
  outer: FlameTongue[];
  /** Middle amber tongues. */
  mid: FlameTongue[];
  /** Hot yellow core. */
  core: FlameTongue[];
  /** 0..1 ambient glow intensity behind the tongues. */
  glow: number;
  sparks: FlameSpark[];
}

/** Visual weight of each tier: tongue size, motion and spark counts. */
interface FlameTierSpec {
  height: number;
  width: number;
  sway: number;
  flicker: number;
  sparks: number;
  burst: number;
}

const FLAME_TIERS: Record<FlameTier, FlameTierSpec> = {
  spark: { height: 0, width: 0, sway: 0, flicker: 0, sparks: 1, burst: 0 },
  ember: { height: 0.3, width: 0.5, sway: 1.5, flicker: 0.55, sparks: 2, burst: 0 },
  low: { height: 0.5, width: 0.68, sway: 2, flicker: 0.8, sparks: 3, burst: 0 },
  medium: { height: 0.66, width: 0.82, sway: 2.5, flicker: 1, sparks: 5, burst: 0 },
  high: { height: 0.8, width: 0.9, sway: 3, flicker: 1.15, sparks: 7, burst: 0 },
  bright: { height: 0.92, width: 1, sway: 3.5, flicker: 1.3, sparks: 9, burst: 14 },
  gold: { height: 1, width: 1, sway: 4, flicker: 1.45, sparks: 12, burst: 18 },
};

/** One-time spark fan duration after ignition, ms. */
export const FLAME_BURST_MS = 1_400;

const SIDE_SAMPLES = 18;

/**
 * Widest just above the base — the flame bulges like a bowl there — then
 * tapering to a licking tip. The value 1 matches the design half-width.
 */
function widthProfile(v: number): number {
  return (
    Math.pow(1 - v, 0.45) *
    (0.82 + 0.26 * Math.sin(Math.min(1, v * 1.25) * Math.PI))
  );
}

/** Edge flutter, growing toward the tip where tongues flicker most. */
function edgeNoise(
  v: number,
  t: number,
  phase: number,
  flicker: number,
): number {
  const slow = Math.sin(v * 6.5 + t * 0.011 + phase);
  const fast = Math.sin(v * 12.7 - t * 0.017 + phase * 1.7);
  return 1 + flicker * 0.3 * (0.35 + 0.65 * v) * (slow * 0.62 + fast * 0.38);
}

/** Centerline sway: the whole tongue leans and whips as it rises. */
function centerLine(
  v: number,
  t: number,
  phase: number,
  sway: number,
): number {
  return (
    sway *
    (v * v * Math.sin(t * 0.004 + phase * 2.3) +
      0.45 * v * Math.sin(t * 0.0067 + phase))
  );
}

/**
 * One closed flame tongue: up the left edge to a curling apex, back down
 * the right edge. Left and right edges run on slightly shifted time so
 * the silhouette never mirrors itself.
 */
function tongue(
  t: number,
  baseX: number,
  height: number,
  halfWidth: number,
  sway: number,
  flicker: number,
  phase: number,
): FlameTongue {
  const points: FlamePoint[] = [];
  const tipCurl = sway * 1.5 * Math.sin(t * 0.009 + phase * 3.1);

  for (let i = 0; i <= SIDE_SAMPLES; i += 1) {
    const v = i / SIDE_SAMPLES;
    const y = FLAME_BASE_Y - height * v;
    const w = Math.max(
      0.6,
      halfWidth * widthProfile(v) * edgeNoise(v, t, phase, flicker),
    );
    const cx = baseX + centerLine(v, t, phase, sway);
    points.push([cx - w / 2, y]);
  }

  points.push([
    baseX + centerLine(1, t, phase, sway) + tipCurl,
    FLAME_BASE_Y - height * 1.04,
  ]);

  for (let i = SIDE_SAMPLES; i >= 0; i -= 1) {
    const v = i / SIDE_SAMPLES;
    const y = FLAME_BASE_Y - height * v;
    const w = Math.max(
      0.6,
      halfWidth * widthProfile(v) * edgeNoise(v, t + 260, phase + 0.9, flicker),
    );
    const cx = baseX + centerLine(v, t + 260, phase, sway);
    points.push([cx + w / 2, y]);
  }

  // Rounded bowl-shaped base: a shallow quadratic arc bows below the
  // fuel line and closes the silhouette like the classic flame mark.
  const leftBase = points[0];
  const rightBase = points[points.length - 1];
  if (leftBase && rightBase) {
    const sag = halfWidth * 0.55;
    const controlX = (leftBase[0] + rightBase[0]) / 2;
    const controlY = FLAME_BASE_Y + sag;
    const steps = 6;
    for (let i = 1; i < steps; i += 1) {
      const s = i / steps;
      const x =
        (1 - s) * (1 - s) * rightBase[0] +
        2 * (1 - s) * s * controlX +
        s * s * leftBase[0];
      const y =
        (1 - s) * (1 - s) * rightBase[1] +
        2 * (1 - s) * s * controlY +
        s * s * leftBase[1];
      points.push([x, y]);
    }
  }

  return { points };
}

/** Embers drifting up on independent loops, all index-seeded. */
function idleSparks(t: number, count: number): FlameSpark[] {
  const sparks: FlameSpark[] = [];
  for (let i = 0; i < count; i += 1) {
    const cycle = 2_400 + ((i * 173) % 900);
    const p = ((t + i * 397) % cycle) / cycle;
    const drift = (((i * 97) % 21) - 10) / 10;
    const x =
      50 + drift * (14 + 16 * p) + Math.sin(p * 6.3 + i) * 3 * p;
    const y = FLAME_BASE_Y - 6 - p * (58 + ((i * 13) % 42));
    sparks.push({
      x,
      y,
      size: 1.1 + (i % 3) * 0.45,
      alpha: Math.sin(p * Math.PI) * 0.8,
    });
  }
  return sparks;
}

/** One-shot fan of sparks at ignition — bright and gold tiers only. */
function burstSparks(sinceIgnite: number, count: number): FlameSpark[] {
  const sparks: FlameSpark[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = (sinceIgnite - i * 34) / 1_100;
    if (p <= 0 || p >= 1) {
      continue;
    }
    const angle = -Math.PI / 2 + ((((i * 131) % 17) - 8) / 8) * 0.9;
    const speed = 46 + ((i * 61) % 40);
    sparks.push({
      x: 50 + Math.cos(angle) * p * speed,
      y: FLAME_BASE_Y - 8 + Math.sin(angle) * p * speed * 1.35,
      size: 1.3 + (i % 3) * 0.5,
      alpha: (1 - p) * 0.9,
    });
  }
  return sparks;
}

export interface FlameFrameOptions {
  /** Continuous animation time in ms — the same input, the same frame. */
  t: number;
  tier: FlameTier;
  /** Time since ignition, or null when not igniting. */
  sinceIgnite?: number | null;
}

export function flameFrame(options: FlameFrameOptions): FlameFrame {
  const { t, tier } = options;
  const spec = FLAME_TIERS[tier];

  if (tier === "spark") {
    return {
      outer: [],
      mid: [],
      core: [],
      glow: 0.18 + 0.06 * Math.sin(t * 0.003),
      sparks: idleSparks(t, 1),
    };
  }

  const height = 108 * spec.height;
  const halfWidth = 28 * spec.width;

  // Side tongues first, the central bowl last: the center's rounded base
  // is the only visible origin — one flame, three crests, like the
  // classic fire mark.
  const outer: FlameTongue[] = [
    tongue(t, 37, height * 0.55, halfWidth * 0.7, spec.sway * 0.8, spec.flicker * 0.9, 2.1),
    tongue(t, 63, height * 0.5, halfWidth * 0.66, spec.sway * 0.8, spec.flicker * 0.9, 4.4),
    tongue(t, 50, height, halfWidth, spec.sway, spec.flicker, 0),
  ];

  const mid: FlameTongue[] = [
    tongue(t, 40, height * 0.44, halfWidth * 0.48, spec.sway * 0.6, spec.flicker * 0.8, 3.4),
    tongue(t, 60, height * 0.4, halfWidth * 0.46, spec.sway * 0.6, spec.flicker * 0.8, 5.2),
    tongue(t, 50, height * 0.86, halfWidth * 0.72, spec.sway * 0.85, spec.flicker, 1.3),
  ];

  const core: FlameTongue[] = [
    tongue(t, 50, height * 0.6, halfWidth * 0.42, spec.sway * 0.7, spec.flicker * 0.75, 2.8),
  ];

  const sparks = [...idleSparks(t, spec.sparks)];
  const sinceIgnite = options.sinceIgnite ?? null;
  if (
    spec.burst > 0 &&
    sinceIgnite !== null &&
    sinceIgnite >= 0 &&
    sinceIgnite <= FLAME_BURST_MS
  ) {
    sparks.push(...burstSparks(sinceIgnite, spec.burst));
  }

  return {
    outer,
    mid,
    core,
    glow: 0.55 + 0.18 * Math.sin(t * 0.0041),
    sparks,
  };
}
