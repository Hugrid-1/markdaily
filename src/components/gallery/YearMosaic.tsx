import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject, ReactNode } from "react";
import { Platform } from "obsidian";
import type { YearDaySummary } from "../../types";
import { useAppSnapshot, useDjpContext, useNav } from "../ui/DjpProvider";
import { vaultResourceUrl } from "../../data/resource";
import {
  RU_LONG_MONTHS,
  RU_WEEKDAYS,
} from "../../constants";
import {
  formatShortDate,
  monthCalendarMatrix,
  todayIso,
  yearOf,
} from "../../utils/date";
import { IconButton } from "../ui/Primitives";
import {
  moodCellColor,
  yearCellLabel,
  yearCellState,
} from "./year-cells";

import { t } from "../../i18n";
interface YearMosaicProps {
  initialYear: number | null;
  /** Patch the gallery history entry when the year changes. */
  onYearChange: (year: number) => void;
}

function useInView<T extends HTMLElement>(): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, inView];
}

function MonthSection({
  year,
  month,
  summaries,
  onSelect,
  today,
}: {
  year: number;
  month: number;
  summaries: Map<string, YearDaySummary>;
  onSelect: (date: string, cell: HTMLElement) => void;
  today: string;
}): ReactNode {
  const { app } = useDjpContext();
  const [containerRef, inView] = useInView<HTMLElement>();
  const cells = useMemo(() => monthCalendarMatrix(year, month), [year, month]);

  return (
    <section
      ref={containerRef}
      className="djp-year-month"
      aria-label={`${RU_LONG_MONTHS[month - 1]} ${year}`}
    >
      <h3 className="djp-year-month__title">
        {RU_LONG_MONTHS[month - 1]}
        <span> {year}</span>
      </h3>

      <div className="djp-year-month__weekdays" aria-hidden="true">
        {RU_WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <div className="djp-year-month__grid">
        {cells.map((cell) => {
          const summary = summaries.get(cell.iso);
          const state = yearCellState(summary);
          const isToday = cell.iso === today;

          if (!cell.inMonth && state === "empty") {
            return <span key={cell.iso} className="djp-year-cell is-outside" />;
          }

          const moodColor = state === "mood" ? moodCellColor(summary?.mood ?? null) : null;

          return (
            <button
              key={cell.iso}
              type="button"
              className={`djp-year-cell is-${state}${isToday ? " is-today" : ""}`}
              aria-label={yearCellLabel(summary)}
              title={yearCellLabel(summary)}
              onClick={(event) => onSelect(cell.iso, event.currentTarget)}
            >
              {state === "photo" && inView && summary?.firstPhoto ? (
                <img
                  src={vaultResourceUrl(app, summary.firstPhoto) ?? undefined}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              ) : null}

              {state === "mood" ? (
                <span
                  className="djp-year-cell__mood"
                  style={{ background: moodColor ?? undefined }}
                  aria-hidden="true"
                />
              ) : null}

              {state === "entry" ? (
                <span className="djp-year-cell__entry" aria-hidden="true" />
              ) : null}

              <span className="djp-year-cell__day" aria-hidden="true">
                {cell.day}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function YearMosaic({
  initialYear,
  onYearChange,
}: YearMosaicProps): ReactNode {
  const { store } = useDjpContext();
  const nav = useNav();
  const snapshot = useAppSnapshot();
  const currentYear = yearOf(todayIso());
  const [year, setYear] = useState(initialYear ?? currentYear);
  const [summaries, setSummaries] = useState<YearDaySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<{
    summary: YearDaySummary;
    anchor: HTMLElement;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    void store.yearSummaries(year).then((data) => {
      if (!cancelled) {
        setSummaries(data);
        setLoading(false);
      }
    }).catch(() => {
      if (!cancelled) {
        setSummaries([]);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [store, year]);

  const byDate = useMemo(() => {
    const map = new Map<string, YearDaySummary>();
    for (const summary of summaries) {
      map.set(summary.date, summary);
    }
    return map;
  }, [summaries]);

  const hasAnyEntry = summaries.length > 0;

  const changeYear = (delta: number): void => {
    const next = year + delta;
    if (next < 1970 || next > currentYear + 5) {
      return;
    }
    setYear(next);
    setPreview(null);
    onYearChange(next);
  };

  const openDay = (date: string): void => {
    setPreview(null);
    void nav.open({ screen: "day", selectedDate: date });
  };

  const handleSelect = (date: string, cell: HTMLElement): void => {
    if (Platform.isMobile || matchMedia("(pointer: coarse)").matches) {
      const summary = byDate.get(date);
      if (!summary) {
        return;
      }
      // Compact preview popover: explicit «Открыть день» button.
      setPreview((current) =>
        current?.summary.date === date ? null : { summary, anchor: cell },
      );
      return;
    }
    openDay(date);
  };

  return (
    <div className="djp-year-mosaic">
      <div className="djp-year-toolbar">
        <IconButton label={t("year.prev")} onClick={() => changeYear(-1)}>
          ←
        </IconButton>
        <div className="djp-year-toolbar__year" aria-live="polite">
          {year}
        </div>
        <IconButton label={t("year.next")} onClick={() => changeYear(1)}>
          →
        </IconButton>
      </div>

      {loading ? (
        <div className="djp-year-empty">{t("year.loading")}</div>
      ) : !hasAnyEntry ? (
        <div className="djp-year-empty">
          {t("year.empty", { year })}
        </div>
      ) : (
        <div className="djp-year-grid">
          {Array.from({ length: 12 }, (_, index) => (
            <MonthSection
              key={index}
              year={year}
              month={index + 1}
              summaries={byDate}
              onSelect={handleSelect}
              today={snapshot.today}
            />
          ))}
        </div>
      )}

      {preview ? (
        <>
          <div
            className="djp-year-preview-backdrop"
            onClick={() => setPreview(null)}
            aria-hidden="true"
          />
          <div
            className="djp-year-preview"
            role="dialog"
            aria-label={t("year.dayAria", { date: preview.summary.date })}
          >
            <div className="djp-year-preview__date">
              {formatShortDate(preview.summary.date)} {year}
            </div>
            <div className="djp-year-preview__info">
              {yearCellLabel(preview.summary)}
            </div>
            <button
              type="button"
              className="djp-year-preview__open"
              onClick={() => openDay(preview.summary.date)}
            >
              {t("year.openDay")}
            </button>
            <button
              type="button"
              className="djp-year-preview__close"
              onClick={() => setPreview(null)}
              aria-label={t("year.closePreviewAria")}
            >
              ✕
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
