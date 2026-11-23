import { describe, expect, it } from "vitest";
import { currentStreak, calculateChart } from "../src/stats/calculate";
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
});
