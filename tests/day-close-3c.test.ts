import { describe, expect, it } from "vitest";
import { parseMarkdownDocument, serializeMarkdownDocument } from "../src/data/markdown";
import type { MarkdownDocument } from "../src/data/markdown";
import {
  HIGHLIGHT_MAX_LENGTH,
  applyDayToDocument,
  cloneDay,
  dayFromFrontmatter,
  emptyDay,
  normalizeHighlight,
} from "../src/data/day-schema";
import {
  CELEBRATE_AUTO_CLOSE_MS,
  ritualBusy,
  ritualInitial,
  ritualNext,
} from "../src/components/day/close-ritual";
import { flameParticleCount, flameTier } from "../src/components/day/flame";

describe("flameTier: уровни «Огня дня»", () => {
  it("нет целей — нейтральная искра", () => {
    expect(flameTier(0, 0)).toBe("spark");
    expect(flameTier(0, 1)).toBe("spark");
  });

  it("0 % при наличии целей — тёплый уголёк без ощущения провала", () => {
    expect(flameTier(4, 0)).toBe("ember");
  });

  it("пороги соответствуют уровням", () => {
    expect(flameTier(4, 0.1)).toBe("low");
    expect(flameTier(4, 0.39)).toBe("low");
    expect(flameTier(4, 0.4)).toBe("medium");
    expect(flameTier(4, 0.69)).toBe("medium");
    expect(flameTier(4, 0.7)).toBe("high");
    expect(flameTier(4, 0.89)).toBe("high");
    expect(flameTier(4, 0.9)).toBe("bright");
    expect(flameTier(4, 0.99)).toBe("bright");
    expect(flameTier(4, 1)).toBe("gold");
    expect(flameTier(4, 1.2)).toBe("gold"); // clamp
  });

  it("частицы только при 100 %, 6–12 штук", () => {
    expect(flameParticleCount(4, 0.99)).toBe(0);
    expect(flameParticleCount(4, 1)).toBe(10); // 6 + 4, в пределах 6–12
    expect(flameParticleCount(1, 1)).toBe(7);
    expect(flameParticleCount(40, 1)).toBe(12);
    expect(flameParticleCount(40, 0.5)).toBe(0);
  });
});

describe("close-ritual: конечный автомат", () => {
  it("confirm → saving → succeeded → celebrate", () => {
    let state = ritualInitial;
    state = ritualNext(state, { type: "confirm" });
    expect(state.phase).toBe("saving");
    state = ritualNext(state, { type: "succeeded" });
    expect(state.phase).toBe("celebrate");
    expect(state.error).toBeNull();
  });

  it("ошибка close не возвращает success-состояние", () => {
    let state = ritualInitial;
    state = ritualNext(state, { type: "confirm" });
    state = ritualNext(state, { type: "failed", message: "disk full" });

    expect(state.phase).toBe("form");
    expect(state.error).toBe("disk full");
    expect(ritualBusy(state)).toBe(false);

    // повторная попытка снова проходит полный путь
    state = ritualNext(state, { type: "confirm" });
    expect(state.phase).toBe("saving");
    expect(state.error).toBeNull();
    state = ritualNext(state, { type: "succeeded" });
    expect(state.phase).toBe("celebrate");
  });

  it("succeeded вне saving игнорируется, celebrate сбрасывается", () => {
    expect(
      ritualNext(ritualInitial, { type: "succeeded" }).phase,
    ).toBe("form");

    let state = ritualNext(ritualInitial, { type: "confirm" });
    state = ritualNext(state, { type: "succeeded" });
    state = ritualNext(state, { type: "dismissed" });
    expect(state).toEqual(ritualInitial);
  });

  it("сцена ждёт «Ок», автозакрытие — запасной механизм на 20 с", () => {
    // Фаза celebrate сама по себе не завершается: дисмисс инициируется
    // кнопкой «Ок» (dismissed) либо таймаутом 20 с в модалке.
    let state = ritualNext(ritualInitial, { type: "confirm" });
    state = ritualNext(state, { type: "succeeded" });
    expect(state.phase).toBe("celebrate");
    expect(ritualNext(state, { type: "confirm" }).phase).toBe("celebrate");

    state = ritualNext(state, { type: "dismissed" });
    expect(state).toEqual(ritualInitial);

    expect(CELEBRATE_AUTO_CLOSE_MS).toBe(20_000);
  });
});

describe("highlight: данные дня", () => {
  const baseDocument = (): MarkdownDocument => ({
    frontmatter: {},
    body: "Тело",
    rawFrontmatter: null,
    hasFrontmatter: true,
    parseError: null,
  });

  it("legacy: старая заметка без djp_meta.highlight читается с null", () => {
    const document = baseDocument();
    const day = dayFromFrontmatter("2026-11-24", document.frontmatter, document.body);
    expect(day.highlight).toBeNull();
  });

  it("trim и пустая строка → null", () => {
    expect(normalizeHighlight("   Пробежал 5 км  ")).toBe("Пробежал 5 км");
    expect(normalizeHighlight("   ")).toBeNull();
    expect(normalizeHighlight("")).toBeNull();
    expect(normalizeHighlight(42)).toBeNull();
    expect(normalizeHighlight("x".repeat(300))).toHaveLength(
      HIGHLIGHT_MAX_LENGTH,
    );
  });

  it("emptyDay и cloneDay", () => {
    const day = emptyDay("2026-11-24");
    expect(day.highlight).toBeNull();

    const cloned = cloneDay({ ...day, highlight: "Момент дня" });
    expect(cloned.highlight).toBe("Момент дня");

    // независимая копия
    const source = { ...emptyDay("2026-11-24"), highlight: "A" };
    const copy = cloneDay(source);
    source.highlight = "B";
    expect(copy.highlight).toBe("A");
  });

  it("round-trip: frontmatter → DayData → frontmatter сохраняет highlight", () => {
    const first = baseDocument();
    const day = dayFromFrontmatter("2026-11-24", first.frontmatter, first.body);
    day.highlight = "  Пробежал первые 5 км  ";

    const document = applyDayToDocument(first, "2026-11-24", day);
    const serialized = serializeMarkdownDocument(document);
    expect(serialized).toContain("highlight");

    const second = parseMarkdownDocument(serialized);
    expect(second.parseError).toBeNull();
    const reread = dayFromFrontmatter("2026-11-24", second.frontmatter, second.body);
    expect(reread.highlight).toBe("Пробежал первые 5 км");

    // очистка удаляет ключ из frontmatter
    reread.highlight = "   ";
    const cleaned = applyDayToDocument(second, "2026-11-24", reread);
    expect(JSON.stringify(cleaned.frontmatter.djp_meta)).not.toContain(
      "highlight",
    );
  });

  it("сериализация не добавляет highlight в старые заметки", () => {
    const first = baseDocument();
    const day = dayFromFrontmatter("2026-11-24", first.frontmatter, first.body);
    expect(day.highlight).toBeNull();

    const document = applyDayToDocument(first, "2026-11-24", day);
    expect(JSON.stringify(document.frontmatter.djp_meta)).not.toContain(
      "highlight",
    );
  });
});
