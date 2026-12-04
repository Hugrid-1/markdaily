import { describe, expect, it } from "vitest";
import {
  calculateChart,
  clockSummary,
  currentStreak,
  makeBuckets,
  overallCompletionPercent,
  timeAxisMax,
  toDailyPoint,
} from "../src/stats/calculate";
import { formatClock } from "../src/utils/time";
import { chartAverageFormat, formatValueDelta } from "../src/stats/delta";
import type { Chart, Goal, GoalValues } from "../src/types";

const counter: Goal = {
  id: "workout",
  name: "Разминка",
  type: "counter",
  input: "toggle",
  target: 3,
  step: 1,
  unit: "раз",
  icon: "💪",
  color: "#7c6ff0",
  note: "",
  status: "active",
  schedule: { kind: "daily" },
  format: "number",
  enumValues: [],
  currency: "",
  deadline: null,
  start: null,
  revisions: [],
  milestones: [],
  system: false,
  order: 0,
  createdAt: "",
  updatedAt: "",
};

const chart: Chart = {
  id: "chart",
  goalId: counter.id,
  title: "",
  type: "line",
  period: "week",
  periodDays: 7,
  aggregation: "sum",
  color: null,
  createdAt: "",
  updatedAt: "",
};

describe("statistics", () => {
  it("counts the current streak ending today", () => {
    const entries = new Map<string, GoalValues>([
      ["2026-11-21", { workout: 3 }],
      ["2026-11-22", { workout: 4 }],
      ["2026-11-23", { workout: 3 }],
    ]);

    expect(currentStreak(counter, entries, "2026-11-23")).toBe(3);
  });

  it("uses the latest completed run up to today when today is missing", () => {
    const entries = new Map<string, GoalValues>([
      ["2026-11-21", { workout: 3 }],
      ["2026-11-22", { workout: 3 }],
    ]);

    expect(currentStreak(counter, entries, "2026-11-23")).toBe(2);
  });

  it("excludes future days and treats missing dates as incomplete", () => {
    const entries = new Map<string, GoalValues>([
      ["2026-11-22", { workout: 3 }],
    ]);
    const result = calculateChart(counter, chart, entries, "2026-11-23", "2026-01-01");

    expect(result.daily).toHaveLength(7);
    expect(result.summary.completionPercent).toBeCloseTo(100 / 7, 5);
    expect(result.buckets).toHaveLength(7);
  });

  it("formats counter target completion in daily points", () => {
    const entries = new Map<string, GoalValues>([
      ["2026-11-23", { workout: 2 }],
    ]);
    const result = calculateChart(counter, chart, entries, "2026-11-23", "2026-11-23");

    expect(result.daily[6]?.completed).toBe(false);
    expect(result.daily[6]?.display).toBe("2 раз");
  });

  it("judge history by revisions: before the change 27/25 counts, after 27/30 does not", () => {
    const revised = {
      ...counter,
      target: 30,
      revisions: [
        { from: null, target: 25, schedule: { kind: "daily" } },
        { from: "2026-11-23", target: 30, schedule: { kind: "daily" } },
      ],
    } as Goal;

    const entries = new Map<string, GoalValues>([
      ["2026-11-22", { workout: 27 }],
      ["2026-11-23", { workout: 27 }],
    ]);

    const before = calculateChart(revised, chart, entries, "2026-11-23", "2026-11-22");
    const byDate = new Map(before.daily.map((point) => [point.date, point]));
    expect(byDate.get("2026-11-22")?.completed).toBe(true);
    expect(byDate.get("2026-11-23")?.completed).toBe(false);
  });

  it("pre-start days count only when a value was logged", () => {
    const started: Goal = { ...counter, start: "2026-11-23" };
    const entries = new Map<string, GoalValues>([
      ["2026-11-20", { workout: 1 }],
      ["2026-11-23", { workout: 2 }],
    ]);
    const result = calculateChart(started, chart, entries, "2026-11-23", "2026-11-18");

    // The backfilled 11-20 value is now a real chart point.
    expect(result.daily.map((point) => point.date)).toEqual([
      "2026-11-20",
      "2026-11-23",
    ]);

    // Empty pre-start days stay outside the chart, and the calendar
    // exposes them as preStart instead of points.
    const withoutBackfill = calculateChart(
      started,
      chart,
      new Map([["2026-11-23", { workout: 2 }]]),
      "2026-11-23",
      "2026-11-18",
    );
    expect(withoutBackfill.daily).toHaveLength(1);
    expect(
      withoutBackfill.calendar.filter((day) => day.state === "point").map((day) => day.date),
    ).toEqual(["2026-11-23"]);
    expect(
      withoutBackfill.calendar.filter((day) => day.state === "preStart"),
    ).toHaveLength(6);
    // The requested window is wider than the goal's life — the UI uses
    // windowStart to hint «цель с …» instead of looking like a broken filter.
    expect(withoutBackfill.windowStart).toBe("2026-11-17");
  });

  it("skipped days leave the denominator but do not break the streak", () => {
    const entries = new Map<string, GoalValues>([
      ["2026-11-21", { workout: 3 }],
      ["2026-11-23", { workout: 3 }],
    ]);
    const skips = new Map<string, readonly string[]>([
      ["2026-11-22", ["workout"]],
    ]);

    // Пн 21 ✓, Вт 22 — пропуск, Ср 23 ✓: стрик = 2.
    expect(currentStreak(counter, entries, "2026-11-23", skips)).toBe(2);

    // Процент недели: знаменатель без Вт.
    const percent = overallCompletionPercent(
      [counter],
      entries,
      ["2026-11-21", "2026-11-22", "2026-11-23"],
      skips,
    );
    expect(percent).toBeCloseTo(100, 5);
  });
});

describe("time check-off statistics", () => {
  // «Отметка · время»: the value is a time of day, the chart plots minutes
  // from midnight.
  const wakeup: Goal = {
    ...counter,
    id: "wakeup",
    name: "Подъём",
    type: "binary",
    input: "time",
    target: null,
    step: null,
    unit: "",
  };

  const timeChart = (overrides: Partial<Chart> = {}): Chart => ({
    ...chart,
    goalId: wakeup.id,
    period: "custom",
    periodDays: 70,
    aggregation: "avg",
    ...overrides,
  });

  /** Chart over the `periodDays` days that end on 2026-12-04. */
  const timeResult = (
    entries: Array<[date: string, time: string]>,
    overrides: Partial<Chart> = {},
  ) =>
    calculateChart(
      wakeup,
      timeChart(overrides),
      new Map<string, GoalValues>(
        entries.map(([date, time]) => [date, { wakeup: time }]),
      ),
      "2026-12-04",
      "2026-01-01",
    );

  it("averages a month over its recorded days, not over «done» shares", () => {
    const result = timeResult([
      ["2026-10-05", "07:00"],
      ["2026-10-20", "08:00"],
    ]);
    const byKey = new Map(result.buckets.map((bucket) => [bucket.key, bucket]));

    expect(result.buckets.map((bucket) => bucket.key)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(byKey.get("2026-10")?.display).toBe("07:30");
    expect(byKey.get("2026-10")?.filled).toBe(2);
    // A month without records has no time at all.
    expect(byKey.get("2026-11")?.display).toBe("—");
    expect(byKey.get("2026-11")?.filled).toBe(0);
  });

  it("leaves a day without a record as «—», not as a dip to 00:00", () => {
    const result = timeResult(
      [
        ["2026-12-01", "07:00"],
        ["2026-12-03", "08:00"],
      ],
      { periodDays: 4 },
    );

    expect(
      result.buckets.map((bucket) => [bucket.key, bucket.display, bucket.filled]),
    ).toEqual([
      ["2026-12-01", "07:00", 1],
      ["2026-12-02", "—", 0],
      ["2026-12-03", "08:00", 1],
      ["2026-12-04", "—", 0],
    ]);
  });

  it("takes the latest recorded time as the maximum and keeps «подряд» a number", () => {
    const { daily } = timeResult(
      [
        ["2026-11-09", "06:15"],
        ["2026-11-10", "08:30"],
      ],
      { periodDays: 60 },
    );
    const pick = (buckets: ReturnType<typeof makeBuckets>, key: string) =>
      buckets.find((bucket) => bucket.key === key);

    const max = makeBuckets(wakeup, daily, "max", "month");
    expect(pick(max, "2026-11")).toMatchObject({ numeric: 510, display: "08:30" });
    expect(pick(max, "2026-12")?.display).toBe("—");

    const streak = makeBuckets(wakeup, daily, "streak", "month");
    expect(pick(streak, "2026-11")).toMatchObject({ numeric: 2, display: "2 дня" });
  });

  it("treats an invalid time as no record", () => {
    const result = timeResult([["2026-12-01", "25:99"]], { periodDays: 4 });

    expect(result.buckets[0]).toMatchObject({ display: "—", filled: 0, completed: 0 });
    // The day carries a value, so the chart is not «no data» — it simply
    // has nothing to plot.
    expect(result.hasData).toBe(true);
    expect(result.summary.averageDisplay).toBe("—");
    expect(result.summary.totalDisplay).toBe("0 дней");
  });

  it("shows the summary average only over recorded days", () => {
    expect(timeResult([], { periodDays: 7 }).summary.averageDisplay).toBe("—");
    expect(
      timeResult(
        [
          ["2026-12-03", "07:00"],
          ["2026-12-04", "08:00"],
        ],
        { periodDays: 7 },
      ).summary.averageDisplay,
    ).toBe("07:30");
  });

  it("shows no average delta when a window has no recorded time", () => {
    const format = chartAverageFormat(wakeup);
    const delta = (result: ReturnType<typeof timeResult>) =>
      formatValueDelta(
        result.summary.averageNumeric,
        result.previous?.averageNumeric ?? null,
        format,
      );

    // Previous week: planned days, no time — nothing to compare against.
    const onlyCurrent = timeResult([["2026-12-03", "07:00"]], { periodDays: 7 });
    expect(onlyCurrent.summary.averageNumeric).toBe(420);
    expect(onlyCurrent.previous?.averageNumeric).toBeNull();
    expect(delta(onlyCurrent)).toBe("");

    const onlyPrevious = timeResult([["2026-11-26", "08:00"]], { periodDays: 7 });
    expect(onlyPrevious.summary.averageNumeric).toBeNull();
    expect(onlyPrevious.summary.averageDisplay).toBe("—");
    expect(onlyPrevious.previous?.averageNumeric).toBe(480);
    // The difference in recorded days still exists.
    expect(onlyPrevious.previous?.totalNumeric).toBe(1);
    expect(delta(onlyPrevious)).toBe("");

    // 07:45 → 07:00.
    const both = timeResult(
      [
        ["2026-11-26", "07:45"],
        ["2026-12-03", "07:00"],
      ],
      { periodDays: 7 },
    );
    expect(delta(both)).toBe("▼ −45 мин");
  });

  it("ends the time axis on the whole hour above the latest time", () => {
    expect(timeAxisMax(510)).toBe(540);
    expect(timeAxisMax(541)).toBe(600);
    expect(timeAxisMax(480)).toBe(480);
    // An empty chart keeps an hour of scale; the day does not go past 24:00.
    expect(timeAxisMax(0)).toBe(60);
    expect(timeAxisMax(Number.NaN)).toBe(60);
    expect(timeAxisMax(-5)).toBe(60);
    expect(timeAxisMax(1_440)).toBe(1_440);
    expect(timeAxisMax(1_500)).toBe(1_440);

    // 06:15 and 08:30 recorded: 09:00 on top, 04:30 in the middle, 00:00 at
    // the bottom.
    const top = timeAxisMax(510);
    expect([formatClock(top), formatClock(top / 2), formatClock(0)]).toEqual([
      "09:00",
      "04:30",
      "00:00",
    ]);
  });

  it("summarises the recorded days as a mean time", () => {
    const points: Array<[string, string | null]> = [
      ["2026-12-01", "07:00"],
      ["2026-12-02", "08:00"],
      ["2026-12-03", "06:45"],
      ["2026-12-04", null],
    ];
    const summary = clockSummary(
      points.map(([date, time]) => toDailyPoint(wakeup, date, time)),
    );

    expect(summary).toEqual({ average: 435, days: 3 });
    expect(formatClock(summary?.average ?? -1)).toBe("07:15");
    expect(clockSummary([])).toBeNull();
    expect(
      clockSummary([toDailyPoint(wakeup, "2026-12-04", null)]),
    ).toBeNull();
  });
});
