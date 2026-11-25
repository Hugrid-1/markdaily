import { describe, expect, it } from "vitest";
import type { Goal, GoalSchedule } from "../src/types";
import { normalizeGoals, goalIsCompleted } from "../src/goals/normalize";
import {
  isGoalScheduledOn,
  isoWeekday,
  scheduleLabel,
  startOfIsoWeek,
} from "../src/goals/schedule";
import {
  currentStreak,
  overallCompletionPercent,
  wellbeingCorrelation,
} from "../src/stats/calculate";

function makeGoal(schedule: GoalSchedule): Goal {
  return {
    id: "run",
    name: "Бег",
    type: "counter",
    input: "toggle",
    target: 3,
    step: 1,
    unit: "км",
    icon: "🏃",
    color: "#4cc38a",
    note: "",
    status: "active",
    schedule,
    format: "number",
    enumValues: [],
    currency: "",
    deadline: null,
    start: null,
    revisions: [{ from: null, target: 3, schedule }],
    milestones: [],
    system: false,
    order: 0,
    createdAt: "",
    updatedAt: "",
  };
}

// 2026-11-16 is Monday, 2026-11-22 is Sunday, 2026-11-23 is Monday.
describe("goal schedules", () => {
  it("maps ISO dates to weekdays with Monday as 1", () => {
    expect(isoWeekday("2026-11-23")).toBe(1);
    expect(isoWeekday("2026-11-20")).toBe(5);
    expect(isoWeekday("2026-11-22")).toBe(7);
  });

  it("finds the start of the ISO week", () => {
    expect(startOfIsoWeek("2026-11-23")).toBe("2026-11-23");
    expect(startOfIsoWeek("2026-11-22")).toBe("2026-11-16");
    expect(startOfIsoWeek("2026-11-19")).toBe("2026-11-16");
  });

  it("marks only planned weekdays as scheduled", () => {
    const goal = makeGoal({ kind: "weekdays", days: [1, 3, 5] });

    expect(isGoalScheduledOn(goal, "2026-11-23")).toBe(true);
    expect(isGoalScheduledOn(goal, "2026-11-24")).toBe(false);
    expect(isGoalScheduledOn(goal, "2026-11-25")).toBe(true);
    expect(scheduleLabel(goal)).toBe("Пн, Ср, Пт");
  });

  it("skips unplanned days in the streak instead of breaking it", () => {
    const goal = makeGoal({ kind: "weekdays", days: [1, 3, 5] });
    const entries = new Map(
      [
        ["2026-11-20", { run: 3 }],
        ["2026-11-23", { run: 3 }],
      ] as const,
    );

    expect(currentStreak(goal, entries, "2026-11-23")).toBe(2);
  });

  it("counts consecutive satisfied weeks for timesPerWeek goals", () => {
    const goal = makeGoal({ kind: "timesPerWeek", times: 2 });
    const entries = new Map(
      [
        ["2026-11-10", { run: 3 }],
        ["2026-11-11", { run: 3 }],
        ["2026-11-17", { run: 3 }],
        ["2026-11-18", { run: 3 }],
        ["2026-11-23", { run: 3 }],
      ] as const,
    );

    // Week of 16th is satisfied (2 runs), current week started Monday and
    // has only one run so far — the streak is one full week.
    expect(currentStreak(goal, entries, "2026-11-23")).toBe(2);
  });

  it("excludes unplanned days from completion denominators", () => {
    const goal = makeGoal({ kind: "weekdays", days: [1] });
    const entries = new Map([["2026-11-23", { run: 3 }]] as const);
    const dates = [
      "2026-11-17",
      "2026-11-18",
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
      "2026-11-23",
    ];

    expect(overallCompletionPercent([goal], entries, dates)).toBe(100);
  });
});

describe("wellbeing correlation", () => {
  const goal = makeGoal({ kind: "daily" });

  it("returns null correlation until enough days are collected", () => {
    const entries = new Map([["2026-11-23", { djp_mood: 4, run: 3 }]] as const);
    const result = wellbeingCorrelation(entries, [goal], ["2026-11-23"]);

    expect(result.correlation).toBeNull();
    expect(result.points).toBe(1);
  });

  it("detects a positive link between mood and completion", () => {
    const entries = new Map<string, Record<string, number>>([
      ["2026-11-16", { djp_mood: 1, run: 0 }],
      ["2026-11-17", { djp_mood: 2, run: 0 }],
      ["2026-11-18", { djp_mood: 3, run: 3 }],
      ["2026-11-19", { djp_mood: 4, run: 3 }],
      ["2026-11-20", { djp_mood: 5, run: 3 }],
    ]);
    const dates = Array.from(entries.keys()).sort();

    const result = wellbeingCorrelation(entries, [goal], dates);
    expect(result.correlation).not.toBeNull();
    expect(result.correlation as number).toBeGreaterThan(0.8);
    expect(result.correlation as number).toBeLessThanOrEqual(1);
    expect(result.label).toContain("прямая");
  });
});

describe("status migration and tracker formats", () => {
  it("migrates the legacy archived flag to a status", () => {
    const goals = normalizeGoals([
      { id: "old", name: "Старая", type: "counter", archived: true },
      { id: "new", name: "Новая", type: "counter" },
    ]);

    expect(goals[0]?.status).toBe("archived");
    expect(goals[1]?.status).toBe("active");
    expect(goals[0]?.schedule).toEqual({ kind: "daily" });
    expect(goals[0]?.format).toBe("number");
    expect(goals[0]?.system).toBe(false);
  });

  it("treats enum tracker values as completed strings", () => {
    const goal = makeGoal({ kind: "daily" });
    const enumGoal: Goal = {
      ...goal,
      type: "tracker",
      format: "enum",
      enumValues: ["Ночь", "Утро"],
    };

    expect(goalIsCompleted(enumGoal, "Ночь")).toBe(true);
    expect(goalIsCompleted(enumGoal, "")).toBe(false);
    expect(goalIsCompleted(enumGoal, 3)).toBe(false);
  });
});
