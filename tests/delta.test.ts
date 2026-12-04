import { describe, expect, it } from "vitest";
import {
  chartAverageFormat,
  chartTotalFormat,
  formatPercentDelta,
  formatValueDelta,
} from "../src/stats/delta";
import type { Goal } from "../src/types";

const counter: Goal = {
  id: "water",
  name: "Вода",
  type: "counter",
  input: "toggle",
  target: 8,
  step: 1,
  unit: "ст",
  icon: "💧",
  color: "",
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
const toggleHabit: Goal = {
  ...counter,
  id: "walk",
  type: "binary",
  target: null,
  step: null,
  unit: "",
};
const timeHabit: Goal = { ...toggleHabit, id: "wakeup", input: "time" };

describe("formatPercentDelta", () => {
  it("shows a rise with the arrow and percentage points", () => {
    expect(formatPercentDelta(52, 45)).toBe("▲ +7 п.п.");
  });

  it("shows a fall", () => {
    expect(formatPercentDelta(40, 52)).toBe("▼ −12 п.п.");
  });

  it("rounds to whole points", () => {
    expect(formatPercentDelta(51.4, 48.2)).toBe("▲ +3 п.п.");
  });

  it("marks no change", () => {
    expect(formatPercentDelta(50, 50)).toBe("±0");
  });

  it("returns nothing without a previous window", () => {
    expect(formatPercentDelta(50, null)).toBe("");
  });
});

describe("formatValueDelta", () => {
  it("formats rises through the given formatter", () => {
    expect(formatValueDelta(25, 20, (v) => `${v}`)).toBe("▲ +5");
  });

  it("formats falls with an absolute value", () => {
    expect(formatValueDelta(20, 25.5, (v) => `${v}`)).toBe("▼ −5.5");
  });

  it("tolerates floating noise", () => {
    expect(formatValueDelta(3.0000001, 3, (v) => `${v}`)).toBe("±0");
  });

  it("returns nothing without a previous window", () => {
    expect(formatValueDelta(10, null, (v) => `${v}`)).toBe("");
  });
});

describe("chart metric delta formatters", () => {
  it("shows the time check-off's average difference as a duration", () => {
    const format = chartAverageFormat(timeHabit);

    // 07:45 → 07:00.
    expect(formatValueDelta(420, 465, format)).toBe("▼ −45 мин");
    // 07:45 → 09:00.
    expect(formatValueDelta(540, 465, format)).toBe("▲ +1 ч 15 м");
    expect(formatValueDelta(420, 420, format)).toBe("±0");
    // The formatter itself gets the absolute difference.
    expect(format(-90)).toBe("1 ч 30 м");
  });

  it("keeps counters in their unit and the time check-off's «итог» in days", () => {
    expect(chartTotalFormat(counter)(5)).toBe("5 ст");
    expect(chartTotalFormat(timeHabit)(2)).toBe("2 дня");
    expect(chartAverageFormat(counter)(2.5)).toBe("2,5 ст");
    expect(formatValueDelta(25, 20, chartTotalFormat(counter))).toBe("▲ +5 ст");
  });

  it("puts the number in front of a check-off's unit", () => {
    // «▲ +дня» and «▲ +п.п.» without a number used to be the whole delta.
    expect(formatValueDelta(3, 1, chartTotalFormat(toggleHabit))).toBe("▲ +2 дня");
    expect(formatValueDelta(0.43, 0.14, chartAverageFormat(toggleHabit))).toBe("▲ +29 п.п.");
    expect(formatValueDelta(0.14, 0.43, chartAverageFormat(toggleHabit))).toBe("▼ −29 п.п.");
    expect(chartTotalFormat(toggleHabit)(1)).toBe("1 день");
  });
});
