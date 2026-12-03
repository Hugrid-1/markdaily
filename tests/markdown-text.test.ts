import { describe, expect, it } from "vitest";
import {
  containsSearch,
  firstWords,
  stripMarkdown,
} from "../src/utils/markdown-text";

describe("gallery text extraction", () => {
  it("strips Markdown structure and keeps readable preview text", () => {
    const excerpt = stripMarkdown(
      "## Запись\n\n- **главное** ![photo](a.png)\n\n```js\nignored\n```",
    );

    expect(excerpt).toContain("Запись");
    expect(excerpt).toContain("главное");
  });

  it("searches full normalized text", () => {
    expect(
      containsSearch("Сегодня **хорошая** прогулка", "ПРОГУЛКА"),
    ).toBe(true);
    expect(containsSearch("code `hidden`", "hidden")).toBe(true);
  });

  it("returns first ten words and ellipsis", () => {
    expect(
      firstWords("one two three four five six seven eight nine ten eleven"),
    ).toBe("one two three four five six seven eight nine ten…");
    expect(firstWords("   ")).toBe("");
  });
});
