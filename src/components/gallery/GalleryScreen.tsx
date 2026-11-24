import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useAppSnapshot, useDjpContext, useNav } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { Button, Chip, IconButton, Skeleton, StatusPill } from "../ui/Primitives";
import { DayCard } from "./DayCard";
import { PhotoTile } from "./PhotoTile";
import { YearMosaic } from "./YearMosaic";
import {
  buildPhotoFeed,
  photoFeedNeedsMore,
} from "./photo-feed";
import { openLightbox } from "./Lightbox";
import type { GalleryTab } from "../../navigation/navigation";
import { RU_LONG_MONTHS } from "../../constants";
import { todayIso, yearOf } from "../../utils/date";

const TABS: Array<{ value: GalleryTab; label: string }> = [
  { value: "days", label: "Дни" },
  { value: "photos", label: "Фото" },
  { value: "year", label: "Год" },
];

interface GalleryScreenProps {
  onOpenDay: (date: string) => void;
}

export function GalleryScreen({ onOpenDay }: GalleryScreenProps): ReactNode {
  const { store } = useDjpContext();
  const nav = useNav();
  const snapshot = useAppSnapshot();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const entry = nav.currentEntry();

  // Mode restored from the navigation history entry (Back returns to the
  // same tab); switching tabs patches the entry instead of pushing history.
  const [tab, setTab] = useState<GalleryTab>(entry.galleryTab ?? "days");
  const [yearTabYear, setYearTabYear] = useState<number | null>(
    entry.galleryYear ?? null,
  );
  const [searchValue, setSearchValue] = useState(
    entry.galleryQuery ?? snapshot.gallery.query,
  );
  const debouncedSearch = useDebouncedValue(searchValue, 280);
  const [photosOnly, setPhotosOnly] = useState(
    entry.galleryPhotosOnly ?? false,
  );

  // Ephemeral context lives in the current history entry only.
  useEffect(() => {
    nav.patchCurrentSilently({
      screen: "gallery",
      galleryTab: tab,
      galleryYear: yearTabYear,
      galleryQuery: debouncedSearch,
      galleryPhotosOnly: photosOnly,
    });
  }, [nav, tab, yearTabYear, debouncedSearch, photosOnly]);

  useEffect(() => {
    if (debouncedSearch !== snapshot.gallery.query) {
      store.setGalleryQuery(debouncedSearch);
    }
  }, [debouncedSearch, snapshot.gallery.query, store]);

  useEffect(() => {
    const element = sentinelRef.current;
    if (!element || tab === "year") {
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
    tab,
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

  // ── «Фото»: masonry feed derived from loaded pages ────────────────────
  const feed = useMemo(() => buildPhotoFeed(gallery.results), [gallery.results]);

  const feedLoading =
    tab === "photos" && (gallery.loading || gallery.scanning);

  // Continue pagination while the feed is nearly empty: pages full of
  // days without photos must not blind the photo tab.
  useEffect(() => {
    if (tab !== "photos") {
      return;
    }

    if (
      photoFeedNeedsMore({
        visiblePhotos: feed.flat.length,
        loadedCount: gallery.loadedCount,
        totalDates: visibleDates.length,
        query: gallery.query,
      })
    ) {
      void store.loadGalleryPage();
    }
  }, [
    tab,
    feed.flat.length,
    gallery.loadedCount,
    gallery.query,
    store,
    visibleDates.length,
  ]);

  const openPhotoLightbox = useCallback(
    (photoIndex: number, opener: HTMLElement | null): void => {
      openLightbox({
        store,
        photos: feed.flat.map((photo) => ({
          link: photo.link,
          date: photo.date,
        })),
        startIndex: photoIndex,
        onOpenDay: (date) => onOpenDay(date),
        opener,
      });
    },
    [feed.flat, onOpenDay, store],
  );

  const showSearch = tab === "days" || tab === "photos";
  const yearForYearTab = yearTabYear ?? yearOf(todayIso());

  return (
    <div className="djp-gallery-screen">
      <ScreenHeader title="Галерея" />

      <header className="djp-gallery-header">
        <div>
          <div className="djp-screen-title">Галерея</div>
          <div className="djp-screen-subtitle">
            {tab === "photos"
              ? `${feed.flat.length} фото`
              : gallery.query.trim()
                ? `${gallery.results.length} совпадений`
                : `${visibleDates.length} записей`}
          </div>
        </div>

        {showSearch ? (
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
        ) : null}
      </header>

      <div
        className="djp-gallery-tabs"
        role="tablist"
        aria-label="Режим галереи"
      >
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            className={`djp-gallery-tab${tab === item.value ? " is-active" : ""}`}
            onClick={() => setTab(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "days" ? (
        <>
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
        </>
      ) : null}

      {tab === "photos" ? (
        <>
          {gallery.error ? (
            <StatusPill tone="danger">{gallery.error}</StatusPill>
          ) : null}

          {feed.groups.length === 0 && !feedLoading ? (
            <div className="djp-gallery-empty">
              {gallery.query.trim()
                ? "Среди найденных записей фотографий нет."
                : "В загруженных записях пока нет фотографий — добавьте их на экране дня."}
            </div>
          ) : null}

          {feed.groups.map((group) => (
            <section
              key={group.date}
              className="djp-photo-feed-group"
              aria-label={`Фотографии за ${group.date}`}
            >
              <h3 className="djp-photo-feed-date">
                <span>
                  {group.date.slice(8, 10)}{" "}
                  {RU_LONG_MONTHS[Number(group.date.slice(5, 7)) - 1]}
                  {Number(group.date.slice(0, 4)) !== yearOf(todayIso()) ? (
                    <span> {group.date.slice(0, 4)}</span>
                  ) : null}
                </span>
                <span className="djp-photo-feed-count">
                  {group.photos.length} фото
                </span>
              </h3>

              <div className="djp-photo-feed">
                {group.photos.map((photo) => {
                  const flatIndex = feed.flat.findIndex(
                    (item) =>
                      item.link === photo.link && item.date === photo.date,
                  );

                  return (
                    <div key={`${photo.date}|${photo.link}`} className="djp-photo-feed-cell">
                      <PhotoTile
                        link={photo.link}
                        caption={group.date}
                        onOpen={(opener) =>
                          openPhotoLightbox(flatIndex >= 0 ? flatIndex : 0, opener)
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {feedLoading ? (
            <div className="djp-photo-feed">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="djp-gallery-skeleton">
                  <Skeleton lines={4} />
                </div>
              ))}
            </div>
          ) : null}

          <div ref={sentinelRef} className="djp-gallery-sentinel" />
        </>
      ) : null}

      {tab === "year" ? (
        <YearMosaic
          initialYear={yearForYearTab}
          onYearChange={(next) => setYearTabYear(next)}
        />
      ) : null}
    </div>
  );
}
