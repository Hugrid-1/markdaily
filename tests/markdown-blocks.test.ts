import { describe, expect, it } from "vitest";
import {
  joinMarkdownBlocks,
  splitMarkdownBlocks,
} from "../src/utils/markdown-blocks";

describe("splitMarkdownBlocks / joinMarkdownBlocks", () => {
  it("round-trip сохраняет исходный текст байт-в-байт", () => {
    const sources = [
      "",
      "Простой текст",
      "Абзац один\n\nАбзац два",
      "Абзац с тремя переводами\n\n\n\nЕщё текст",
      "# Заголовок\nТекст сразу после заголовка",
      "Текст\n## Заголовок в конце",
      "Список\n- один\n- два\n\nНовый абзац",
      "1. первый\n2. второй",
      "```\nкод с\n\nпустой строкой внутри\n```",
      "```js\nconst a = 1;\n```\nПосле кода",
      "~~~\nтильда-фенс\n~~~\nПосле",
      "```ts\nне закрывать ``` внутри строки\nещё код\n```",
      "\n\nВедущие пустые строки",
      "Текст с завершающими пустыми\n\n",
      "> цитата\n\n> вторая цитата",
    ];

    for (const source of sources) {
      expect(joinMarkdownBlocks(splitMarkdownBlocks(source))).toBe(source);
    }
  });

  it("пустая строка разбивает блоки", () => {
    const blocks = splitMarkdownBlocks("Первый\n\nВторой");
    expect(blocks).toEqual(["Первый\n", "Второй"]);
  });

  it("заголовок начинает новый блок без пустой строки", () => {
    const blocks = splitMarkdownBlocks("Текст\n## Заголовок\nПродолжение");
    expect(blocks).toEqual(["Текст", "## Заголовок\nПродолжение"]);
  });

  it("пустые строки внутри кодофенсов не разбивают блок", () => {
    const blocks = splitMarkdownBlocks("```\nпервая\n\nвторая\n```");
    expect(blocks).toEqual(["```\nпервая\n\nвторая\n```"]);
  });

  it("редактируемый блок можно пересобрать и текст не меняется", () => {
    const source = "Вступление\n\n- дело раз\n- дело два\n\n# Итоги\nХорошо";
    const blocks = splitMarkdownBlocks(source);
    expect(blocks).toEqual([
      "Вступление\n",
      "- дело раз\n- дело два\n",
      "# Итоги\nХорошо",
    ]);
    const edited = [...blocks];
    edited[1] = "- дело раз\n- дело два сделано\n";
    expect(joinMarkdownBlocks(edited)).toBe(
      "Вступление\n\n- дело раз\n- дело два сделано\n\n# Итоги\nХорошо",
    );
  });

  it("пустой текст даёт один пустой блок", () => {
    expect(splitMarkdownBlocks("")).toEqual([""]);
    expect(splitMarkdownBlocks("").length).toBe(1);
  });
});
