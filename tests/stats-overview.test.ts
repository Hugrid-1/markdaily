import { describe, expect, it, vi } from "vitest";
import { normalizeGoal } from "../src/goals/normalize";
import { emptyDay } from "../src/data/day-schema";
import { completionStreak, calendarStats, historyDay, type HistoryDay } from "../src/stats/history";
import {
  buildOverview,
  chartFor,
  groupDates,
  bucketValues,
  relativeScale,
  smoothThree,
  typesFor,
} from "../src/stats/overview";
import { normalizeCharts } from "../src/stats/normalize";
import { addIsoDays, lastDays, formatMediumDate } from "../src/utils/date";
import { drawStreak, grade, levels, seconds } from "../src/components/day/streak-painter.mjs";
import { getLocale, setLocale } from "../src/i18n";
import type { Goal } from "../src/types";

const goal = (patch: Partial<Goal> = {}) =>
  normalizeGoal(
    {
      id: "reading",
      name: "Reading",
      type: "counter",
      target: 20,
      unit: "pages",
      start: "2025-01-01",
      ...patch,
    },
    0,
  )!;
function day(value?: number, closed = true): HistoryDay {
  const result = historyDay(emptyDay("2026-01-01"));
  if (value !== undefined) result.goals.reading = value;
  if (closed) result.closedAt = "2026-01-01T20:00:00Z";
  return result;
}
const end = "2026-12-31";
const week = lastDays(end, 7);
const history = new Map<string, HistoryDay | null>(
  week.map((d, i) => [d, day([15, 20, 30, 12, 20, 30, 15][i])]),
);

describe("the shared statistics window", () => {
  it("matches the approved weekly reading example and respects all-time history", () => {
    const data = buildOverview([goal()], history, end, 7);
    expect(data.dates).toEqual(week);
    const s = data.series.get("reading")!;
    expect(s.metrics).toMatchObject({ sum: 142, days: 4, percent: 57, max: 30, recorded: 7 });
    expect(s.metrics.avg).toBeCloseTo(20.29);
    expect(bucketValues(s, groupDates(week, "day"), chartFor(goal()), true)[4]?.n).toBeCloseTo(
      66.67,
    );
    expect(data.previous).toBeNull();
    const earlier = new Map(history);
    earlier.set("2021-01-01", day(2));
    expect(buildOverview([goal()], earlier, end, 0).start).toBe("2021-01-01");
    expect(buildOverview([goal()], earlier, end, 0).series.get("reading")?.metrics.sum).toBe(144);
  });
  it("keeps zero, missing, skipped and invalid notes separate", () => {
    const rows = new Map<string, HistoryDay | null>([
      [week[0]!, day(0)],
      [week[1]!, day(undefined, false)],
      [week[3]!, null],
      [week[4]!, { ...day(10), skips: ["reading"] }],
      [week[5]!, day(8)],
    ]);
    const data = buildOverview([goal()], rows, end, 7);
    expect(data.counts).toEqual({ closed: 3, missing: 2, open: 1, error: 1 });
    const s = data.series.get("reading")!;
    expect(s.points.map((p) => p.n)).toEqual([0, null, null, null, null, 8, null]);
    expect(s.metrics.avg).toBe(4);
    expect(data.planned).toBe(5);
  });
  it("uses historical targets and groups only dates inside the interval", () => {
    const schedule = { kind: "daily" } as const;
    const g = goal({
      revisions: [
        { from: null, target: 15, schedule },
        { from: "2026-12-27", target: 20, schedule },
      ],
    });
    const s = buildOverview([g], history, end, 7).series.get("reading")!;
    expect(s.points.map((p) => p.target)).toEqual([15, 15, 20, 20, 20, 20, 20]);
    expect(s.completed).toBe(5);
    expect(groupDates(week, "week")).toEqual([
      [0, 1, 2],
      [3, 4, 5, 6],
    ]);
    expect(smoothThree([3, 0, 6, null, 9, 9, 3])).toEqual([null, null, 3, null, null, null, 7]);
  });
  it("separates a long-term total from changes in the selected week", () => {
    const all = new Map(history);
    all.set("2026-11-20", day(10));
    const data = buildOverview([goal({ type: "goal", target: 200 })], all, end, 7);
    expect(data.series.get("reading")?.metrics).toMatchObject({
      sum: 142,
      progress: 152,
      percent: 76,
    });
    expect(data.planned).toBe(0);
  });
  it("retains a saved chart and its layout flags while removing duplicate comparisons", () => {
    const c = chartFor(goal());
    const compare = ["reading", "run", "run", "djp_mood", "djp_energy"].map((goalId) => ({
      goalId,
      color: null,
    }));
    const [out] = normalizeCharts([
      { ...c, compare, size: "2x2", hidden: true, showMean: true, smooth: true, markers: false },
    ]);
    expect(out).toMatchObject({
      size: "2x2",
      hidden: true,
      showMean: true,
      smooth: true,
      markers: false,
    });
    expect(out?.compare?.map((row) => row.goalId)).toEqual(["run", "djp_mood"]);
    expect(relativeScale([goal(), goal({ unit: "km" })])).toBe(true);
    expect(typesFor(goal({ type: "binary" }))).toEqual(["heatmap", "ring"]);
  });
});

describe("streaks and visual milestones", () => {
  it("continues a streak across period boundaries and breaks it at a reopened date", () => {
    const all = new Map(history);
    all.set(addIsoDays(end, -7), day());
    expect(completionStreak(all, end)).toBe(8);
    expect(calendarStats(all, week).best).toBe(7);
    all.set("2026-12-29", day(20, false));
    expect(completionStreak(all, end)).toBe(2);
    expect(calendarStats(all, week).best).toBe(4);
    all.set("2026-12-29", day(20));
    expect(completionStreak(all, end)).toBe(8);
  });
  it("selects all nine forms and reserves the longer scenes for milestones", () => {
    expect(levels).toEqual([1, 3, 7, 30, 45, 60, 100, 200, 365]);
    expect(levels.map(seconds)).toEqual([1.4, 1.4, 2.3, 2.3, 2.8, 3.6, 3.2, 3.6, 4.2]);
    levels.forEach((threshold, i) => {
      expect(grade(threshold)).toBe(i);
      expect(grade(threshold + 1)).toBe(i);
      expect(seconds(threshold + 1)).toBe(1.4);
    });
  });
  it("can draw every transition and its static thumbnail in both themes", () => {
    vi.stubGlobal("window", { devicePixelRatio: 2 });
    const gradient = { addColorStop: () => undefined };
    const context = new Proxy(
      { globalAlpha: 1 },
      {
        get(target, key) {
          if (key === "globalAlpha") return target.globalAlpha;
          return (...params: unknown[]) => {
            if (params.some((n) => typeof n === "number" && !Number.isFinite(n)))
              throw new Error("Invalid canvas coordinate: " + String(key));
            return gradient;
          };
        },
      },
    );
    const canvas = {
      getBoundingClientRect: () => ({ width: 360, height: 220 }),
      getContext: () => context,
    } as unknown as HTMLCanvasElement;
    try {
      for (const dark of [true, false]) {
        for (const days of [...levels, 2, 4, 59, 366]) {
          for (const frame of [0, 0.18, 0.48, 0.72, 0.9, 1]) {
            expect(drawStreak(canvas, days, frame, 0, dark, false)).toBeGreaterThanOrEqual(0);
          }
          expect(drawStreak(canvas, days, 1, 0, dark, true)).toBe(1);
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("formats Russian dates in context", () => {
    const prior = getLocale();
    try {
      setLocale("ru");
      expect(formatMediumDate("2026-12-31")).toBe("31 декабря");
    } finally {
      setLocale(prior);
    }
  });
});
