import { describe, expect, it } from "vitest";
import { mosaicLayout } from "../src/components/gallery/mosaic";
import {
  buildPhotoFeed,
  photoFeedNeedsMore,
  PHOTO_FEED_MIN_PHOTOS,
} from "../src/components/gallery/photo-feed";
import {
  moodCellColor,
  yearCellLabel,
  yearCellState,
} from "../src/components/gallery/year-cells";
import type { DayCardData, YearDaySummary } from "../src/types";

const RESOLVE_OK = (link: string) => `app://${link}`;
const RESOLVE_FAIL = () => null;

function cardWithPhotos(photos: string[], date = "2026-11-20"): DayCardData {
  return {
    date,
    path: `Journal/2026/11/${date}.md`,
    values: {},
    photos,
    excerpt: "",
    preview: "",
    updatedAt: "",
    closed: false,
  };
}

function summary(partial: Partial<YearDaySummary>): YearDaySummary {
  return {
    date: "2026-11-20",
    photoCount: 0,
    firstPhoto: null,
    mood: null,
    energy: null,
    closed: false,
    highlight: null,
    goalsCompleted: 0,
    goalsTotal: 0,
    ...partial,
  };
}

describe("mosaicLayout: hero-мозаика карточки дня", () => {
  it("0 фото — пустой режим", () => {
    const layout = mosaicLayout([], RESOLVE_OK);
    expect(layout).toEqual({ mode: "empty", hero: null, tiles: [], extra: 0 });
  });

  it("1 фото — простое представление", () => {
    const layout = mosaicLayout(["a.jpg"], RESOLVE_OK);
    expect(layout).toEqual({ mode: "single", hero: "a.jpg", tiles: [], extra: 0 });
  });

  it("2 фото — hero на ⅔ + одна плитка справа", () => {
    const layout = mosaicLayout(["a.jpg", "b.jpg"], RESOLVE_OK);
    expect(layout.mode).toBe("duo");
    expect(layout.hero).toBe("a.jpg");
    expect(layout.tiles).toEqual(["b.jpg"]);
    expect(layout.extra).toBe(0);
  });

  it("3 фото — hero + колонка из двух плиток", () => {
    const layout = mosaicLayout(["a", "b", "c"], RESOLVE_OK);
    expect(layout.mode).toBe("trio");
    expect(layout.tiles).toEqual(["b", "c"]);
  });

  it("4 фото — hero + три плитки без «+K»", () => {
    const layout = mosaicLayout(["a", "b", "c", "d"], RESOLVE_OK);
    expect(layout.mode).toBe("quad");
    expect(layout.tiles).toEqual(["b", "c", "d"]);
    expect(layout.extra).toBe(0);
  });

  it("5 фото — максимум четыре фото, «+1» на четвёртой плитке", () => {
    const layout = mosaicLayout(["a", "b", "c", "d", "e"], RESOLVE_OK);
    expect(layout.mode).toBe("quad");
    expect(layout.tiles).toEqual(["b", "c", "d"]);
    expect(layout.extra).toBe(1);
  });

  it("неразрешённая ссылка пропускается, раскладка перестраивается", () => {
    // второй битый из трёх → остаётся пара: hero + одна плитка
    const layout = mosaicLayout(["a", "broken", "c"], (link) =>
      link === "broken" ? null : RESOLVE_OK(link),
    );
    expect(layout.mode).toBe("duo");
    expect(layout.hero).toBe("a");
    expect(layout.tiles).toEqual(["c"]);
  });

  it("после фильтрации осталось одно фото — простой вариант", () => {
    const layout = mosaicLayout(["a", "b", "c"], (link) =>
      link === "a" ? RESOLVE_OK(link) : null,
    );
    expect(layout.mode).toBe("single");
    expect(layout.hero).toBe("a");
    expect(layout.tiles).toEqual([]);
  });

  it("после фильтрации не осталось фото — пустой вариант", () => {
    const layout = mosaicLayout(["a", "b"], RESOLVE_FAIL);
    expect(layout.mode).toBe("empty");
    expect(layout.hero).toBeNull();
  });
});

describe("buildPhotoFeed: masonry-лента", () => {
  it("группирует по датам без перемешивания и строит плоский список", () => {
    const feed = buildPhotoFeed([
      cardWithPhotos(["p1", "p2"], "2026-11-24"),
      cardWithPhotos([], "2026-11-23"), // день без фото не попадает в ленту
      cardWithPhotos(["p3"], "2026-11-22"),
    ]);

    expect(feed.groups.map((group) => group.date)).toEqual([
      "2026-11-24",
      "2026-11-22",
    ]);
    expect(feed.groups[0]?.photos.map((photo) => photo.link)).toEqual([
      "p1",
      "p2",
    ]);
    expect(feed.flat.map((photo) => photo.link)).toEqual(["p1", "p2", "p3"]);
    expect(feed.flat[2]?.date).toBe("2026-11-22");
    expect(feed.flat[2]?.indexInDay).toBe(0);
  });
});

describe("photoFeedNeedsMore: пагинация не застревает на днях без фото", () => {
  it("продолжает, пока фото мало и есть дни", () => {
    expect(
      photoFeedNeedsMore({
        visiblePhotos: 0,
        loadedCount: 48,
        totalDates: 200,
        query: "",
      }),
    ).toBe(true);
  });

  it("останавливается по минимуму фото", () => {
    expect(
      photoFeedNeedsMore({
        visiblePhotos: PHOTO_FEED_MIN_PHOTOS,
        loadedCount: 48,
        totalDates: 200,
        query: "",
      }),
    ).toBe(false);
  });

  it("останавливается в конце списка", () => {
    expect(
      photoFeedNeedsMore({
        visiblePhotos: 1,
        loadedCount: 200,
        totalDates: 200,
        query: "",
      }),
    ).toBe(false);
  });

  it("не расширяет результаты поиска", () => {
    expect(
      photoFeedNeedsMore({
        visiblePhotos: 0,
        loadedCount: 10,
        totalDates: 200,
        query: "поездка",
      }),
    ).toBe(false);
  });
});

describe("yearCellState: четыре состояния клеток года", () => {
  it("день с фото — миниатюра", () => {
    expect(
      yearCellState(summary({ photoCount: 2, firstPhoto: "p.jpg" })),
    ).toBe("photo");
  });

  it("настроение без фото — цвет настроения", () => {
    expect(yearCellState(summary({ mood: 4 }))).toBe("mood");
    expect(moodCellColor(4)).toBe("var(--color-green)");
    expect(moodCellColor(1)).toBe("var(--color-red)");
    expect(moodCellColor(null)).toBeNull();
  });

  it("день без медиа и настроения — акцент «есть запись»", () => {
    expect(yearCellState(summary({}))).toBe("entry");
  });

  it("нет дня — пустая клетка", () => {
    expect(yearCellState(undefined)).toBe("empty");
  });
});

describe("yearCellLabel: сведения о дне", () => {
  it("включает дату, настроение, фото, цели и highlight", () => {
    const label = yearCellLabel(
      summary({
        date: "2026-05-14",
        mood: 5,
        photoCount: 3,
        goalsCompleted: 2,
        goalsTotal: 4,
        highlight: "Пробежал первые 5 км",
      }),
    );

    expect(label).toContain("2026-05-14");
    expect(label).toContain("настроение 5");
    expect(label).toContain("фото: 3");
    expect(label).toContain("цели: 2 из 4");
    expect(label).toContain("момент: Пробежал первые 5 км");
  });

  it("пустая клетка помечается как отсутствие записи", () => {
    expect(yearCellLabel(undefined)).toBe("Нет записи");
  });
});
