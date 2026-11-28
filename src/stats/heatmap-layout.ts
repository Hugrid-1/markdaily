// Pure heatmap layout math — no Obsidian/React imports, covered by unit
// tests. Picks the week orientation that yields the bigger cell for the
// available card space: weeks stacked as rows suit tall narrow surfaces,
// weeks as columns (GitHub style) suit wide ones; spans that cannot fit
// scroll along the weeks axis at the minimum cell size.

import { diffInDays } from "../utils/date";
import { startOfIsoWeek } from "../goals/schedule";

export type HeatmapOrientation = "weeksAsColumns" | "weeksAsRows";

export interface HeatmapLayout {
  orientation: HeatmapOrientation;
  columns: number;
  rows: number;
  /** Cell edge in px (fractional precision kept for crisp grids). */
  cellSize: number;
  gap: number;
  /** Whole-grid pixel size (cells + gaps). */
  width: number;
  height: number;
  weekCount: number;
  /** True when the span needs scrolling along the weeks axis. */
  scrollable: boolean;
}

export interface HeatmapLayoutInput {
  weekCount: number;
  availableWidth: number;
  availableHeight: number;
}

export const HEATMAP_MIN_CELL = 6;
export const HEATMAP_MAX_CELL = 56;

/** Number of ISO weeks (Monday-start) covered by the span, at least 1. */
export function weekSpan(firstDate: string, lastDate: string): number {
  const firstWeek = startOfIsoWeek(firstDate);
  const lastWeek = startOfIsoWeek(lastDate);
  const weeks = diffInDays(firstWeek, lastWeek) / 7 + 1;
  return Math.max(1, Math.round(weeks));
}

function fit(
  weekCount: number,
  availableWidth: number,
  availableHeight: number,
  gap: number,
  orientation: HeatmapOrientation,
): { cell: number; scrollable: boolean } {
  const cols = orientation === "weeksAsColumns" ? weekCount : 7;
  const rows = orientation === "weeksAsColumns" ? 7 : weekCount;
  const widthCell = (availableWidth - (cols - 1) * gap) / cols;
  const heightCell = (availableHeight - (rows - 1) * gap) / rows;

  // The short side (7 weekdays) must always fit; the weeks side may scroll.
  const crossCell = orientation === "weeksAsColumns" ? heightCell : widthCell;
  const weeksCell = orientation === "weeksAsColumns" ? widthCell : heightCell;

  if (weeksCell >= HEATMAP_MIN_CELL) {
    return {
      cell: Math.min(weeksCell, crossCell, HEATMAP_MAX_CELL),
      scrollable: false,
    };
  }

  // Too many weeks to fit: keep cells compact (GitHub-like) and scroll
  // along the weeks axis, bounded to about 1.5 screens of travel.
  const weeksBudget =
    orientation === "weeksAsColumns" ? availableWidth : availableHeight;
  const compact = (weeksBudget * 1.5 - (weekCount - 1) * gap) / weekCount;

  return {
    cell: Math.max(
      HEATMAP_MIN_CELL,
      Math.min(crossCell, HEATMAP_MAX_CELL, compact),
    ),
    scrollable: true,
  };
}

export function computeHeatmapLayout(
  input: HeatmapLayoutInput,
): HeatmapLayout {
  const weekCount = Math.max(1, Math.round(input.weekCount));
  const availableWidth = Math.max(40, input.availableWidth);
  const availableHeight = Math.max(40, input.availableHeight);

  const probeGap = 3;
  const columnsFit = fit(
    weekCount,
    availableWidth,
    availableHeight,
    probeGap,
    "weeksAsColumns",
  );
  const rowsFit = fit(
    weekCount,
    availableWidth,
    availableHeight,
    probeGap,
    "weeksAsRows",
  );

  // Strictly bigger cell wins; near-ties prefer the GitHub-style columns.
  const orientation: HeatmapOrientation =
    rowsFit.cell > columnsFit.cell + 0.5 ? "weeksAsRows" : "weeksAsColumns";
  const probe = orientation === "weeksAsColumns" ? columnsFit : rowsFit;

  // Generous gutters: cells must read as separate tiles, not merge into
  // one blob — the gap scales with the cell, up to 10 px on big grids.
  const gap = Math.min(10, Math.max(3, Math.round(probe.cell * 0.18)));
  const result = fit(
    weekCount,
    availableWidth,
    availableHeight,
    gap,
    orientation,
  );

  const cols = orientation === "weeksAsColumns" ? weekCount : 7;
  const rows = orientation === "weeksAsColumns" ? 7 : weekCount;
  const width =
    orientation === "weeksAsColumns"
      ? cols * result.cell + (cols - 1) * gap
      : 7 * result.cell + 6 * gap;
  const height =
    orientation === "weeksAsColumns"
      ? 7 * result.cell + 6 * gap
      : rows * result.cell + (rows - 1) * gap;

  return {
    orientation,
    columns: cols,
    rows,
    cellSize: Math.round(result.cell * 100) / 100,
    gap,
    width: Math.round(width),
    height: Math.round(height),
    weekCount,
    scrollable: result.scrollable,
  };
}
