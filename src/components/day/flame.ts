// Pure «Огонь дня» tier logic — no Obsidian or React imports, covered by
// unit tests. Same completed/total/ratio analytics as the day ring.

export type FlameTier =
  | "spark" // нет активных целей: нейтральная маленькая искра
  | "ember" // ratio = 0: тёплый уголёк, день сохранён
  | "low" // 0 < ratio < 0.4
  | "medium" // 0.4 ≤ ratio < 0.7
  | "high" // 0.7 ≤ ratio < 0.9
  | "bright" // 0.9 ≤ ratio < 1
  | "gold"; // ratio = 1 при total > 0: максимум + частицы

export function flameTier(total: number, ratio: number): FlameTier {
  if (total <= 0) {
    return "spark";
  }

  const clamped = Math.max(0, Math.min(1, ratio));

  if (clamped <= 0) {
    return "ember";
  }
  if (clamped < 0.4) {
    return "low";
  }
  if (clamped < 0.7) {
    return "medium";
  }
  if (clamped < 0.9) {
    return "high";
  }
  if (clamped < 1) {
    return "bright";
  }
  return "gold";
}

/** Particle count for the gold tier: 6–12, scaled by goal count. */
export function flameParticleCount(total: number, ratio: number): number {
  if (flameTier(total, ratio) !== "gold") {
    return 0;
  }
  return Math.max(6, Math.min(12, 6 + total));
}
