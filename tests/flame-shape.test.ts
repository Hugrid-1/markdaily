import { describe, expect, it } from "vitest";
import {
  FLAME_VIEW_HEIGHT,
  FLAME_VIEW_WIDTH,
  flameFrame,
} from "../src/components/day/flame-shape";
import type { FlameTier } from "../src/components/day/flame";

const TIERS: FlameTier[] = [
  "spark",
  "ember",
  "low",
  "medium",
  "high",
  "bright",
  "gold",
];

function tongueTop(frame: ReturnType<typeof flameFrame>): number {
  const tops = frame.outer.map((tongue) =>
    Math.min(...tongue.points.map(([, y]) => y)),
  );
  return Math.min(...tops);
}

describe("flameFrame", () => {
  it("is deterministic: the same input yields the same frame", () => {
    const first = flameFrame({ t: 1234, tier: "gold" });
    const second = flameFrame({ t: 1234, tier: "gold" });
    expect(second).toEqual(first);
  });

  it("spark tier draws no tongues", () => {
    const frame = flameFrame({ t: 500, tier: "spark" });
    expect(frame.outer).toHaveLength(0);
    expect(frame.mid).toHaveLength(0);
    expect(frame.core).toHaveLength(0);
    expect(frame.sparks.length).toBeGreaterThan(0);
  });

  it("flame tiers draw three layers of tongues", () => {
    for (const tier of ["ember", "low", "medium", "high", "bright", "gold"] as const) {
      const frame = flameFrame({ t: 900, tier });
      expect(frame.outer.length).toBe(3);
      expect(frame.mid.length).toBe(3);
      expect(frame.core.length).toBe(1);
    }
  });

  it("tongue polygons stay inside the working space", () => {
    for (const tier of TIERS) {
      const frame = flameFrame({ t: 2_700, tier });
      for (const tongue of [...frame.outer, ...frame.mid, ...frame.core]) {
        for (const [x, y] of tongue.points) {
          expect(x).toBeGreaterThan(-12);
          expect(x).toBeLessThan(FLAME_VIEW_WIDTH + 12);
          expect(y).toBeGreaterThan(-14);
          expect(y).toBeLessThan(FLAME_VIEW_HEIGHT + 2);
          expect(Number.isFinite(x)).toBe(true);
          expect(Number.isFinite(y)).toBe(true);
        }
      }
    }
  });

  it("tongue height grows monotonically from ember to gold", () => {
    let previous = Number.POSITIVE_INFINITY;
    for (const tier of ["ember", "low", "medium", "high", "bright", "gold"] as const) {
      const top = tongueTop(flameFrame({ t: 1_600, tier }));
      expect(top).toBeLessThan(previous);
      previous = top;
    }
  });

  it("animates: the silhouette changes over time", () => {
    const first = flameFrame({ t: 1_000, tier: "gold" });
    const second = flameFrame({ t: 1_400, tier: "gold" });
    expect(second.outer[0]).not.toEqual(first.outer[0]);
    expect(second.sparks[0]).not.toEqual(first.sparks[0]);
  });

  it("burst sparks appear only on bright and gold tiers right after ignition", () => {
    const medium = flameFrame({ t: 100, tier: "medium", sinceIgnite: 400 });
    const mediumIdle = flameFrame({ t: 100, tier: "medium" });
    expect(medium.sparks).toHaveLength(mediumIdle.sparks.length);

    const gold = flameFrame({ t: 100, tier: "gold", sinceIgnite: 400 });
    const goldIdle = flameFrame({ t: 100, tier: "gold" });
    expect(gold.sparks.length).toBeGreaterThan(goldIdle.sparks.length);
  });

  it("burst sparks fade out within the burst window", () => {
    const during = flameFrame({ t: 0, tier: "gold", sinceIgnite: 300 });
    const after = flameFrame({ t: 0, tier: "gold", sinceIgnite: 5_000 });
    // After the burst window no burst sparks remain on top of idle ones.
    expect(after.sparks.length).toBeLessThan(during.sparks.length);
    expect(after.sparks.length).toBe(12);
  });

});
