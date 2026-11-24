import { describe, expect, it } from "vitest";
import {
  AUDIO_TAGS_LIMIT,
  normalizeAudioTag,
  normalizeAudioTags,
  normalizeAudioTitle,
} from "../src/data/audio-meta";
import {
  applyDayToDocument,
  cloneDay,
  dayFromFrontmatter,
  normalizeAudioEntries,
} from "../src/data/day-schema";
import type { MarkdownDocument } from "../src/data/markdown";
import type { DayData } from "../src/types";

describe("normalizeAudioTitle", () => {
  it("обрезает пробелы и ограничивает длину 80 символами", () => {
    expect(normalizeAudioTitle("  Мысли о деле  ")).toBe("Мысли о деле");
    const long = normalizeAudioTitle("а".repeat(120));
    expect(long?.length).toBe(80);
  });

  it("пустое и нестроковое значение превращает в null", () => {
    expect(normalizeAudioTitle("   ")).toBeNull();
    expect(normalizeAudioTitle("")).toBeNull();
    expect(normalizeAudioTitle(42)).toBeNull();
    expect(normalizeAudioTitle(null)).toBeNull();
    expect(normalizeAudioTitle(undefined)).toBeNull();
  });
});

describe("normalizeAudioTags", () => {
  it("снимает ведущие # и заменяет пробелы на дефис", () => {
    expect(normalizeAudioTags(["#День", "#  прогулка по парку"])).toEqual([
      "День",
      "прогулка-по-парку",
    ]);
  });

  it("отбрасывает пустые и нестроковые значения", () => {
    expect(normalizeAudioTags(["", "   ", "##", 5, null])).toEqual([]);
  });

  it("удаляет дубликаты без учёта регистра", () => {
    expect(normalizeAudioTags(["Работа", "работа", "РАБОТА", "дом"])).toEqual([
      "Работа",
      "дом",
    ]);
  });

  it("ограничивает длину тега и количество тегов", () => {
    expect(normalizeAudioTag("а".repeat(50))?.length).toBe(32);
    const many = Array.from({ length: 20 }, (_, i) => `тег${i}`);
    const normalized = normalizeAudioTags(many);
    expect(normalized.length).toBe(AUDIO_TAGS_LIMIT);
    expect(normalized.length).toBe(12);
  });
});

describe("normalizeAudioEntries — обратная совместимость", () => {
  it("строку превращает в запись без названия и тегов", () => {
    expect(normalizeAudioEntries(["![[rec-1.ogg]]"])).toEqual([
      {
        link: "![[rec-1.ogg]]",
        duration: null,
        createdAt: "",
        title: null,
        tags: [],
      },
    ]);
  });

  it("старый объект без title/tags получает пустые значения и сохраняет поля", () => {
    expect(
      normalizeAudioEntries([
        { link: "![[rec-2.ogg]]", duration: 42, createdAt: "2026-01-02T10:00:00.000Z" },
      ]),
    ).toEqual([
      {
        link: "![[rec-2.ogg]]",
        duration: 42,
        createdAt: "2026-01-02T10:00:00.000Z",
        title: null,
        tags: [],
      },
    ]);
  });

  it("сохраняет существующие title и tags с нормализацией", () => {
    expect(
      normalizeAudioEntries([
        {
          link: "![[rec-3.ogg]]",
          duration: 10,
          createdAt: "c",
          title: "  Интервью  ",
          tags: ["#Работа", "работа", "поход"],
        },
      ]),
    ).toEqual([
      {
        link: "![[rec-3.ogg]]",
        duration: 10,
        createdAt: "c",
        title: "Интервью",
        tags: ["Работа", "поход"],
      },
    ]);
  });

  it("проходит по смешанному списку, отбрасывая мусор", () => {
    const result = normalizeAudioEntries([
      "not-a-link",
      "![[a.ogg]]",
      null,
      { duration: 5 },
    ]);
    // Строки normalizeWikiLink оборачивает в ссылку; мусор без link отбрасывается.
    expect(result.map((entry) => entry.link)).toEqual([
      "![[not-a-link]]",
      "![[a.ogg]]",
    ]);
    expect(result[0]).toMatchObject({ title: null, tags: [] });
  });
});

describe("round-trip dayFromFrontmatter → applyDayToDocument", () => {
  const document: MarkdownDocument = {
    frontmatter: {},
    body: "",
    rawFrontmatter: null,
    hasFrontmatter: true,
    parseError: null,
  };

  it("сохраняет title и tags и опускает пустые значения", () => {
    const frontmatter = {
      djp_media: {
        photos: [],
        audio: [
          {
            link: "![[rec.ogg]]",
            duration: 30,
            createdAt: "2026-05-01T08:00:00.000Z",
            title: "Заметка",
            tags: ["день", "поход"],
          },
          { link: "![[old.ogg]]", duration: null, createdAt: "" },
        ],
      },
    };

    const day = dayFromFrontmatter("2026-05-01", frontmatter, "");
    const next = applyDayToDocument(document, "2026-05-01", day);
    const media = next.frontmatter.djp_media as {
      audio: Array<Record<string, unknown>>;
    };
    const audio = media.audio;

    expect(audio[0]).toEqual({
      link: "![[rec.ogg]]",
      duration: 30,
      createdAt: "2026-05-01T08:00:00.000Z",
      title: "Заметка",
      tags: ["день", "поход"],
    });
    // Пустые метаданные не записываются — старые файлы остаются совместимы.
    expect(audio[1]).toEqual({
      link: "![[old.ogg]]",
      duration: null,
      createdAt: "",
    });
  });
});

describe("клонирование аудио", () => {
  it("cloneDay копирует tags новым массивом", () => {
    const day: DayData = dayFromFrontmatter(
      "2026-05-01",
      {
        djp_media: {
          photos: [],
          audio: [
            {
              link: "![[rec.ogg]]",
              duration: 1,
              createdAt: "",
              title: "T",
              tags: ["a", "b"],
            },
          ],
        },
      },
      "",
    );

    const clone = cloneDay(day);
    clone.audio[0]!.tags.push("c");
    clone.audio[0]!.title = "Другое";

    expect(day.audio[0]!.tags).toEqual(["a", "b"]);
    expect(day.audio[0]!.title).toBe("T");
    expect(clone.audio[0]!.tags).toEqual(["a", "b", "c"]);
  });
});
