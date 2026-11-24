import { describe, expect, it } from "vitest";
import {
  nextSectionOverride,
  resolveSectionCollapsed,
} from "../src/components/day/section-state";
import type { DaySectionsPreference } from "../src/types";

const preferences: DaySectionsPreference = {
  media: false,
  goals: true,
  wellbeing: false,
};

describe("resolveSectionCollapsed", () => {
  it("в редактируемом дне следует предпочтению", () => {
    expect(resolveSectionCollapsed("media", false, preferences, {})).toBe(
      false,
    );
    expect(resolveSectionCollapsed("goals", false, preferences, {})).toBe(true);
  });

  it("в закрытом дне по умолчанию сворачивает секции", () => {
    expect(resolveSectionCollapsed("media", true, preferences, {})).toBe(true);
    expect(resolveSectionCollapsed("goals", true, preferences, {})).toBe(true);
  });

  it("ручное раскрытие в закрытом дне перекрывает автосворачивание", () => {
    expect(
      resolveSectionCollapsed("media", true, preferences, { media: false }),
    ).toBe(false);
    expect(
      resolveSectionCollapsed("wellbeing", true, preferences, {
        wellbeing: false,
      }),
    ).toBe(false);
  });
});

describe("nextSectionOverride", () => {
  it("в закрытом дне переключает локальный override и не трогает предпочтения", () => {
    const first = nextSectionOverride("media", true, preferences, {});
    expect(first.preferenceValue).toBe(false);

    const second = nextSectionOverride("media", true, preferences, {
      media: first.preferenceValue,
    });
    expect(second.preferenceValue).toBe(true);
    // Предпочтение обычного режима осталось без изменений.
    expect(resolveSectionCollapsed("media", false, preferences, {})).toBe(
      false,
    );
  });

  it("в редактируемом дне возвращает значение для сохранения в предпочтения", () => {
    const result = nextSectionOverride("wellbeing", false, preferences, {});
    expect(result.preferenceValue).toBe(true);
    expect(
      resolveSectionCollapsed("wellbeing", false, preferences, {}),
    ).toBe(false);
  });
});
