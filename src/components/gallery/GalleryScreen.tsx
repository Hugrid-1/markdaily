import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { Button, Chip, IconButton, Skeleton, StatusPill } from "../ui/Primitives";
import { DayCard } from "./DayCard";
import { RU_LONG_MONTHS } from "../../constants";

interface GalleryScreenProps {
  onOpenDay: (date: string) => void;
}

export function GalleryScreen({ onOpenDay }: GalleryScreenProps): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [searchValue, setSearchValue] = useState(snapshot.gallery.query);
  const debouncedSearch = useDebouncedValue(searchValue, 280);

  useEffect(() => {
    if (debouncedSearch !== snapshot.gallery.query) {
      store.setGalleryQuery(debouncedSearch);
    }
  }, [debouncedSearch, snapshot.gallery.query, store]);

  useEffect(() => {
    const element = sentinelRef.current;
    if (!element) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void store.loadGalleryPage();
        }
      },
      { rootMargin: "360px 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [
    store,
    snapshot.gallery.results.length,
    snapshot.gallery.loadedCount,
  ]);

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const date of snapshot.gallery.totalDates) {
      set.add(Number(date.slice(0, 4)));
    }

    return Array.from(set).sort((left, right) => right - left);
  }, [snapshot.gallery.totalDates]);

  const months = useMemo(() => {
    if (snapshot.gallery.year === null) {
      return [];
    }

    const set = new Set<number>();
    for (const date of snapshot.gallery.totalDates) {
      if (Number(date.slice(0, 4)) === snapshot.gallery.year) {
        set.add(Number(date.slice(5, 7)));
      }
    }

    return Array.from(set).sort((left, right) => right - left);
  }, [snapshot.gallery.totalDates, snapshot.gallery.year]);

  const visibleDates = useMemo(() => {
    const { year, month } = snapshot.gallery;
    return snapshot.gallery.totalDates.filter(
      (date) =>
        (year === null || Number(date.slice(0, 4)) === year) &&
        (month === null || Number(date.slice(5, 7)) === month),
    );
  }, [
    snapshot.gallery.month,
    snapshot.gallery.totalDates,
    snapshot.gallery.year,
  ]);

  const gallery = snapshot.gallery;

  const [photosOnly, setPhotosOnly] = useState(false);

  const visibleCards = useMemo(
    () =>
      gallery.results.filter(
        (card) =>
          // skip days that have neither photos nor text — pure clutter
          (card.photos.length > 0 || card.excerpt.trim().length > 0) &&
          (!photosOnly || card.photos.length > 0),
      ),
    [gallery.results, photosOnly],
  );

  return (
    <div className="djp-gallery-screen">
      <ScreenHeader title="Галерея" />

      <header className="djp-gallery-header">
        <div>
          <div className="djp-screen-title">Галерея</div>
          <div className="djp-screen-subtitle">
            {gallery.query.trim()
              ? `${gallery.results.length} совпадений`
              : `${visibleDates.length} записей`}
          </div>
        </div>

        <div className="djp-gallery-actions">
          <label className="djp-gallery-search">
            <span aria-hidden="true">🔍</span>
            <input
              value={searchValue}
              placeholder="Поиск по тексту"
              aria-label="Поиск по тексту дневника"
              onChange={(event) => setSearchValue(event.currentTarget.value)}
            />
            {searchValue ? (
              <IconButton
                label="Очистить поиск"
                onClick={() => {
                  setSearchValue("");
                  store.setGalleryQuery("");
                }}
              >
                ✕
              </IconButton>
            ) : null}
          </label>
        </div>
      </header>

      <section className="djp-gallery-filters" aria-label="Фильтры">
        <Chip
          active={gallery.year === null && gallery.month === null}
          onClick={() => store.setGalleryFilter(null, null)}
        >
          Все дни
        </Chip>

        {years.slice(0, 6).map((year) => (
          <Chip
            key={year}
            active={gallery.year === year && gallery.month === null}
            onClick={() => store.setGalleryFilter(year, null)}
          >
            {year}
          </Chip>
        ))}

        {months.map((month) => (
          <Chip
            key={month}
            active={gallery.month === month}
            onClick={() =>
              store.setGalleryFilter(gallery.year, month)
            }
          >
            {RU_LONG_MONTHS[month - 1]?.slice(0, 1).toLocaleUpperCase()}
            {RU_LONG_MONTHS[month - 1]?.slice(1)}
          </Chip>
        ))}

        <Chip active={photosOnly} onClick={() => setPhotosOnly((value) => !value)}>
          📷 Только с фото
        </Chip>
      </section>

      {gallery.error ? (
        <StatusPill tone="danger">{gallery.error}</StatusPill>
      ) : null}

      {visibleDates.length === 0 && !gallery.scanning ? (
        <div className="djp-gallery-empty">
          {gallery.query.trim()
            ? "Ничего не найдено. Попробуйте другой текст или период."
            : "Для выбранного периода пока нет заметок."}
        </div>
      ) : null}

      <div className="djp-gallery-grid">
        {visibleCards.map((card, index) => (
          <DayCard
            key={card.date}
            card={card}
            goals={snapshot.goals}
            animationIndex={index}
            onOpen={onOpenDay}
          />
        ))}
      </div>

      {visibleCards.length === 0 &&
      gallery.results.length > 0 &&
      !gallery.loading &&
      !gallery.scanning ? (
        <div className="djp-gallery-empty">
          {photosOnly
            ? "В выбранном периоде пока нет дней с фотографиями."
            : "Показывать нечего — записи без фото и текста скрыты."}
        </div>
      ) : null}

      {gallery.loading || gallery.scanning ? (
        <div className="djp-gallery-grid">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="djp-gallery-skeleton">
              <Skeleton lines={4} />
            </div>
          ))}
        </div>
      ) : null}

      <div ref={sentinelRef} className="djp-gallery-sentinel" />

      {!gallery.query.trim() &&
      gallery.loadedCount < visibleDates.length &&
      !gallery.loading ? (
        <Button
          size="large"
          onClick={() => void store.loadGalleryPage()}
        >
          Загрузить ещё
        </Button>
      ) : null}
    </div>
  );
}
