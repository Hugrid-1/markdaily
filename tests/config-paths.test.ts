import { describe, expect, it } from "vitest";
import {
  goalsConfigPath,
  legacyGoalsConfigPath,
} from "../src/utils/paths";
import { validateSettings } from "../src/settings/settings-utils";

const settings = validateSettings({ journalFolder: "Journal" });

describe("config file paths", () => {
  it("stores the config in a syncable folder (no underscore prefix)", () => {
    expect(goalsConfigPath(settings, "goals.md")).toBe("Journal/config/goals.md");
    expect(goalsConfigPath(settings, "stats.md")).toBe("Journal/config/stats.md");
  });

  it("keeps the 1.0.5 location readable through the legacy helper", () => {
    expect(legacyGoalsConfigPath(settings, "goals.md")).toBe(
      "Journal/_config/goals.md",
    );
  });

  it("follows a custom journal folder", () => {
    const custom = validateSettings({ journalFolder: " Дневник " });
    expect(goalsConfigPath(custom, "goals.md")).toBe("Дневник/config/goals.md");
    expect(legacyGoalsConfigPath(custom, "goals.md")).toBe(
      "Дневник/_config/goals.md",
    );
  });
});
