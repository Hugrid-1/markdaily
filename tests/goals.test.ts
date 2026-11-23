import { describe, expect, it } from "vitest";
import type { Goal } from "../src/types";
import {
  normalizeGoals,
  updateGoalFromDraft,
} from "../src/goals/normalize";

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
    });

    expect(updated.id).toBe("wakeup");
    expect(updated.name).toBe("Новое название");
    expect(updated.target).toBe(4);
    expect(updated.step).toBe(2);
  });
});
