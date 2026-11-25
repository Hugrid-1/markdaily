import { describe, expect, it } from "vitest";
import {
  applyDayToDocument,
  cloneDay,
  dayFromFrontmatter,
  emptyDay,
  normalizeSkips,
} from "../src/data/day-schema";
import { serializeMarkdownDocument } from "../src/data/markdown";

const DATE = "2026-06-10";

describe("djp_meta.skips («Не сегодня»)", () => {
  it("normalizeSkips чистит мусор и дубликаты", () => {
    expect(
      normalizeSkips([" run ", "run", "", 42, "bad id!", "good_id"]),
    ).toEqual(["run", "good_id"]);
    expect(normalizeSkips(undefined)).toEqual([]);
    expect(normalizeSkips("nope")).toEqual([]);
  });

  it("старые заметки читаются с пустым списком", () => {
    const day = dayFromFrontmatter(DATE, {}, "текст");
    expect(day.skips).toEqual([]);
  });

  it("round-trip: непустой список сохраняется и читается", () => {
    const day = { ...emptyDay(DATE), skips: ["run", "water"] };
    const document = applyDayToDocument(
      { frontmatter: {}, body: "", rawFrontmatter: null, hasFrontmatter: false, parseError: null },
      DATE,
      day,
    );
    const serialized = serializeMarkdownDocument(document);
    expect(serialized).toContain('"skips"');
    const parsed = dayFromFrontmatter(
      DATE,
      document.frontmatter,
      document.body,
    );
    expect(parsed.skips).toEqual(["run", "water"]);
  });

  it("пустой список не пишется — старые заметки байт-совместимы", () => {
    const day = { ...emptyDay(DATE), skips: [] };
    const document = applyDayToDocument(
      { frontmatter: {}, body: "", rawFrontmatter: null, hasFrontmatter: false, parseError: null },
      DATE,
      day,
    );
    expect(document.frontmatter.djp_meta).not.toHaveProperty("skips");
  });

  it("cloneDay копирует список по значению", () => {
    const day = { ...emptyDay(DATE), skips: ["run"] };
    const clone = cloneDay(day);
    clone.skips.push("water");
    expect(day.skips).toEqual(["run"]);
  });
});
