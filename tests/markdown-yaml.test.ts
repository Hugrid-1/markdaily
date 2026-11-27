import { describe, expect, it } from "vitest";
import {
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "../src/data/markdown";
import {
  applyDayToDocument,
  dayFromFrontmatter,
  emptyDay,
} from "../src/data/day-schema";

/**
 * These tests run against the real `yaml` package through the Obsidian mock,
 * mirroring the app: yaml v2 with the core schema, where bare dates stay
 * strings and foreign keys survive round-trips untouched.
 */
describe("markdown frontmatter: real YAML behaviour", () => {
  const DATE = "2026-06-10";

  it("broken YAML yields a parseError and the note is passed through untouched", () => {
    const broken = "---\ngoals: [unclosed\n---\nтело заметки\n";
    const parsed = parseMarkdownDocument(broken);

    expect(parsed.parseError).not.toBeNull();
    // Serializing an unparseable document preserves the raw frontmatter.
    expect(serializeMarkdownDocument(parsed)).toBe(broken);
  });

  it("bare dates stay strings through parse and serialize", () => {
    const content = [
      "---",
      "djp_date: 2026-06-10",
      "djp_meta:",
      "  createdAt: 2026-06-10T08:00:00.000Z",
      "---",
      "",
    ].join("\n");
    const parsed = parseMarkdownDocument(content);

    expect(parsed.parseError).toBeNull();
    expect(parsed.frontmatter.djp_date).toBe("2026-06-10");
    expect(typeof parsed.frontmatter.djp_date).toBe("string");

    const serialized = serializeMarkdownDocument(parsed);
    const reparsed = parseMarkdownDocument(serialized);
    expect(reparsed.frontmatter.djp_date).toBe("2026-06-10");
  });

  it("foreign frontmatter keys survive a day round-trip byte-wise", () => {
    const content = [
      "---",
      "djp_version: 2",
      "djp_date: 2026-06-10",
      "djp_goals:",
      "  run: 3",
      "tags:",
      "  - 早起",
      "custom_field: not-the-plugins",
      "---",
      "",
      "Тело.",
    ].join("\n");
    const parsed = parseMarkdownDocument(content);
    expect(parsed.parseError).toBeNull();

    const day = dayFromFrontmatter(DATE, parsed.frontmatter, parsed.body);
    day.body = "Изменённое тело.";
    const next = applyDayToDocument(parsed, DATE, day);
    const serialized = serializeMarkdownDocument(next);
    const reparsed = parseMarkdownDocument(serialized);

    expect(reparsed.parseError).toBeNull();
    expect(reparsed.frontmatter.tags).toEqual(["早起"]);
    expect(reparsed.frontmatter.custom_field).toBe("not-the-plugins");
    expect(reparsed.frontmatter.djp_goals).toEqual({ run: 3 });
    // serializeMarkdownDocument strips the leading body newline.
    expect(reparsed.body).toBe("Изменённое тело.");
  });

  it("goal values keep their types through a round-trip", () => {
    const day = {
      ...emptyDay(DATE),
      goals: { toggle: true, count: 3, time: "07:30", note: "двенадцать" },
    };
    const document = applyDayToDocument(
      {
        frontmatter: {},
        body: "",
        rawFrontmatter: null,
        hasFrontmatter: false,
        parseError: null,
      },
      DATE,
      day,
    );
    const serialized = serializeMarkdownDocument(document);
    const reparsed = parseMarkdownDocument(serialized);
    const restored = dayFromFrontmatter(DATE, reparsed.frontmatter, "");

    expect(restored.goals.toggle).toBe(true);
    expect(restored.goals.count).toBe(3);
    expect(restored.goals.time).toBe("07:30");
    expect(restored.goals.note).toBe("двенадцать");
  });

  it("time strings like 07:30 are not coerced into YAML sexagesimal numbers", () => {
    // The yaml package's core schema (what Obsidian uses) has no YAML 1.1
    // sexagesimal ints, so a quoted or plain "07:30" stays a string.
    const parsed = parseMarkdownDocument("---\nwakeup: \"07:30\"\n---\n");
    expect(parsed.parseError).toBeNull();
    expect(parsed.frontmatter.wakeup).toBe("07:30");
    expect(typeof parsed.frontmatter.wakeup).toBe("string");
  });
});
