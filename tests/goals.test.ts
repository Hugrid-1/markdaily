import { afterEach, describe, expect, it } from "vitest";
import type { Goal } from "../src/types";
import {
  goalIsCompleted,
  goalValueDisplay,
  isTimeOfDayGoal,
  normalizeGoal,
  normalizeGoals,
  updateGoalFromDraft,
} from "../src/goals/normalize";
import { resolveGoalOn } from "../src/goals/revisions";
import { todayIso } from "../src/utils/date";
import { setTimeFormat } from "../src/utils/time";

afterEach(() => {
  setTimeFormat("24h");
});

describe("time check-off values", () => {
  const wakeup = normalizeGoal({
    id: "wakeup",
    name: "Подъём",
    type: "binary",
    input: "time",
    color: "#8b7cf6",
  }) as Goal;

  it("is recognised by the shared predicate", () => {
    expect(isTimeOfDayGoal(wakeup)).toBe(true);
    expect(
      isTimeOfDayGoal({ type: "binary", input: "toggle" }),
    ).toBe(false);
    expect(isTimeOfDayGoal({ type: "tracker", input: "time" })).toBe(false);
  });

  it("counts only a real time of day as done", () => {
    expect(goalIsCompleted(wakeup, "7:30")).toBe(true);
    expect(goalIsCompleted(wakeup, "07:30")).toBe(true);
    expect(goalIsCompleted(wakeup, "00:00")).toBe(true);
    expect(goalIsCompleted(wakeup, "25:99")).toBe(false);
    expect(goalIsCompleted(wakeup, "24:00")).toBe(false);
    expect(goalIsCompleted(wakeup, null)).toBe(false);
    expect(goalIsCompleted(wakeup, true)).toBe(false);
  });

  it("shows the time in the display format", () => {
    expect(goalValueDisplay(wakeup, "19:30")).toBe("19:30");
    expect(goalValueDisplay(wakeup, "7:05")).toBe("07:05");
    expect(goalValueDisplay(wakeup, null)).toBe("—");

    setTimeFormat("12h");
    expect(goalValueDisplay(wakeup, "19:30")).toBe("7:30 PM");
    expect(goalValueDisplay(wakeup, "7:05")).toBe("7:05 AM");
  });

  it("shows an invalid stored value untouched instead of hiding it", () => {
    expect(goalValueDisplay(wakeup, "25:99")).toBe("25:99");
  });
});

describe("goal configuration normalization", () => {
  it("repairs invalid values and preserves stable ids", () => {
    const goals = normalizeGoals([
      {
        id: "wakeup",
        name: "Пробуждение",
        type: "binary",
        input: "time",
        color: "bad",
      },
      {
        id: "wakeup",
        name: "Duplicate",
        type: "counter",
        target: "4",
        step: "0.5",
      },
      {
        name: "No id",
        type: "tracker",
        step: -2,
      },
    ]);

    expect(goals).toHaveLength(3);
    expect(goals[0]?.id).toBe("wakeup");
    expect(goals[0]?.color).toBe("#8b7cf6");
    expect(goals[1]?.id).not.toBe("wakeup");
    expect(goals[1]?.target).toBe(4);
    expect(goals[1]?.step).toBe(0.5);
    expect(goals[2]?.target).toBeNull();
    expect(goals[2]?.step).toBe(1);
    expect(goals.map((goal) => goal.order)).toEqual([0, 1, 2]);
  });

  it("drops invalid entries instead of inventing unsafe ids", () => {
    expect(normalizeGoals(["x", { type: "counter" }])).toHaveLength(1);
  });

  it("preserves the goal id when renaming or changing counter settings", () => {
    const original: Goal = {
      id: "wakeup",
      name: "Пробуждение",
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
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const updated = updateGoalFromDraft(original, {
      name: "Новое название",
      type: "counter",
      input: "toggle",
      target: "4",
      step: "2",
      unit: "мин",
      icon: "⏰",
      color: "#3ab0f0",
      note: "проверка",
      scheduleKind: "daily",
      scheduleDays: [1, 2, 3, 4, 5],
      scheduleTimes: "3",
      format: "number",
      enumValues: [],
      currency: "",
      deadline: "",
      start: "",
      milestones: [],
    });

    expect(updated.id).toBe("wakeup");
    expect(updated.name).toBe("Новое название");
    expect(updated.target).toBe(4);
    expect(updated.step).toBe(2);
  });

  it("creates a dated revision when the target changes", () => {
    const original: Goal = {
      id: "pages",
      name: "Чтение",
      type: "counter",
      input: "toggle",
      target: 25,
      step: 1,
      unit: "стр",
      icon: "📚",
      color: "#8b7cf6",
      note: "",
      status: "active",
      schedule: { kind: "daily" },
      format: "number",
      enumValues: [],
      currency: "",
      deadline: null,
      start: "2026-01-01",
      revisions: [
        { from: null, target: 25, schedule: { kind: "daily" } },
      ],
      milestones: [],
      system: false,
      order: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const updated = updateGoalFromDraft(original, {
      name: "Чтение",
      type: "counter",
      input: "toggle",
      target: "30",
      step: "1",
      unit: "стр",
      icon: "📚",
      color: "#8b7cf6",
      note: "",
      scheduleKind: "daily",
      scheduleDays: [1, 2, 3, 4, 5],
      scheduleTimes: "3",
      format: "number",
      enumValues: [],
      currency: "",
      deadline: "",
      start: "2026-01-01",
      milestones: [],
    });

    // Top-level norms point at the new revision…
    expect(updated.target).toBe(30);
    // …and the history keeps the dated base + today's revision.
    expect(updated.revisions).toHaveLength(2);
    expect(updated.revisions[0]?.from).toBeNull();
    expect(updated.revisions[0]?.target).toBe(25);
    expect(updated.revisions[1]?.from).toBe(todayIso());
    expect(updated.revisions[1]?.target).toBe(30);

    // Yesterday is judged by the old norm, today by the new one.
    const yesterday = resolveGoalOn(updated, "2026-06-01");
    expect(yesterday.target).toBe(25);
    const todayResolved = resolveGoalOn(updated, todayIso());
    expect(todayResolved.target).toBe(30);
  });

  it("normalizes milestones and drops invalid ones", () => {
    const goal = normalizeGoal({
      id: "book",
      name: "Книга",
      type: "goal",
      target: "300",
      deadline: "2027-01-01",
      milestones: [
        { target: 100, label: "Первая книга" },
        { target: -5, label: "мусор" },
        { target: 200, label: "Половина" },
      ],
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    expect(goal).not.toBeNull();
    expect(goal?.milestones).toEqual([
      { target: 100, label: "Первая книга" },
      { target: 200, label: "Половина" },
    ]);
  });
});
