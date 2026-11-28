import { describe, expect, it } from "vitest";
import {
  currentStreak,
  calculateChart,
  overallCompletionPercent,
} from "../src/stats/calculate";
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
