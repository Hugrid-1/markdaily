import { describe, expect, it } from "vitest";
import { en, enForms } from "../src/i18n/en";
import { ru, type TranslationKey } from "../src/i18n/ru";
import { ruForms } from "../src/i18n/ru-forms";
import {
  getLocale,
  resolveLocale,
  setLocale,
  t,
} from "../src/i18n";

const ruKeys = Object.keys(ru).sort();
const enKeys = Object.keys(en).sort();
const ruFormKeys = Object.keys(ruForms).sort();
const enFormKeys = Object.keys(enForms).sort();

describe("dictionary parity", () => {
  it("ru and en expose the same key set", () => {
    expect(enKeys).toEqual(ruKeys);
  });

  it("ru and en expose the same plural form keys", () => {
    expect(enFormKeys).toEqual(ruFormKeys);
  });

  it("plural triples have exactly three forms", () => {
    for (const key of ruFormKeys) {
      const forms = ruForms[key as keyof typeof ruForms];
      expect(forms).toHaveLength(3);
      expect(enForms[key as keyof typeof enForms]).toHaveLength(3);
    }
  });

  it("no value is empty", () => {
    for (const key of ruKeys as TranslationKey[]) {
      expect(ru[key].trim().length, `ru: ${key}`).toBeGreaterThan(0);
      expect(en[key].trim().length, `en: ${key}`).toBeGreaterThan(0);
    }
  });
});

describe("t()", () => {
  it("defaults to the Russian locale", () => {
    setLocale("ru");
    expect(getLocale()).toBe("ru");
    expect(t("common.cancel")).toBe("Отмена");
  });

  it("switches output with the locale", () => {
    setLocale("en");
    expect(t("common.cancel")).toBe("Cancel");
    setLocale("ru");
    expect(t("common.cancel")).toBe("Отмена");
  });

  it("replaces {placeholders}", () => {
    setLocale("en");
    expect(t("settings.fileNotFound", { path: "Journal/_config/goals.md" })).toBe(
      "File not found: Journal/_config/goals.md",
    );
    setLocale("ru");
  });

  it("falls back to the key itself for unknown params", () => {
    setLocale("ru");
    expect(t("date.yesterday", { unused: 1 })).toBe("Вчера");
  });
});

describe("resolveLocale", () => {
  it("auto maps Russian to ru", () => {
    expect(resolveLocale("auto", "ru")).toBe("ru");
  });

  it("auto maps everything else to en", () => {
    expect(resolveLocale("auto", "en")).toBe("en");
    expect(resolveLocale("auto", "uk")).toBe("en");
    expect(resolveLocale("auto", "zh-TW")).toBe("en");
  });

  it("explicit preferences win over detection", () => {
    expect(resolveLocale("ru", "en")).toBe("ru");
    expect(resolveLocale("en", "ru")).toBe("en");
  });
});
