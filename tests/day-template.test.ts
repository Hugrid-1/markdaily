import { describe, expect, it } from "vitest";
import {
  renderDayTemplate,
  type DayTemplateContext,
} from "../src/data/day-template";
import { validateSettings } from "../src/settings/settings-utils";
import { initialDayMarkdown } from "../src/data/day-schema";

function context(overrides: Partial<DayTemplateContext> = {}): DayTemplateContext {
  return {
    date: "2026-11-29",
    title: "2026-11-29",
    weekday: "Sunday",
    month: "November",
    year: "2026",
    time: "09:41",
    formatDate: () => "formatted",
    ...overrides,
  };
}

describe("renderDayTemplate", () => {
  it("replaces the core placeholders", () => {
    const out = renderDayTemplate(
      "# {{weekday}}, {{date}}\nMonth: {{month}}, year {{year}}, at {{time}}",
      context(),
    );
    expect(out).toBe("# Sunday, 2026-11-29\nMonth: November, year 2026, at 09:41");
  });

  it("replaces {{title}}", () => {
    expect(renderDayTemplate("Entry: {{title}}", context())).toBe(
      "Entry: 2026-11-29",
    );
  });

  it("supports {{date:FORMAT}} through the formatter callback", () => {
    const out = renderDayTemplate("Due: {{date:YYYY-MM-DD}}, id {{date}}", context());
    expect(out).toBe("Due: formatted, id 2026-11-29");
  });

  it("leaves bodies without placeholders untouched", () => {
    const body = "Plain text with {{unknown}} and braces {{";
    expect(renderDayTemplate(body, context())).toBe(body);
  });
});

describe("validateSettings", () => {
  it("preserves unknown top-level fields", () => {
    const validated = validateSettings({
      journalFolder: "Journal",
      someFutureSetting: { nested: true },
    });
    expect(
      (validated as unknown as Record<string, unknown>).someFutureSetting,
    ).toEqual({ nested: true });
  });

  it("still normalizes known fields", () => {
    const validated = validateSettings({
      language: "en",
      editorSize: "bogus",
    });
    expect(validated.language).toBe("en");
    expect(validated.editorSize).toBe("normal");
  });

  it("accepts the day template path", () => {
    const validated = validateSettings({ dayTemplate: "  Templates/Day.md  " });
    expect(validated.dayTemplate).toBe("Templates/Day.md");
  });
});


describe("initialDayMarkdown", () => {
  it("embeds the template body and keeps the frontmatter intact", () => {
    const markdown = initialDayMarkdown("2027-03-18", "Day: 2027-03-18 (Thursday)");
    expect(markdown.startsWith("---")).toBe(true);
    expect(markdown).toContain("djp_version: 2");
    expect(markdown).toContain("Day: 2027-03-18 (Thursday)");
  });

  it("keeps an empty body when no template is given", () => {
    const markdown = initialDayMarkdown("2027-03-18");
    expect(markdown).not.toContain("Day: 2027-03-18 (Thursday)");
  });

  it("marks readable bodies only when asked", () => {
    expect(initialDayMarkdown("2027-03-18", "Body")).not.toContain(
      "markdaily:readable",
    );
    const readable = initialDayMarkdown("2027-03-18", "Body", true);
    expect(readable.trimEnd().endsWith("<!-- markdaily:readable -->")).toBe(true);
    expect(readable).toContain("Body");
  });
});
