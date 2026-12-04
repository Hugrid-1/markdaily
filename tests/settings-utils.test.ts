import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../src/constants";
import { cloneSettings, validateSettings } from "../src/settings/settings-utils";

describe("settings: time format", () => {
  it("defaults to 24-hour on a fresh install", () => {
    expect(validateSettings({}).timeFormat).toBe("24h");
    expect(validateSettings(null).timeFormat).toBe("24h");
    expect(DEFAULT_SETTINGS.timeFormat).toBe("24h");
  });

  it("keeps an explicitly chosen AM/PM format", () => {
    expect(validateSettings({ timeFormat: "12h" }).timeFormat).toBe("12h");
    expect(cloneSettings(validateSettings({ timeFormat: "12h" })).timeFormat).toBe("12h");
  });

  it("falls back to 24-hour on a corrupted value", () => {
    expect(validateSettings({ timeFormat: "bananas" }).timeFormat).toBe("24h");
    expect(validateSettings({ timeFormat: null }).timeFormat).toBe("24h");
    expect(validateSettings({ timeFormat: 12 }).timeFormat).toBe("24h");
    expect(validateSettings({ timeFormat: "12H" }).timeFormat).toBe("24h");
  });
});
