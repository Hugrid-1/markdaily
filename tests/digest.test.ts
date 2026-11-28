import { describe, expect, it } from "vitest";
import type { Goal, GoalSchedule, GoalValues } from "../src/types";
import { buildPeriodDigest } from "../src/stats/digest";

function makeGoal(overrides: Partial<Goal> & { id: string }): Goal {
  const schedule: GoalSchedule =
    (overrides.schedule as GoalSchedule) ?? { kind: "daily" };

  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    type: overrides.type ?? "binary",
    input: overrides.input ?? "toggle",
    target: overrides.target ?? null,
    step: overrides.step ?? null,
    unit: overrides.unit ?? "",
    icon: overrides.icon ?? "★",
    color: overrides.color ?? "#8b7cf6",
    note: "",
    status: overrides.status ?? "active",
    schedule,
    format: overrides.format ?? "number",
    enumValues: [],
    currency: "",
    deadline: null,
    start: overrides.start ?? null,
    revisions:
      overrides.revisions ??
      [{ from: null, target: overrides.target ?? null, schedule }],
    milestones: [],
    system: overrides.system ?? false,
    order: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const TODAY = "2026-11-30";

function entriesOf(
  list: Array<[string, GoalValues]>,
): ReadonlyMap<string, GoalValues> {
  return new Map(list);
}

describe("buildPeriodDigest", () => {
  it("counts completion, perfect and journal days over the window", () => {
    const run = makeGoal({ id: "run" });
    const read = makeGoal({ id: "read" });
    const digest = buildPeriodDigest({
      goals: [run, read],
      entries: entriesOf([
        ["2026-11-28", { run: true, read: true }],
        ["2026-11-29", { run: true }],
        ["2026-11-30", { run: true }],
      ]),
      skips: new Map(),
      today: TODAY,
      firstEntry: "2026-11-28",
      days: 7,
    });

    // The window is clipped to the first entry: three logged days with
    // two goals each — 4 of 6 planned completions.
    expect(digest.windowStart).toBe("2026-11-28");
    expect(digest.journalDays).toBe(3);
    expect(digest.completionPercent).toBeCloseTo(100 * (4 / 6), 0);
    expect(digest.perfectDays).toBe(1);
    expect(digest.topGoals[0]?.goalId).toBe("run");
  });

  it("hides the previous window when the journal is too young", () => {
    const run = makeGoal({ id: "run" });
    const digest = buildPeriodDigest({
      goals: [run],
      entries: entriesOf([["2026-11-30", { run: true }]]),
      skips: new Map(),
      today: TODAY,
      firstEntry: "2026-11-28",
      days: 7,
    });

    expect(digest.previousCompletionPercent).toBeNull();
    expect(digest.slippingGoals).toHaveLength(0);
  });

  it("compares against the previous window when it exists", () => {
    const run = makeGoal({ id: "run" });
    const values: Array<[string, GoalValues]> = [
      ["2026-11-20", { run: true }],
      ["2026-11-21", { run: true }],
      ["2026-11-22", { run: true }],
      ["2026-11-23", { run: true }],
      ["2026-11-24", { run: true }],
      ["2026-11-25", { run: true }],
    ];
    const digest = buildPeriodDigest({
      goals: [run],
      entries: entriesOf(values),
      skips: new Map(),
      today: TODAY,
      // The journal reaches back to the start of the previous window
      // (11-17..11-23), so a comparison is meaningful.
      firstEntry: "2026-11-17",
      days: 7,
    });

    // Previous window has 4 done of 7; current 11-24..11-30 has 2 of 7.
    expect(digest.previousCompletionPercent).not.toBeNull();
    expect(digest.completionPercent).toBeCloseTo((2 / 7) * 100, 0);
  });

  it("collects streaks of three days and more", () => {
    const run = makeGoal({ id: "run" });
    const digest = buildPeriodDigest({
      goals: [run],
      entries: entriesOf([
        ["2026-11-28", { run: true }],
        ["2026-11-29", { run: true }],
        ["2026-11-30", { run: true }],
      ]),
      skips: new Map(),
      today: TODAY,
      firstEntry: "2026-11-28",
      days: 7,
    });

    const streak = digest.streaks.find((item) => item.goalId === "run");
    expect(streak?.percent).toBe(3);
  });

  it("averages mood and energy over the window", () => {
    const run = makeGoal({ id: "run" });
    const digest = buildPeriodDigest({
      goals: [run],
      entries: entriesOf([
        ["2026-11-29", { run: true, djp_mood: 4, djp_energy: 2 }],
        ["2026-11-30", { run: true, djp_mood: 2 }],
      ]),
      skips: new Map(),
      today: TODAY,
      firstEntry: "2026-11-29",
      days: 7,
    });

    expect(digest.averageMood).toBe(3);
    expect(digest.averageEnergy).toBe(2);
  });

  it("marks slipping goals at ten points or more", () => {
    const run = makeGoal({ id: "run" });
    const values: Array<[string, GoalValues]> = [
      ["2026-11-17", { run: true }],
      ["2026-11-18", { run: true }],
      ["2026-11-19", { run: true }],
      ["2026-11-20", { run: true }],
      ["2026-11-21", { run: true }],
      ["2026-11-22", { run: true }],
      ["2026-11-23", { run: true }],
      ["2026-11-30", { run: true }],
    ];
    const digest = buildPeriodDigest({
      goals: [run],
      entries: entriesOf(values),
      skips: new Map(),
      today: TODAY,
      firstEntry: "2026-11-17",
      days: 7,
    });

    // 100% in the previous week, ~14% in the current one.
    expect(digest.slippingGoals).toHaveLength(1);
    expect(digest.slippingGoals[0]?.goalId).toBe("run");
  });
});
