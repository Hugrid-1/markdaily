// Store lifecycle on an in-memory fake vault: the persistence, race and
// error-path behaviors the pure-logic suite cannot cover.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppStore } from "../src/data/store";
import type { Chart } from "../src/types";
import { SCHEMA_VERSION } from "../src/constants";
import { todayIso } from "../src/utils/date";
import { clockSummary } from "../src/stats/calculate";
import { formatClock, getTimeFormat, setTimeFormat } from "../src/utils/time";
import { t } from "../src/i18n";
import type { GoalDraft } from "../src/goals/normalize";
import { createTestApp, FakeVault, notices, TFile } from "./mocks/obsidian";

afterEach(() => {
  setTimeFormat("24h");
});

export const GOALS_TEMPLATE = `---
djp_version: ${SCHEMA_VERSION}
djp_goals:
  - id: g1
    name: Вода
    type: counter
    target: 8
    step: 1
    unit: ст
    icon: 💧
    status: active
    schedule:
      kind: daily
    order: 0
    createdAt: 2026-01-01T00:00:00.000Z
    updatedAt: 2026-01-01T00:00:00.000Z
---

# Цели
`;

export const STATS_TEMPLATE = `---
djp_version: ${SCHEMA_VERSION}
djp_charts: []
djp_layout: []
---

# Статистика
`;

export interface StoreHarness {
  store: AppStore;
  vault: FakeVault;
  getPersisted: () => unknown;
}

export function createHarness(
  initialFiles: Record<string, string> = {},
  existing?: FakeVault,
  rawSettings: unknown = {},
): StoreHarness {
  const vault = existing ?? new FakeVault(initialFiles);
  const app = createTestApp(vault);
  let persisted: unknown = null;
  const store = new AppStore({
    app,
    rawSettings,
    persistSettings: async (settings) => {
      persisted = settings;
    },
    registerEvent: () => {},
  });
  return { store, vault, getPersisted: () => persisted };
}

/** Detached void-chains from vault events (refreshGalleryIndex etc.)
 * need a few loop turns to finish before assertions. */
export const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 10));

export function minimalDraft(overrides: Partial<GoalDraft> = {}): GoalDraft {
  return {
    name: "Вода",
    type: "counter",
    input: "toggle",
    target: "8",
    step: "1",
    unit: "ст",
    icon: "💧",
    color: "",
    note: "",
    scheduleKind: "daily",
    scheduleDays: [],
    scheduleTimes: "3",
    format: "number",
    enumValues: [],
    currency: "",
    deadline: "",
    start: "",
    milestones: [],
    ...overrides,
  };
}

beforeEach(() => {
  notices.length = 0;
});

describe("store lifecycle on a fake vault", () => {
  it("loads goals and stats from existing config files", async () => {
    const { store } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
    });

    await store.initialize();
    await settle();

    const goalIds = store.getSnapshot().goals.map((goal) => goal.id);
    expect(goalIds).toContain("g1");
    expect(notices).toEqual([]);
    store.dispose();
  });

  it("creates missing config files on a fresh vault", async () => {
    const { store, vault } = createHarness();

    await store.initialize();
    await settle();

    expect(vault.getFileContent("Journal/config/goals.md")).toContain(
      "djp_goals: []",
    );
    expect(vault.getFileContent("Journal/config/stats.md")).toContain(
      "djp_charts: []",
    );
    store.dispose();
  });

  it("createGoal persists into goals.md and a fresh store reads it back", async () => {
    const { store, vault } = createHarness();
    await store.initialize();
    await settle();

    const goal = await store.createGoal(minimalDraft());
    const saved = vault.getFileContent("Journal/config/goals.md") ?? "";
    expect(saved).toContain(goal.id);
    store.dispose();

    const second = createHarness({}, vault);
    await second.store.initialize();
    await settle();
    expect(
      second.store.getSnapshot().goals.map((item) => item.id),
    ).toContain(goal.id);
    second.store.dispose();
  });

  it("updates both scales before saving and clears only the repeated choice", async () => {
    const { store, vault } = createHarness();
    await store.initialize();
    const date = "2026-01-15";
    await store.selectDate(date);
    const mood = store.setWellbeing(date, { mood: 4 });
    expect(store.getSnapshot().day?.data?.mood).toBe(4);
    const energy = store.setWellbeing(date, { energy: 2 });
    expect(store.getSnapshot().day?.data).toMatchObject({ mood: 4, energy: 2 });
    const clear = store.setWellbeing(date, { mood: null });
    expect(store.getSnapshot().day?.data).toMatchObject({ mood: null, energy: 2 });
    await Promise.all([mood, energy, clear]);
    await store.reloadSelectedDay();
    expect(store.getSnapshot().day?.data).toMatchObject({ mood: null, energy: 2 });
    const entry = vault.getFileContent(`Journal/2026/01/${date}.md`);
    expect(entry).toContain("djp_energy: 2");
    expect(entry).not.toContain("djp_mood:");
    store.dispose();
  });

  it("setGoalValue on the selected day writes the day note", async () => {
    const { store, vault } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
    });
    await store.initialize();
    await settle();

    const date = "2026-01-15";
    await store.selectDate(date);
    await settle();

    await store.setGoalValue(date, "g1", 3);
    await settle();

    const content = vault.getFileContent(`Journal/2026/01/${date}.md`) ?? "";
    expect(content).toContain("djp_goals:");
    expect(content).toContain("g1");
    expect(store.getSnapshot().day?.data?.goals.g1).toBe(3);
    store.dispose();
  });
});

describe("goal data safety (iteration-6)", () => {
  it("a failed goals reload keeps the list and blocks writes until reload", async () => {
    const { store, vault } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
    });
    await store.initialize();
    await settle();
    expect(store.getSnapshot().goals.length).toBeGreaterThan(0);

    // Corrupt the config the way a mid-sync write would.
    vault.putFile("Journal/config/goals.md", "---\ndjp_goals: [unclosed\n---\nbroken\n");
    await store.reloadGoals();
    await settle();

    const before = store.getSnapshot().goals.map((goal) => goal.id);
    expect(before).toContain("g1");

    await expect(store.createGoal(minimalDraft())).rejects.toThrow();
    // The broken file must not have been replaced by a one-goal list.
    expect(vault.getFileContent("Journal/config/goals.md")).toContain(
      "unclosed",
    );

    vault.putFile("Journal/config/goals.md", GOALS_TEMPLATE);
    await store.reloadGoals();
    await settle();
    const goal = await store.createGoal(minimalDraft());
    expect(
      vault.getFileContent("Journal/config/goals.md") ?? "",
    ).toContain(goal.id);
    store.dispose();
  });
});

describe("day error isolation (iteration-6)", () => {
  class SlowVault extends FakeVault {
    slowPaths = new Set<string>();
    override async process(
      file: TFile,
      fn: (content: string) => string | Promise<string>,
    ): Promise<string> {
      if (this.slowPaths.has(file.path)) {
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      return super.process(file, fn);
    }
  }

  function createSlowHarness(files: Record<string, string>) {
    const vault = new SlowVault(files);
    const app = createTestApp(vault);
    const store = new AppStore({
      app,
      rawSettings: {},
      persistSettings: async () => {},
      registerEvent: () => {},
    });
    return { store, vault };
  }

  const dayFile = (date: string): string => `Journal/2026/01/${date}.md`;
  const dayMarkdown = (body: string): string =>
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: 2026-01-15\ndjp_goals: {}\ndjp_meta:\n  createdAt: 2026-01-15T00:00:00.000Z\n  updatedAt: 2026-01-15T00:00:00.000Z\n---\n\n${body}\n`;

  it("a failed saveText does not spill into a day opened meanwhile", async () => {
    const { store, vault } = createSlowHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
      [dayFile("2026-01-15")]: dayMarkdown("День А"),
      [dayFile("2026-01-16")]: dayMarkdown("День Б"),
    });
    await store.initialize();
    await settle();

    await store.selectDate("2026-01-15");
    await settle();

    // Break the note so the queued write fails inside vault.process, and
    // stall the write so the day switch below happens first.
    vault.slowPaths.add(dayFile("2026-01-15"));
    vault.putFile(dayFile("2026-01-15"), "---\ndjp_goals: [unclosed\n---\nbroken\n");

    const pending = store.saveText("новый текст");
    await store.selectDate("2026-01-16");
    await settle();
    await expect(pending).rejects.toThrow();

    expect(store.getSnapshot().day?.date).toBe("2026-01-16");
    expect(store.getSnapshot().day?.data?.body).toContain("День Б");
    expect(store.getSnapshot().day?.status).toBe("ready");
    store.dispose();
  });

  it("a failed goal mutation does not spill into a day opened meanwhile", async () => {
    const { store, vault } = createSlowHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
      [dayFile("2026-01-15")]: dayMarkdown("День А"),
      [dayFile("2026-01-16")]: dayMarkdown("День Б"),
    });
    await store.initialize();
    await settle();

    await store.selectDate("2026-01-15");
    await settle();

    vault.slowPaths.add(dayFile("2026-01-15"));
    vault.putFile(dayFile("2026-01-15"), "---\ndjp_goals: [unclosed\n---\nbroken\n");

    const pending = store.setGoalValue("2026-01-15", "g1", 3);
    await store.selectDate("2026-01-16");
    await settle();
    await expect(pending).rejects.toThrow();

    expect(store.getSnapshot().day?.date).toBe("2026-01-16");
    expect(store.getSnapshot().day?.data?.body).toContain("День Б");
    expect(store.getSnapshot().day?.status).toBe("ready");
    store.dispose();
  });
});

describe("statistics and gallery indexes (iteration-6)", () => {
  const goalsWithG1 = GOALS_TEMPLATE;
  const dayFile = (date: string): string => `Journal/${date.slice(0, 4)}/${date.slice(5, 7)}/${date}.md`;
  const minimalDay = (date: string): string =>
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: ${date}\ndjp_goals: {}\ndjp_meta:\n  createdAt: ${date}T00:00:00.000Z\n  updatedAt: ${date}T00:00:00.000Z\n---\n\nдень\n`;

  it("saves the draft to the old folder and opens the same date in the new one", async () => {
    const date = "2026-01-15";
    const other = "Notes/2026/01/2026-01-15.md";
    const { store, vault } = createHarness({
      [dayFile(date)]: minimalDay(date),
      [other]: minimalDay(date).replace("день", "other journal"),
    });
    await store.initialize();
    await store.selectDate(date);
    const unregister = store.registerFlusher(async () => {
      await store.saveText("old draft");
    });

    await store.saveSettings({ journalFolder: "Notes" });
    unregister();
    expect(vault.getFileContent(dayFile(date))).toContain("old draft");
    expect(vault.getFileContent(other)).toContain("other journal");
    expect(store.getSnapshot().day?.data?.body.trim()).toBe("other journal");

    await store.saveSettings({ journalFolder: "Empty" });
    expect(store.getSnapshot().day).toMatchObject({ date, virtual: true, data: { body: "" } });
    expect(vault.getFileContent("Empty/2026/01/2026-01-15.md")).toBeUndefined();
    store.dispose();
  });

  it("keeps the current journal when the draft cannot be saved", async () => {
    const date = "2026-01-15";
    const { store } = createHarness({ [dayFile(date)]: minimalDay(date) });
    await store.initialize();
    await store.selectDate(date);
    const unregister = store.registerFlusher(() => Promise.reject(new Error("write failed")));

    await expect(store.saveSettings({ journalFolder: "Notes" })).rejects.toThrow("write failed");
    expect(store.getSnapshot().settings.journalFolder).toBe("Journal");
    expect(store.getSnapshot().day?.data?.body.trim()).toBe("день");
    unregister();
    store.dispose();
  });

  it("changing the journal folder rebuilds the stats index", async () => {
    const { store } = createHarness({
      "Journal/config/goals.md": goalsWithG1,
      "Journal/config/stats.md": STATS_TEMPLATE,
      [dayFile("2026-01-01")]: `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: 2026-01-01\ndjp_goals:\n  g1: 1\n---\n\nдень\n`,
    });
    await store.initialize();
    await settle();

    const chart = await store.createChart({
      goalId: "g1",
      title: "История",
      type: "line",
      period: "all",
      periodDays: 30,
      aggregation: "sum",
      color: "",
    });

    // Old-folder data is visible before the switch.
    const before = await store.calculateChart(chart);
    expect(JSON.stringify(before)).toContain("2026-01-01");

    await store.saveSettings({ journalFolder: "Notes" });
    await settle();

    const after = await store.calculateChart(chart);
    expect(JSON.stringify(after)).not.toContain("2026-01-01");
    store.dispose();
  });

  it("a body-only save refreshes the journal streak", async () => {
    const { store, vault } = createHarness({
      "Journal/config/goals.md": goalsWithG1,
      "Journal/config/stats.md": STATS_TEMPLATE,
    });
    await store.initialize();
    await settle();

    const stale = await store.overallSummary();
    expect(stale.journalStreak).toBe(0);

    const today = todayIso();
    await store.openToday();
    await store.saveText("запись дня");
    await settle();

    const fresh = await store.overallSummary();
    expect(fresh.journalStreak).toBe(1);
    expect(
      vault.getFileContent(`Journal/${today.slice(0, 4)}/${today.slice(5, 7)}/${today}.md`) ?? "",
    ).toContain("запись дня");
    store.dispose();
  });

  it("creating a new day does not duplicate a gallery card", async () => {
    const files: Record<string, string> = {
      "Journal/config/goals.md": goalsWithG1,
      "Journal/config/stats.md": STATS_TEMPLATE,
    };
    for (let day = 26; day >= 1; day -= 1) {
      const date = `2026-01-${String(day).padStart(2, "0")}`;
      files[dayFile(date)] = minimalDay(date);
    }
    const { store } = createHarness(files);
    await store.initialize();
    await settle();

    // First page holds the 24 newest days (2026-01-26 … 2026-01-03).
    expect(store.getSnapshot().gallery.loadedCount).toBe(24);

    const today = todayIso();
    await store.openToday();
    await store.setGoalValue(today, "g1", 1);
    await settle();
    await store.loadGalleryPage();
    await settle();

    const dates = store.getSnapshot().gallery.results.map((card) => card.date);
    expect(new Set(dates).size).toBe(dates.length);
    expect(store.getSnapshot().gallery.loadedCount).toBe(27);
    store.dispose();
  });

  it("refreshing the gallery index drops stale card caches", async () => {
    const { store, vault } = createHarness({
      "Journal/config/goals.md": goalsWithG1,
      "Journal/config/stats.md": STATS_TEMPLATE,
      [dayFile("2026-01-15")]: minimalDay("2026-01-15"),
    });
    await store.initialize();
    await settle();
    expect(store.getSnapshot().gallery.results.length).toBe(1);

    // External rename: the old path disappears, the new one appears.
    vault.putFile(dayFile("2026-01-16"), minimalDay("2026-01-16"));
    vault.removeFile(dayFile("2026-01-15"));
    vault.fireEvent("rename", dayFile("2026-01-16"), dayFile("2026-01-15"));
    await settle();

    const dates = store.getSnapshot().gallery.results.map((card) => card.date);
    expect(dates).toContain("2026-01-16");
    expect(dates).not.toContain("2026-01-15");
    store.dispose();
  });
});

describe("frontmatter comment preservation (iteration-6)", () => {
  const COMMENT_NOTE = `---
djp_version: ${SCHEMA_VERSION}
djp_date: 2026-01-15
# наша годовщина — не трогать
djp_goals: {}
djp_meta:
  createdAt: 2026-01-15T00:00:00.000Z
  updatedAt: 2026-01-15T00:00:00.000Z
---

Текст дня
`;

  it("a goal edit keeps the user frontmatter comment", async () => {
    const { store, vault } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
      "Journal/2026/01/2026-01-15.md": COMMENT_NOTE,
    });
    await store.initialize();
    await settle();
    await store.selectDate("2026-01-15");
    await settle();

    await store.setGoalValue("2026-01-15", "g1", 2);
    await settle();

    const content = vault.getFileContent("Journal/2026/01/2026-01-15.md") ?? "";
    expect(content).toContain("# наша годовщина — не трогать");
    expect(content).toContain("g1");
    store.dispose();
  });

  for (const event of ["create", "rename"] as const) {
    it(`loads a note that appears via ${event} while a virtual day is visible`, async () => {
      const { store, vault } = createHarness({
        "Journal/config/goals.md": GOALS_TEMPLATE,
        "Journal/config/stats.md": STATS_TEMPLATE,
      });
      await store.initialize();
      await store.selectDate("2026-01-15");
      const path = "Journal/2026/01/2026-01-15.md";
      expect(store.getSnapshot().day?.virtual).toBe(true);
      vault.putFile(path, COMMENT_NOTE, { fire: false });
      vault.fireEvent(event, path, "draft.md");
      await settle();
      expect(store.getSnapshot().day?.data?.body).toContain("Текст дня");
      expect(store.getSnapshot().day?.virtual).toBeFalsy();
      store.dispose();
    });
  }

  it("checks the current user zone inside the write even before a create event", async () => {
    const { store, vault } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
    });
    await store.initialize();
    await store.selectDate("2026-01-15");
    const path = "Journal/2026/01/2026-01-15.md";
    vault.putFile(path, COMMENT_NOTE, { fire: false });
    await expect(store.saveText("черновик")).rejects.toThrow();
    expect(vault.getFileContent(path)).toBe(COMMENT_NOTE);
    store.dispose();
  });

  it("an external modify during a pending draft shows a conflict and keeps the body", async () => {
    const { store, vault } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
      "Journal/2026/01/2026-01-15.md": COMMENT_NOTE,
    });
    await store.initialize();
    await settle();
    await store.selectDate("2026-01-15");
    await settle();
    expect(store.getSnapshot().day?.data?.body).toContain("Текст дня");

    // openDay touches selfWrites to suppress the modify Obsidian fires
    // on first read; an external edit must arrive after that window.
    await new Promise((resolve) => setTimeout(resolve, 800));

    store.setDraftDirty("2026-01-15", true);

    const external = COMMENT_NOTE.replace(
      "Текст дня",
      "Текст с другого устройства",
    );
    vault.putFile("Journal/2026/01/2026-01-15.md", external);
    vault.fireEvent("modify", "Journal/2026/01/2026-01-15.md");
    await settle();

    expect(store.getSnapshot().day?.data?.body).toContain("Текст дня");
    expect(store.getSnapshot().day?.data?.body).not.toContain(
      "другого устройства",
    );
    expect(notices).toContain(t("store.day.externalConflict"));

    // After the draft is flushed, the external content applies again.
    store.setDraftDirty("2026-01-15", false);
    vault.fireEvent("modify", "Journal/2026/01/2026-01-15.md");
    await settle();
    expect(store.getSnapshot().day?.data?.body).toContain(
      "Текст с другого устройства",
    );
    store.dispose();
  });
});

describe("time format preference", () => {
  it("is persisted, pushed to pure modules and expires cached displays once", async () => {
    const { store, getPersisted } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
    });
    await store.initialize();
    await settle();
    expect(getTimeFormat()).toBe("24h");

    const versionBefore = store.getSnapshot().statsVersion;
    await store.saveUiPreferences({ timeFormat: "12h" });

    expect(store.getSnapshot().settings.timeFormat).toBe("12h");
    expect(getTimeFormat()).toBe("12h");
    expect(getPersisted()).toMatchObject({ timeFormat: "12h" });
    // Cached chart/detail data carries ready-made time strings.
    expect(store.getSnapshot().statsVersion).toBe(versionBefore + 1);

    // Saving the same value again is a no-op for the caches.
    await store.saveUiPreferences({ timeFormat: "12h" });
    expect(store.getSnapshot().statsVersion).toBe(versionBefore + 1);

    // Other UI preferences do not touch the format.
    await store.saveUiPreferences({ editorMode: "preview" });
    expect(getTimeFormat()).toBe("12h");
    store.dispose();
  });

  it("survives a restart: a new store reads the saved format", async () => {
    createHarness({}, undefined, { timeFormat: "12h" });
    expect(getTimeFormat()).toBe("12h");

    createHarness({}, undefined, { timeFormat: "bananas" });
    expect(getTimeFormat()).toBe("24h");
  });
});

describe("time check-off history", () => {
  const wakeupGoals = `---
djp_version: ${SCHEMA_VERSION}
djp_goals:
  - id: wakeup
    name: Подъём
    type: binary
    input: time
    target:
    step:
    unit: ""
    icon: "⏰"
    color: "#8b7cf6"
    note: ""
    status: active
    schedule:
      kind: daily
    format: number
    enumValues: []
    currency: ""
    deadline:
    start: 2026-01-01
    revisions:
      - from:
        target:
        schedule:
          kind: daily
    milestones: []
    system: false
    createdAt: 2026-01-01T00:00:00.000Z
    updatedAt: 2026-01-01T00:00:00.000Z
---

# Цели
`;

  const timeDay = (date: string, time: string): string =>
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: ${date}\ndjp_goals:\n  wakeup: "${time}"\ndjp_meta:\n  createdAt: ${date}T00:00:00.000Z\n  updatedAt: ${date}T00:00:00.000Z\n---\n\nдень\n`;

  const createWakeupHarness = (): StoreHarness =>
    createHarness({
      "Journal/config/goals.md": wakeupGoals,
      "Journal/config/stats.md": STATS_TEMPLATE,
      "Journal/2026/01/2026-01-15.md": timeDay("2026-01-15", "07:00"),
      "Journal/2026/01/2026-01-20.md": timeDay("2026-01-20", "08:00"),
      "Journal/2026/02/2026-02-03.md": timeDay("2026-02-03", "06:45"),
    });

  it("labels the monthly bars with each month's mean time, not «Пропущено»", async () => {
    const { store } = createWakeupHarness();
    await store.initialize();
    await settle();

    const history = await store.goalHistory("wakeup", null);
    expect(history).not.toBeNull();
    const byKey = new Map((history?.monthly ?? []).map((bucket) => [bucket.key, bucket]));

    expect(byKey.get("2026-01")).toMatchObject({ display: "07:30", numeric: 450, filled: 2 });
    expect(byKey.get("2026-02")).toMatchObject({ display: "06:45", numeric: 405, filled: 1 });
    // Months without a record are «—», never «Пропущено».
    expect(byKey.get("2026-03")?.display).toBe("—");
    expect((history?.monthly ?? []).some((bucket) => bucket.display === "Пропущено")).toBe(false);
    store.dispose();
  });

  it("feeds the «итог» line from the recorded points where the numeric total is empty", async () => {
    const { store } = createWakeupHarness();
    await store.initialize();
    await settle();

    // The progress total counts numeric values only, so a time check-off
    // stays at zero — which used to read «всего 0 · дней 0» over three
    // recorded days. The page summarises the recorded points instead.
    const progress = await store.goalProgress("wakeup");
    expect([progress.total, progress.days]).toEqual([0, 0]);

    const history = await store.goalHistory("wakeup", null);
    const summary = clockSummary(history?.points ?? []);
    expect(summary).toEqual({ average: 435, days: 3 });
    expect(
      t("goalDetail.clockLine", {
        time: formatClock(summary?.average ?? -1),
        days: summary?.days ?? 0,
      }),
    ).toBe("в среднем 07:15 · дней 3");
    store.dispose();
  });
});

describe("completion history and saved charts", () => {
  const dayPath = (date: string) => "Journal/" + date.slice(0, 4) + "/" + date.slice(5, 7) + "/" + date + ".md";
  const date = "2026-12-24";
  const files = {
    "Journal/config/goals.md": GOALS_TEMPLATE,
    "Journal/config/stats.md": STATS_TEMPLATE,
    [dayPath(date)]: "---\ndjp_version: 2\ndjp_goals: {}\n---\n\nhello",
  };

  it("publishes a saved close once, retains the highlight on reopen and never creates a missing date", async () => {
    const { store } = createHarness(files);
    await store.initialize();
    await store.selectDate(date);
    const initial = await store.statisticsDays();
    expect(initial.has("2026-12-23")).toBe(false);
    expect(initial.get(date)?.closedAt).toBeNull();
    await store.closeDay(date, { highlight: "Evening walk" });
    expect((await store.statisticsDays()).get(date)?.closedAt).toBeTruthy();
    expect(initial.get(date)?.closedAt).toBeNull();
    await store.reopenDay(date);
    expect((await store.statisticsDays()).get(date)).toMatchObject({
      closedAt: null, highlight: "Evening walk",
    });
    await store.closeDay(date);
    expect((await store.statisticsDays()).size).toBe(1);
    store.dispose();
  });

  it("does not publish a closed day if persisting the changes fails", async () => {
    const { store, vault } = createHarness(files);
    await store.initialize();
    await store.selectDate(date);
    await store.statisticsDays();
    vault.putFile(dayPath(date), "---\ndjp_goals: [unclosed\n---\n");
    await expect(store.closeDay(date)).rejects.toThrow();
    expect((await store.statisticsDays()).get(date)?.closedAt).toBeFalsy();
    store.dispose();
  });

  it("round-trips the order, visibility, color and comparison layers in stats.md", async () => {
    const { store } = createHarness(files);
    await store.initialize();
    const base = await store.createChart({goalId:"g1",title:"A",type:"line",period:"all",periodDays:30,aggregation:"avg",color:""});
    const copy: Chart = {...base, id:"copy", title:"B", size:"2x2", hidden:true, smooth:true,
      compare:[{goalId:"djp_mood",color:"#336699"}]};
    await store.saveChartBoard([copy, base]);
    await store.reloadStats({throwOnError:true});
    expect(store.getSnapshot().charts.map(c=>c.id)).toEqual(["copy",base.id]);
    expect(store.getSnapshot().charts[0]).toMatchObject({size:"2x2", hidden:true, smooth:true,compare:copy.compare});
    store.dispose();
  });
});

describe("statistics follow a value edit", () => {
  const dayPath = (date: string): string =>
    `Journal/${date.slice(0, 4)}/${date.slice(5, 7)}/${date}.md`;

  const historyChart = async (store: AppStore): Promise<Chart> =>
    store.createChart({
      goalId: "g1",
      title: "История",
      type: "line",
      period: "all",
      periodDays: 30,
      aggregation: "sum",
      color: "",
    });

  const minimalDay = (date: string): string =>
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: ${date}\ndjp_goals: {}\ndjp_meta:\n  createdAt: ${date}T00:00:00.000Z\n  updatedAt: ${date}T00:00:00.000Z\n---\n\nдень\n`;

  // Saves the listed paths slowly, so another day can be opened while the
  // first one is still being written.
  class SlowSaveVault extends FakeVault {
    slowPaths = new Set<string>();

    override async process(
      file: TFile,
      fn: (content: string) => string | Promise<string>,
    ): Promise<string> {
      if (this.slowPaths.has(file.path)) {
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      return super.process(file, fn);
    }
  }

  it("expires computed charts when a day value changes", async () => {
    const today = todayIso();
    // The note already exists, as it does for every edit after the first
    // one: the save is then a modify of the plugin's own file, which the
    // vault handlers ignore — nothing but the save itself can expire the
    // computed charts.
    const { store } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
      [dayPath(today)]: minimalDay(today),
    });
    await store.initialize();
    await settle();
    const chart = await historyChart(store);
    await store.selectDate(today);
    await settle();

    // Computed before the edit: this result is what a later visit would
    // otherwise be served from the chart cache.
    const before = await store.calculateChart(chart);
    const version = store.getSnapshot().statsVersion;

    await store.setGoalValue(today, "g1", 3);
    await settle();

    const after = await store.calculateChart(chart);
    expect(after?.summary.totalNumeric).toBe(
      (before?.summary.totalNumeric ?? 0) + 3,
    );
    expect(store.getSnapshot().statsVersion).toBe(version + 1);

    // A body-only save changes nothing the statistics read.
    const settledVersion = store.getSnapshot().statsVersion;
    await store.saveText("Текст дня");
    await settle();
    expect(store.getSnapshot().statsVersion).toBe(settledVersion);
    store.dispose();
  });

  it("gives the charts their previous values back after a failed mutation", async () => {
    const date = "2026-01-15";
    const { store, vault } = createHarness({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
      [dayPath(date)]: `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: ${date}\ndjp_goals:\n  g1: 1\n---\n\nдень\n`,
    });
    await store.initialize();
    await settle();
    const chart = await historyChart(store);
    await store.selectDate(date);
    await settle();

    const before = await store.calculateChart(chart);
    const version = store.getSnapshot().statsVersion;

    // Corrupt the note the way a mid-sync write would: the save fails and
    // the optimistic value is rolled back.
    vault.putFile(dayPath(date), "---\ndjp_goals: [unclosed\n---\nbroken\n");
    await expect(store.setGoalValue(date, "g1", 5)).rejects.toThrow();
    await settle();
    expect(store.getSnapshot().day?.data?.goals.g1).toBe(1);

    // A chart asked for during the failed save saw the optimistic value;
    // the rollback has to expire it again.
    const after = await store.calculateChart(chart);
    expect(after?.summary.totalNumeric).toBe(before?.summary.totalNumeric);
    expect(store.getSnapshot().statsVersion).toBe(version + 2);
    store.dispose();
  });

  it("keeps an unsaved value out of the statistics when another day was opened meanwhile", async () => {
    const date = "2026-01-15";
    const other = "2026-01-16";
    const vault = new SlowSaveVault({
      "Journal/config/goals.md": GOALS_TEMPLATE,
      "Journal/config/stats.md": STATS_TEMPLATE,
      [dayPath(date)]: `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: ${date}\ndjp_goals:\n  g1: 1\n---\n\nдень\n`,
      [dayPath(other)]: `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_date: ${other}\ndjp_goals: {}\n---\n\nдругой день\n`,
    });
    const { store } = createHarness({}, vault);
    await store.initialize();
    await settle();
    const chart = await historyChart(store);
    await store.selectDate(date);
    await settle();
    const before = await store.calculateChart(chart);

    vault.putFile(dayPath(date), "---\ndjp_goals: [unclosed\n---\nbroken\n");
    // The save is slow, so the other day really opens while it is pending.
    vault.slowPaths.add(dayPath(date));
    const pending = store.setGoalValue(date, "g1", 5);
    // The expectation is attached at once: a handler added later leaves the
    // rejection unhandled for a moment, and vitest fails the whole run for it.
    const failed = expect(pending).rejects.toThrow();
    await store.selectDate(other);
    await settle();
    await failed;
    await settle();

    // The other day inherits neither the failure…
    expect(store.getSnapshot().day?.date).toBe(other);
    expect(store.getSnapshot().day?.status).toBe("ready");

    // …and the statistics do not keep the value that was never saved.
    const after = await store.calculateChart(chart);
    expect(after?.summary.totalNumeric).toBe(before?.summary.totalNumeric);
    store.dispose();
  });
});
