import { describe, expect, it } from "vitest";
import type { Goal, GoalSchedule } from "../src/types";
import { dayCompletion } from "../src/goals/day-completion";

function makeGoal(overrides: Partial<Goal> & { id: string }): Goal {
  const schedule: GoalSchedule =
    (overrides.schedule as GoalSchedule) ?? { kind: "daily" };

  return {
    id: overrides.id,
    name: overrides.id,
    type: overrides.type ?? "binary",
    input: overrides.input ?? "toggle",
    target: overrides.target ?? null,
    step: overrides.step ?? null,
    unit: overrides.unit ?? "",
    icon: "★",
    color: "#8b7cf6",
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

const DATE = "2026-06-10";

describe("dayCompletion — единый расчёт дня", () => {
  it("незапланированная цель не входит в знаменатель", () => {
    const planned = makeGoal({ id: "planned" });
    const unplanned = makeGoal({
      id: "off",
      schedule: { kind: "weekdays", days: [1] }, // DATE — не понедельник
    });
    const day = dayCompletion([planned, unplanned], {
      date: DATE,
      goals: { planned: true },
      skips: [],
    });

    expect(day.planned).toBe(1);
    expect(day.completed).toBe(1);
    expect(day.ratio).toBe(1);
    expect(day.unplannedGoals.map((goal) => goal.id)).toEqual(["off"]);
  });

  it("пропущенная цель исключается и попадает в skippedIds", () => {
    const goal = makeGoal({ id: "run" });
    const day = dayCompletion([goal], {
      date: DATE,
      goals: {},
      skips: ["run"],
    });

    expect(day.planned).toBe(0);
    expect(day.ratio).toBe(0);
    expect(day.skippedIds).toEqual(["run"]);
  });

  it("дни до старта цели игнорируются", () => {
    const goal = makeGoal({ id: "new", start: "2026-06-15" });
    const day = dayCompletion([goal], { date: DATE, goals: {} });

    expect(day.planned).toBe(0);
    expect(day.unplannedGoals).toHaveLength(0);
  });

  it("значение, внесённое до старта, попадает в день", () => {
    const goal = makeGoal({ id: "back", start: "2026-06-15" });
    const day = dayCompletion([goal], {
      date: DATE,
      goals: { back: true },
    });

    expect(day.planned).toBe(1);
    expect(day.completed).toBe(1);
  });

  it("долгосрочные и системные цели не участвуют в дне", () => {
    const longTerm = makeGoal({ id: "book", type: "goal", target: 300 });
    const mood = makeGoal({ id: "djp_mood", system: true });
    const day = dayCompletion([longTerm, mood], {
      date: DATE,
      goals: { book: 5, djp_mood: 3 },
    });

    expect(day.planned).toBe(0);
    expect(day.completed).toBe(0);
  });

  it("счётчик завершается по нормативу действующей ревизии", () => {
    const goal = makeGoal({
      id: "pages",
      type: "counter",
      target: 30,
      revisions: [
        { from: null, target: 25, schedule: { kind: "daily" } },
        { from: "2026-06-09", target: 30, schedule: { kind: "daily" } },
      ],
    });

    // До смены норматива 27 страниц достаточно.
    const before = dayCompletion([goal], {
      date: "2026-06-08",
      goals: { pages: 27 },
    });
    expect(before.completed).toBe(1);

    // После смены — уже нет.
    const after = dayCompletion([goal], {
      date: "2026-06-10",
      goals: { pages: 27 },
    });
    expect(after.completed).toBe(0);
  });

  it("согласован с dayCompletion между экранами: те же числа из тех же данных", () => {
    const goals = [
      makeGoal({ id: "a" }),
      makeGoal({ id: "b" }),
      makeGoal({ id: "c", schedule: { kind: "weekdays", days: [1] } }),
    ];
    const values = { a: true };
    const first = dayCompletion(goals, { date: DATE, goals: values });
    const second = dayCompletion(goals, { date: DATE, goals: values });

    expect(first).toEqual(second);
    expect(first.planned).toBe(2);
    expect(first.completed).toBe(1);
    expect(first.ratio).toBeCloseTo(0.5);
  });
});
