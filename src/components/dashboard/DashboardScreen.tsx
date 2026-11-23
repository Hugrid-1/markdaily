import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { Button, Chip, IconButton, Skeleton, StatusPill } from "../ui/Primitives";
import { formatDateHeading, isValidIsoDate } from "../../utils/date";
import { cn } from "../../utils/classnames";

interface DashboardScreenProps {
  onOpenDay: (date: string) => void;
  onOpenGallery: () => void;
  onOpenStats: () => void;
  onOpenGoals: () => void;
}

export function DashboardScreen({
  onOpenDay,
  onOpenGallery,
  onOpenStats,
  onOpenGoals,
}: DashboardScreenProps): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const dashboard = snapshot.dashboard;
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [searchValue, setSearchValue] = useState(dashboard.query);
  const [fromValue, setFromValue] = useState(dashboard.fromDate ?? "");
  const [toValue, setToValue] = useState(dashboard.toDate ?? "");
  const debouncedSearch = useDebouncedValue(searchValue, 260);

  const fromDate = isValidIsoDate(fromValue) ? fromValue : null;
  const toDate = isValidIsoDate(toValue) ? toValue : null;

  useEffect(() => {
    void store.refreshDashboard();
  }, [store]);

  useEffect(() => {
    setSearchValue(dashboard.query);
    setFromValue(dashboard.fromDate ?? "");
    setToValue(dashboard.toDate ?? "");
  }, [dashboard.fromDate, dashboard.query, dashboard.toDate]);

  useEffect(() => {
    const normalizedFrom = isValidIsoDate(fromValue) ? fromValue : null;
    const normalizedTo = isValidIsoDate(toValue) ? toValue : null;

    if (
      debouncedSearch === dashboard.query &&
      normalizedFrom === dashboard.fromDate &&
      normalizedTo === dashboard.toDate
    ) {
      return;
    }

    store.setDashboardFilters(debouncedSearch, normalizedFrom, normalizedTo);
  }, [
    dashboard.fromDate,
    dashboard.query,
    dashboard.toDate,
    debouncedSearch,
    fromValue,
    store,
    toValue,
  ]);

  useEffect(() => {
    const element = sentinelRef.current;
    if (!element) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void store.loadDashboardPage();
        }
      },
      { rootMargin: "420px 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [dashboard.results.length, dashboard.loadedCount, store]);

  const total = useMemo(
    () => dashboard.totalDates.length,
    [dashboard.totalDates],
  );

  const clearFilters = (): void => {
    setSearchValue("");
    setFromValue("");
    setToValue("");
    store.setDashboardFilters("", null, null);
  };

  return (
    <div className="djp-dashboard-home">
      <header className="djp-dashboard-heading">
        <div className="djp-screen-title">Daily Journal Pro</div>
        <div className="djp-screen-subtitle">
          {dashboard.scanning
            ? "Идёт поиск по дневниковым записям…"
            : `Всего записей: ${total}`}
        </div>
      </header>

      <section className="djp-hero-grid" aria-label="Быстрый доступ">
        <button
          type="button"
          className="djp-hero-primary"
          style={
            {
              backgroundColor: "#35c885",
              color: "#07281a",
            } as CSSProperties
          }
          onClick={() => onOpenDay(snapshot.today)}
        >
          <span className="djp-hero-primary__icon" aria-hidden="true">
            ✎
          </span>
          <span>Сегодняшняя заметка</span>
        </button>

        <div className="djp-hero-secondary">
          <Button tone="soft" size="large" onClick={onOpenStats}>
            📈 Статистика
          </Button>
          <Button tone="soft" size="large" onClick={onOpenGoals}>
            ★ Цели
          </Button>
          <Button tone="soft" size="large" onClick={onOpenGallery}>
            🖼 Галерея
          </Button>
        </div>
      </section>

      <section className="djp-dashboard-filters" aria-label="Фильтры записей">
        <label className="djp-dashboard-search">
          <span aria-hidden="true">🔍</span>
          <input
            value={searchValue}
            placeholder="Поиск по заметкам"
            aria-label="Поиск по заметкам"
            onChange={(event) => setSearchValue(event.currentTarget.value)}
          />
          {searchValue ? (
            <IconButton
              label="Очистить поиск"
              onClick={() => setSearchValue("")}
            >
              ✕
            </IconButton>
          ) : null}
        </label>

        <div className="djp-date-range">
          <label>
            <span>От</span>
            <input
              type="date"
              value={fromValue}
              max={toDate ?? undefined}
              aria-label="Дата начала периода"
              onChange={(event) => setFromValue(event.currentTarget.value)}
            />
          </label>
          <label>
            <span>До</span>
            <input
              type="date"
              value={toValue}
              min={fromDate ?? undefined}
              aria-label="Дата окончания периода"
              onChange={(event) => setToValue(event.currentTarget.value)}
            />
          </label>
          <Chip onClick={clearFilters}>Сбросить</Chip>
        </div>
      </section>

      {dashboard.error ? (
        <StatusPill tone="danger">{dashboard.error}</StatusPill>
      ) : null}

      <section className="djp-notes-home" aria-label="Ежедневные заметки">
        {dashboard.results.length === 0 && !dashboard.loading && !dashboard.scanning ? (
          <div className="djp-home-empty">
            {dashboard.query || dashboard.fromDate || dashboard.toDate
              ? "Для выбранных условий заметок не найдено."
              : "Здесь появятся заметки за разные даты."}
          </div>
        ) : null}

        {dashboard.results.map((card, index) => {
          const heading = formatDateHeading(card.date);

          return (
            <button
              type="button"
              key={card.date}
              className={cn(
                "djp-note-home-card",
                `djp-note-home-card--${index % 6}`,
              )}
              style={
                {
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 5,
                  width: "100%",
                  minWidth: 0,
                  padding: "16px 17px",
                  overflow: "hidden",
                  background: "var(--djp-surface)",
                  color: "var(--text-normal)",
                  textAlign: "left",
                } as CSSProperties
              }
              onClick={() => onOpenDay(card.date)}
            >
              <div
                className="djp-note-home-card__date"
                style={
                  {
                    display: "block",
                    width: "100%",
                    fontSize: 18,
                    fontWeight: 800,
                    lineHeight: 1.25,
                    overflowWrap: "anywhere",
                  } as CSSProperties
                }
              >
                {heading.date}
              </div>

              <div
                className="djp-note-home-card__weekday"
                style={
                  {
                    display: "block",
                    width: "100%",
                    fontSize: 14,
                    fontWeight: 700,
                    fontStyle: "italic",
                    color: "var(--text-muted)",
                    lineHeight: 1.2,
                  } as CSSProperties
                }
              >
                {heading.weekday}
              </div>

              <div
                className="djp-note-home-card__preview"
                style={
                  {
                    display: "block",
                    width: "100%",
                    marginTop: 8,
                    minHeight: 0,
                    maxHeight: "5.2em",
                    fontSize: 12,
                    fontWeight: 400,
                    lineHeight: 1.45,
                    color: "var(--text-faint)",
                    whiteSpace: "normal",
                    overflow: "hidden",
                    overflowWrap: "anywhere",
                    wordBreak: "break-word",
                    textAlign: "left",
                  } as CSSProperties
                }
              >
                {card.preview || "Пустая заметка…"}
              </div>
            </button>
          );
        })}

        {dashboard.loading || dashboard.scanning ? (
          <>
            <Skeleton className="djp-home-skeleton" lines={3} />
            <Skeleton className="djp-home-skeleton" lines={3} />
            <Skeleton className="djp-home-skeleton" lines={3} />
          </>
        ) : null}
      </section>

      <div ref={sentinelRef} className="djp-home-sentinel" />
    </div>
  );
}
