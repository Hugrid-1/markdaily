import { describe, expect, it } from "vitest";
import {
  HEATMAP_MAX_CELL,
  HEATMAP_MIN_CELL,
  computeHeatmapLayout,
  weekSpan,
} from "../src/stats/heatmap-layout";

describe("weekSpan", () => {
  it("counts one week inside the same ISO week", () => {
    expect(weekSpan("2026-11-23", "2026-11-29")).toBe(1); // Mon..Sun
    expect(weekSpan("2026-11-25", "2026-11-25")).toBe(1);
  });

  it("crossing a Monday starts a new week", () => {
    expect(weekSpan("2026-11-29", "2026-11-30")).toBe(2); // Sun → Mon
  });

  it("spans whole months and years", () => {
    // 2026-11-01 is a Sunday — it belongs to the ISO week of Oct 26.
    expect(weekSpan("2026-11-01", "2026-11-30")).toBe(6);
    expect(weekSpan("2025-12-01", "2026-11-30")).toBe(53);
  });
});

describe("computeHeatmapLayout", () => {
  it("fills a square card for a short period with a large cell", () => {
    const layout = computeHeatmapLayout({
      weekCount: 5,
      availableWidth: 372,
      availableHeight: 372,
    });

    // Either orientation must produce a grid that nearly fills the card.
    expect(layout.cellSize).toBeGreaterThan(40);
    expect(layout.width).toBeLessThanOrEqual(372);
    expect(layout.height).toBeLessThanOrEqual(372);
    expect(layout.width).toBeGreaterThan(372 * 0.7);
    expect(layout.height).toBeGreaterThan(372 * 0.7);
    expect(layout.scrollable).toBe(false);
  });

  it("puts the 7-weekday side along the roomier axis (tall narrow)", () => {
    // 5 weeks fit across a narrow width more easily than 7 weekdays.
    const layout = computeHeatmapLayout({
      weekCount: 5,
      availableWidth: 180,
      availableHeight: 360,
    });

    expect(layout.orientation).toBe("weeksAsColumns");
    expect(layout.cellSize).toBeGreaterThan(30);
    expect(layout.scrollable).toBe(false);
  });

  it("puts the 7-weekday side along the roomier axis (wide short)", () => {
    // Here 7 weekday columns span the wide side and weeks stack vertically.
    const layout = computeHeatmapLayout({
      weekCount: 5,
      availableWidth: 360,
      availableHeight: 140,
    });

    expect(layout.orientation).toBe("weeksAsRows");
    expect(layout.cellSize).toBeGreaterThan(20);
    expect(layout.scrollable).toBe(false);
  });

  it("a year stays GitHub-compact and scrolls horizontally", () => {
    const layout = computeHeatmapLayout({
      weekCount: 53,
      availableWidth: 400,
      availableHeight: 200,
    });

    expect(layout.orientation).toBe("weeksAsColumns");
    expect(layout.columns).toBe(53);
    expect(layout.rows).toBe(7);
    expect(layout.cellSize).toBeGreaterThanOrEqual(HEATMAP_MIN_CELL);
    expect(layout.cellSize).toBeLessThan(12);
    expect(layout.scrollable).toBe(true);
    expect(layout.width).toBeGreaterThan(400);
    expect(layout.height).toBeLessThanOrEqual(200);
  });

  it("a year in a tall narrow area switches to rows and scrolls vertically", () => {
    const layout = computeHeatmapLayout({
      weekCount: 53,
      availableWidth: 120,
      availableHeight: 400,
    });

    expect(layout.orientation).toBe("weeksAsRows");
    expect(layout.cellSize).toBeGreaterThanOrEqual(HEATMAP_MIN_CELL);
    expect(layout.scrollable).toBe(true);
    expect(layout.height).toBeGreaterThan(400);
  });

  it("cells never exceed the maximum size", () => {
    const layout = computeHeatmapLayout({
      weekCount: 2,
      availableWidth: 800,
      availableHeight: 800,
    });

    expect(layout.cellSize).toBeLessThanOrEqual(HEATMAP_MAX_CELL);
    expect(layout.scrollable).toBe(false);
  });

  it("grid dimensions match cells and gaps", () => {
    const layout = computeHeatmapLayout({
      weekCount: 13,
      availableWidth: 420,
      availableHeight: 420,
    });

    const expectedWidth =
      layout.orientation === "weeksAsColumns"
        ? layout.columns * layout.cellSize + (layout.columns - 1) * layout.gap
        : 7 * layout.cellSize + 6 * layout.gap;
    expect(layout.width).toBe(Math.round(expectedWidth));
  });
});
