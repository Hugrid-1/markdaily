import { afterEach, describe, expect, it } from "vitest";
import {
  composeReadableBody,
  READABLE_FLAG,
  stripReadableBody,
} from "../src/data/day-body";
import { emptyDay, refreshDerivedDayFields } from "../src/data/day-schema";
import { normalizeGoal } from "../src/goals/normalize";
import { setTimeFormat } from "../src/utils/time";
import type { Goal } from "../src/types";

afterEach(() => {
  setTimeFormat("24h");
});

function goal(overrides: Partial<Goal>): Goal {
  return normalizeGoal(
    {
      id: "g1",
      name: "Цель",
      type: "binary",
      input: "toggle",
      color: "#8b7cf6",
      ...overrides,
    },
    0,
    new Set<string>(),
    false,
  ) as Goal;
}

describe("stripReadableBody", () => {
  it("passes legacy bodies through untouched", () => {
    const raw = "Мой день был хорош.\n\nВторая строка.";
    const result = stripReadableBody(raw);
    expect(result.readable).toBe(false);
    expect(result.userBody).toBe(raw);
  });

  it("removes generated sections and keeps the user zone", () => {
    const raw = [
      "<!-- markdaily:highlight -->",
      "> 💡 «Сделал дело»",
      "",
      "Текст пользователя.",
      "",
      "<!-- markdaily:media -->",
      "## Медиа",
      "![[attachments/photo.jpg]]",
      "",
      "<!-- markdaily:goals -->",
      "## Цели и трекеры",
      "- [x] 💪 Зарядка",
      "",
      "<!-- markdaily:readable -->",
    ].join("\n");

    const result = stripReadableBody(raw);
    expect(result.readable).toBe(true);
    expect(result.userBody).toBe("Текст пользователя.");
  });

  it("keeps trailing user notes written below the flag", () => {
    const raw = [
      "<!-- markdaily:highlight -->",
      "> 💡 «Цитата»",
      "",
      "<!-- markdaily:readable -->",
      "",
      "Мысль после секций.",
    ].join("\n");

    const result = stripReadableBody(raw);
    expect(result.userBody).toContain("Мысль после секций.");
  });
});

describe("composeReadableBody", () => {
  it("keeps a single pair of brackets for already embedded photo and audio links", () => {
    const day = emptyDay("2026-12-31");
    day.photos = ["![[Photos/a.jpg]]", "Photos/a.jpg"];
    day.audio = [{ link: "![[Audio/b.webm]]", duration: 1, createdAt: "", title: null, tags: [] }];
    const compose = (userBody: string) => composeReadableBody({ userBody, day, goals: [], highlight: null });
    const result = compose(stripReadableBody(compose("Diary")).userBody);
    expect(result).not.toContain("![[![[");
    expect(result.split("![[Photos/a.jpg]]")).toHaveLength(2);
    expect(result.split("![[Audio/b.webm]]")).toHaveLength(2);
    expect(result).toContain("Diary");
  });
  it("puts the highlight quote at the very top, then the user text", () => {
    const body = composeReadableBody({
      userBody: "Текст дня.",
      highlight: "Главный момент",
      day: emptyDay("2026-11-30"),
      goals: [],
    });

    const highlightIndex = body.indexOf("> 💡 «Главный момент»");
    const userIndex = body.indexOf("Текст дня.");
    expect(highlightIndex).toBeGreaterThanOrEqual(0);
    expect(highlightIndex).toBeLessThan(userIndex);
    expect(body.trimEnd().endsWith(READABLE_FLAG)).toBe(true);
  });

  it("skips empty sections entirely", () => {
    const body = composeReadableBody({
      userBody: "",
      highlight: null,
      day: emptyDay("2026-11-30"),
      goals: [],
    });

    expect(body).not.toContain("markdaily:media");
    expect(body).not.toContain("markdaily:goals");
    expect(body).not.toContain("markdaily:wellbeing");
    expect(body).not.toContain("markdaily:highlight");
    expect(body.trimEnd()).toBe(READABLE_FLAG);
  });

  it("round-trips through strip", () => {
    const userBody = "Утро прошло спокойно.";
    const day = emptyDay("2026-11-30");
    day.highlight = "Момент";
    day.mood = 4;
    day.energy = 5;
    const composed = composeReadableBody({
      userBody,
      highlight: day.highlight,
      day,
      goals: [],
    });

    const result = stripReadableBody(composed);
    expect(result.readable).toBe(true);
    expect(result.userBody).toBe(userBody);
  });

  it("renders media embeds", () => {
    const day = emptyDay("2026-11-30");
    day.photos = ["attachments/p1.jpg"];
    day.audio = [
      { link: "attachments/voice.webm", duration: 12, createdAt: "", title: null, tags: [] },
    ];
    const body = composeReadableBody({ userBody: "", highlight: null, day, goals: [] });

    expect(body).toContain("<!-- markdaily:media -->");
    expect(body).toContain("![[attachments/p1.jpg]]");
    expect(body).toContain("![[attachments/voice.webm]]");
  });

  it("renders goals as tasks with values and skips as ⊘", () => {
    const day = emptyDay("2026-11-30");
    day.goals = {
      walk: true,
      water: 4,
      work: "Работа",
      run: 0,
      alarm: "07:30",
    };
    day.skips = ["run"];

    const goals: Goal[] = [
      goal({ id: "walk", name: "Зарядка", type: "binary", input: "toggle", icon: "💪" }),
      goal({ id: "water", name: "Вода", type: "counter", target: 4, unit: "л", icon: "💧" }),
      goal({ id: "work", name: "Дело", type: "tracker", format: "enum", enumValues: ["Работа", "Дом"], icon: "⏳" }),
      goal({ id: "run", name: "Бег", type: "tracker", format: "number", target: 5, icon: "🏃" }),
      goal({ id: "alarm", name: "Подъём", type: "binary", input: "time", icon: "⏰" }),
    ];

    const body = composeReadableBody({ userBody: "", highlight: null, day, goals });

    expect(body).toContain("- [x] 💪 Зарядка");
    expect(body).toContain("- [x] 💧 Вода — 4 л");
    // Any enum value counts as done.
    expect(body).toContain("- [x] ⏳ Дело — Работа");
    expect(body).toContain("- ⊘ 🏃 Бег — не сегодня");
    expect(body).toContain("- [x] ⏰ Подъём — 07:30");
  });

  it("shows a time check-off in the chosen time format", () => {
    const day = emptyDay("2026-11-30");
    day.goals = { alarm: "07:00" };
    const goals: Goal[] = [
      goal({ id: "alarm", name: "Подъём", type: "binary", input: "time", icon: "⏰" }),
    ];

    const compose = (): string =>
      composeReadableBody({ userBody: "", highlight: null, day, goals });

    expect(compose()).toContain("- [x] ⏰ Подъём — 07:00");

    setTimeFormat("12h");
    expect(compose()).toContain("- [x] ⏰ Подъём — 7:00 AM");
  });

  it("ignores system goals and goals without data", () => {
    const day = emptyDay("2026-11-30");
    day.goals = { walk: true };
    const goals: Goal[] = [
      goal({ id: "walk", name: "Зарядка", icon: "💪" }),
      goal({ id: "mood", name: "Настроение", system: true, icon: "🙂" }),
      goal({ id: "other", name: "Нет данных", icon: "🎯" }),
    ];

    const body = composeReadableBody({ userBody: "", highlight: null, day, goals });
    expect(body).toContain("Зарядка");
    expect(body).not.toContain("Нет данных");
    expect(body).not.toContain("djp_mood");
  });

  it("renders wellbeing with faces and labels", () => {
    const day = emptyDay("2026-11-30");
    day.mood = 4;
    day.energy = 5;
    const body = composeReadableBody({ userBody: "", highlight: null, day, goals: [] });

    expect(body).toContain("<!-- markdaily:wellbeing -->");
    expect(body).toContain("🙂");
    expect(body).toContain("⚡");
  });
});

describe("refreshDerivedDayFields", () => {
  it("re-derives mood/energy after a goals mutation (first-entry bug)", () => {
    const day = emptyDay("2026-11-30");
    expect(day.mood).toBeNull();
    day.goals.djp_mood = 4;
    day.goals.djp_energy = 2;
    refreshDerivedDayFields(day);
    expect(day.mood).toBe(4);
    expect(day.energy).toBe(2);
    // Invalid values collapse to null, same as the parse path.
    day.goals.djp_mood = 99;
    refreshDerivedDayFields(day);
    expect(day.mood).toBeNull();
  });
});
