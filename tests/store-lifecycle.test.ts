// Store lifecycle on an in-memory fake vault: the persistence, race and
// error-path behaviors the pure-logic suite cannot cover.
import { beforeEach, describe, expect, it } from "vitest";
import { AppStore } from "../src/data/store";
import { SCHEMA_VERSION } from "../src/constants";
import { todayIso } from "../src/utils/date";
import type { GoalDraft } from "../src/goals/normalize";
import { createTestApp, FakeVault, notices, TFile } from "./mocks/obsidian";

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
): StoreHarness {
  const vault = existing ?? new FakeVault(initialFiles);
  const app = createTestApp(vault);
  let persisted: unknown = null;
  const store = new AppStore({
    app,
    rawSettings: {},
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
    expect(notices.some((n) => n.includes("другом устройстве"))).toBe(true);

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
