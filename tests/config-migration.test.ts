// Config-file creation and the _config → config migration, on a fresh
// module registry per scenario (the migration single-flight promise is
// module state, so each case must import a clean copy).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateSettings } from "../src/settings/settings-utils";
import type { JournalSettings } from "../src/types";
import { createTestApp, FakeVault, notices } from "./mocks/obsidian";

const LEGACY_GOALS = `---
djp_version: 2
djp_goals:
  - id: legacy1
    name: Старая цель
    type: counter
    target: 5
    step: 1
    unit: раз
    icon: ★
    status: active
    schedule:
      kind: daily
    order: 0
    createdAt: 2025-01-01T00:00:00.000Z
    updatedAt: 2025-01-01T00:00:00.000Z
---

# Цели (старый путь)
`;

const TEMPLATE = (header: string): string =>
  `---\ndjp_version: 2\ndjp_template: true\ndjp_goals: []\n---\n${header}`;

function settings(): JournalSettings {
  return validateSettings({ journalFolder: "Journal" });
}

async function freshModule() {
  vi.resetModules();
  const configFiles = await import("../src/data/config-files");
  const { setLocale } = await import("../src/i18n");
  return {
    ensureConfigFiles: configFiles.ensureConfigFiles,
    goalsConfigBody: configFiles.goalsConfigBody,
    setLocale,
  };
}

beforeEach(() => {
  notices.length = 0;
});

describe("config migration (iteration-6)", () => {
  it("migrates legacy _config data to config/ via the vault rename", async () => {
    const vault = new FakeVault({
      "Journal/_config/goals.md": LEGACY_GOALS,
    });
    const { ensureConfigFiles } = await freshModule();

    await ensureConfigFiles(createTestApp(vault), settings);

    expect(vault.getFileContent("Journal/config/goals.md")).toContain(
      "legacy1",
    );
    expect(vault.getFileContent("Journal/_config/goals.md")).toBeUndefined();
    expect(notices).toEqual([]);
  });

  it("a plugin-created empty template is replaced by real legacy data", async () => {
    const vault = new FakeVault({
      "Journal/_config/goals.md": LEGACY_GOALS,
      "Journal/config/goals.md": TEMPLATE("# Цели и трекеры\n\nПлейсхолдер.\n"),
    });
    const { ensureConfigFiles } = await freshModule();

    await ensureConfigFiles(createTestApp(vault), settings);

    expect(vault.getFileContent("Journal/config/goals.md")).toContain(
      "legacy1",
    );
  });

  it("an intentionally emptied config is never resurrected from legacy", async () => {
    // The marker is removed by the first real repository save; a config
    // the user emptied through the plugin carries no marker.
    const emptiedByUser = `---\ndjp_version: 2\ndjp_goals: []\n---\n# Мои цели (свой текст)\n`;
    const vault = new FakeVault({
      "Journal/_config/goals.md": LEGACY_GOALS,
      "Journal/config/goals.md": emptiedByUser,
    });
    const { ensureConfigFiles } = await freshModule();

    await ensureConfigFiles(createTestApp(vault), settings);

    expect(vault.getFileContent("Journal/config/goals.md")).toContain(
      "Мои цели (свой текст)",
    );
    expect(
      vault.getFileContent("Journal/config/goals.md"),
    ).not.toContain("legacy1");
  });

  it("real data at the new path wins over the legacy copy", async () => {
    const realData = `---\ndjp_version: 2\ndjp_goals:\n  - id: new1\n    name: Новая\n    type: binary\n    status: active\n    schedule:\n      kind: daily\n---\n`;
    const vault = new FakeVault({
      "Journal/_config/goals.md": LEGACY_GOALS,
      "Journal/config/goals.md": realData,
    });
    const { ensureConfigFiles } = await freshModule();

    await ensureConfigFiles(createTestApp(vault), settings);

    expect(vault.getFileContent("Journal/config/goals.md")).toContain("new1");
    expect(vault.getFileContent("Journal/config/goals.md")).not.toContain(
      "legacy1",
    );
  });

  it("created config files follow the live interface language", async () => {
    const vault = new FakeVault();
    const { ensureConfigFiles, setLocale } = await freshModule();

    setLocale("en");
    await ensureConfigFiles(createTestApp(vault), settings);

    expect(vault.getFileContent("Journal/config/goals.md") ?? "").toContain(
      "# Goals and trackers",
    );
    expect(vault.getFileContent("Journal/config/stats.md") ?? "").toContain(
      "# Markdaily statistics",
    );

    setLocale("ru");
    const secondVault = new FakeVault();
    await ensureConfigFiles(createTestApp(secondVault), settings);
    expect(
      secondVault.getFileContent("Journal/config/goals.md") ?? "",
    ).toContain("# Цели и трекеры");
  });

  it("pre-marker empty templates still self-heal from legacy data", async () => {
    // 1.0.6–1.0.7 wrote no marker; the damaged state from the 1.0.6
    // incident (empty file at the new path, real data at the legacy
    // path) must keep healing — the pristine file is byte-equal to the
    // generated template of its release.
    const vault = new FakeVault({
      "Journal/_config/goals.md": LEGACY_GOALS,
      "Journal/config/goals.md": `---\ndjp_version: 2\ndjp_goals: []\n---\n${
        (await freshModule()).goalsConfigBody()
      }`,
    });
    const { ensureConfigFiles } = await freshModule();

    await ensureConfigFiles(createTestApp(vault), settings);

    expect(vault.getFileContent("Journal/config/goals.md")).toContain(
      "legacy1",
    );
  });
});
