// Settings tab debounce queue (queueSave/flushSave) on fake timers: the
// catalog rewrite must keep the debounced folder-change behavior intact.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Plugin } from "obsidian";
import { JournalSettingTab } from "../src/settings/setting-tab";
import { AppStore } from "../src/data/store";
import { createTestApp, FakeVault, notices } from "./mocks/obsidian";

interface TabInternals {
  queueSave: (key: string, run: () => Promise<void>) => void;
  flushSave: (key: string) => void;
}

function makeTab(vault?: FakeVault): TabInternals {
  const app = createTestApp(vault ?? new FakeVault());
  const store = new AppStore({
    app,
    rawSettings: {},
    persistSettings: async () => {},
    registerEvent: () => {},
  });
  const tab = new JournalSettingTab(app, {} as Plugin, store);
  // The debounce queue is internal; the tests exercise it directly the
  // same way the catalog rows call it.
  return tab as unknown as TabInternals;
}

beforeEach(() => {
  notices.length = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("settings tab debounce (iteration-6)", () => {
  it("runs a queued save after the debounce window", async () => {
    const tab = makeTab();
    const run = vi.fn(async () => {});

    tab.queueSave("journalFolder", run);
    expect(run).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(600);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("re-queueing the same key replaces the pending run", async () => {
    const tab = makeTab();
    const first = vi.fn(async () => {});
    const second = vi.fn(async () => {});

    tab.queueSave("journalFolder", first);
    tab.queueSave("journalFolder", second);

    await vi.advanceTimersByTimeAsync(600);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("different keys debounce independently", async () => {
    const tab = makeTab();
    const folder = vi.fn(async () => {});
    const template = vi.fn(async () => {});

    tab.queueSave("journalFolder", folder);
    tab.queueSave("dayTemplate", template);

    await vi.advanceTimersByTimeAsync(600);
    expect(folder).toHaveBeenCalledTimes(1);
    expect(template).toHaveBeenCalledTimes(1);
  });

  it("flushSave runs the pending save immediately", async () => {
    const tab = makeTab();
    const run = vi.fn(async () => {});

    tab.queueSave("journalFolder", run);
    tab.flushSave("journalFolder");

    expect(run).toHaveBeenCalledTimes(1);
    // The pending entry is gone: advancing the timer must not re-run it.
    await vi.advanceTimersByTimeAsync(600);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("a failing run surfaces a Notice", async () => {
    const tab = makeTab();
    tab.queueSave("journalFolder", async () => {
      throw new Error("disk unavailable");
    });

    await vi.advanceTimersByTimeAsync(600);
    expect(
      notices.some((message) => message.includes("disk unavailable")),
    ).toBe(true);
  });
});
