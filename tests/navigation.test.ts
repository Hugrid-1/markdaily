import { describe, expect, it, vi } from "vitest";
import { NavigationController } from "../src/navigation/navigation";
import type { ScreenEntry } from "../src/navigation/navigation";

describe("NavigationController: push/back/home", () => {
  it("складывает цепочку переходов и возвращает назад по записям", () => {
    const nav = new NavigationController();
    expect(nav.navigate({ screen: "gallery" })).toBe("forward");
    expect(nav.navigate({ screen: "day", selectedDate: "2026-11-24" })).toBe(
      "forward",
    );
    expect(nav.navigate({ screen: "stats" })).toBe("forward");

    const back1 = nav.back();
    expect(back1).toMatchObject({ screen: "day", selectedDate: "2026-11-24" });
    expect(nav.current().screen).toBe("day");

    const back2 = nav.back();
    expect(back2).toMatchObject({ screen: "gallery" });

    const back3 = nav.back();
    expect(back3).toMatchObject({ screen: "dashboard" });
    expect(nav.back()).toBeNull();
    expect(nav.canBack()).toBe(false);
  });

  it("home возвращает на дашборд и очищает историю", () => {
    const nav = new NavigationController();
    nav.navigate({ screen: "day", selectedDate: "2026-11-24" });
    nav.navigate({ screen: "stats" });
    nav.navigate({ screen: "gallery" });

    const entry = nav.home();
    expect(entry.screen).toBe("dashboard");
    expect(nav.getSnapshot().entries).toHaveLength(1);
    expect(nav.canBack()).toBe(false);
  });

  it("направление анимации: вперёд при push, назад при back", () => {
    const nav = new NavigationController();
    expect(nav.navigate({ screen: "gallery" })).toBe("forward");
    expect(nav.navigate({ screen: "stats" })).toBe("forward");

    const snapshotBefore = nav.getSnapshot().transactionId;
    nav.back();
    expect(nav.getSnapshot().transactionId).toBeGreaterThan(snapshotBefore);
  });
});

describe("NavigationController: дедупликация и контекст", () => {
  it("повторный переход на тот же экран не дублирует запись", () => {
    const nav = new NavigationController();
    nav.navigate({ screen: "gallery" });
    const before = nav.getSnapshot().entries.length;

    // та же галерея — дубликата нет и анимации нет
    expect(nav.navigate({ screen: "gallery" })).toBeNull();
    expect(nav.getSnapshot().entries).toHaveLength(before);

    // другой день — запись добавляется
    expect(
      nav.navigate({ screen: "day", selectedDate: "2026-11-24" }),
    ).toBe("forward");
    // тот же день — дубликата нет
    expect(
      nav.navigate({ screen: "day", selectedDate: "2026-11-24" }),
    ).toBeNull();
    expect(nav.getSnapshot().entries).toHaveLength(before + 1);
  });

  it("смена режима галереи заменяет контекст, а не засоряет Back", () => {
    const nav = new NavigationController();
    nav.navigate({ screen: "gallery", galleryTab: "days" });
    const depth = nav.getSnapshot().entries.length;

    nav.replaceCurrent({ galleryTab: "photos" });
    nav.replaceCurrent({ galleryTab: "year", galleryYear: 2025 });

    expect(nav.getSnapshot().entries).toHaveLength(depth);
    expect(nav.current()).toMatchObject({
      screen: "gallery",
      galleryTab: "year",
      galleryYear: 2025,
    });

    nav.navigate({ screen: "day", selectedDate: "2026-11-01" });
    const backEntry = nav.back();
    expect(backEntry).toMatchObject({ screen: "gallery", galleryTab: "year" });
  });

  it("replaceCurrentSilently обновляет запись без уведомлений", () => {
    const nav = new NavigationController();
    nav.navigate({ screen: "day", selectedDate: "2026-11-24" });
    const listener = vi.fn();
    nav.subscribe(listener);

    nav.replaceCurrentSilently({ scrollTop: 320, selectedDate: "2026-11-25" });

    expect(listener).not.toHaveBeenCalled();
    expect(nav.current()).toMatchObject({ scrollTop: 320, selectedDate: "2026-11-25" });
  });
});

describe("NavigationController: overlay (lightbox)", () => {
  it("back при открытом overlay закрывает его, а не уходит с экрана", () => {
    const nav = new NavigationController();
    nav.navigate({ screen: "gallery", galleryTab: "photos" });
    nav.navigate({ screen: "day", selectedDate: "2026-11-24" });

    const closeOverlay = vi.fn();
    nav.setOverlay(closeOverlay);
    expect(nav.canBack()).toBe(true);

    const entry = nav.back();
    expect(entry).toBeNull();
    expect(closeOverlay).toHaveBeenCalledTimes(1);
    // экран не изменился
    expect(nav.current()).toMatchObject({ screen: "day" });

    // overlay закрыт — обычный back
    expect(nav.back()).toMatchObject({ screen: "gallery" });
  });

  it("повторная регистрация overlay заменяет предыдущий, unregister снимает только свой", () => {
    const nav = new NavigationController();
    const first = vi.fn();
    const second = vi.fn();

    const unregisterFirst = nav.setOverlay(first);
    nav.setOverlay(second);

    unregisterFirst();
    expect(nav.canBack()).toBe(true);

    nav.back();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe("NavigationController: подписка", () => {
  it("уведомляет подписчиков об изменениях истории", () => {
    const nav = new NavigationController();
    const listener = vi.fn();
    const unsubscribe = nav.subscribe(listener);

    nav.navigate({ screen: "stats" } satisfies ScreenEntry);
    expect(listener).toHaveBeenCalled();

    unsubscribe();
    listener.mockClear();
    nav.navigate({ screen: "goals" } satisfies ScreenEntry);
    expect(listener).not.toHaveBeenCalled();
  });

  it("getSnapshot возвращает стабильную ссылку между изменениями (React #185)", () => {
    const nav = new NavigationController();
    const first = nav.getSnapshot();
    // повторные вызовы без изменений — тот же объект, иначе
    // useSyncExternalStore уходит в бесконечный ре-рендер
    expect(nav.getSnapshot()).toBe(first);
    expect(nav.getSnapshot()).toBe(first);

    nav.navigate({ screen: "gallery", galleryTab: "days" });
    const second = nav.getSnapshot();
    expect(second).not.toBe(first);
    expect(second.canBack).toBe(true);

    // тихий патч не меняет кэш (уведомлений нет)
    nav.replaceCurrentSilently({ scrollTop: 100 });
    expect(nav.getSnapshot()).toBe(second);
    expect(nav.current().scrollTop).toBe(100);
  });

  it("goal-detail: разные цели — разные записи, та же цель дедуплицируется", () => {
    const nav = new NavigationController();
    nav.navigate({ screen: "goal-detail", goalId: "pages" });
    expect(nav.current().goalId).toBe("pages");

    // Та же цель повторно — дедупликация, запись одна сверх dashboard.
    const dir = nav.navigate({ screen: "goal-detail", goalId: "pages" });
    expect(dir).toBeNull();
    expect(nav.getSnapshot().entries).toHaveLength(2);

    // Другая цель — новая запись.
    const dir2 = nav.navigate({ screen: "goal-detail", goalId: "water" });
    expect(dir2).toBe("forward");
    expect(nav.getSnapshot().entries).toHaveLength(3);
    expect(nav.current().goalId).toBe("water");
  });
});
