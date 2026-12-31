import { useEffect, useRef, type ReactNode, type TouchEvent } from "react";
import { getLocale } from "../../i18n";
import type { Overview, Point } from "../../stats/overview";
import { dayState } from "../../stats/history";
import { formatShortDate } from "../../utils/date";
import { clockLabelFromDate } from "../../utils/time";
import type { ChartMetric, ChartType } from "../../types";

export const tr = (ru: string, en: string) => (getLocale() === "ru" ? ru : en);
export type State = ReturnType<typeof dayState>;
export interface Selection {
  data: Overview;
  today: string;
  selected: string | null;
  hover: string | null;
  select: (date: string | null) => void;
  preview: (date: string | null) => void;
  inspect: (date: string) => void;
  openDay: (date: string) => void;
}

export const statusText = (status: State) =>
  ({
    closed: tr("Завершён", "Closed"),
    open: tr("Открыт", "Open"),
    missing: tr("Нет записи", "No entry"),
    error: tr("Ошибка чтения", "Read error"),
  })[status];

export function pointText(p: Point) {
  if (p.state === "skipped") return tr("Пропуск", "Skipped");
  if (p.state === "preStart") return tr("До начала", "Before start");
  if (p.state === "unplanned") return tr("Вне плана", "Unscheduled");
  if (p.state === "error") return statusText("error");
  if (p.raw === false) return tr("Нет", "No");
  return p.n === null ? tr("Нет отметки", "No value") : p.display;
}

export function dayStatus(data: Overview, date: string) {
  const at = data.history.get(date)?.closedAt;
  const time = at && Number.isFinite(Date.parse(at)) ? clockLabelFromDate(new Date(at)) : "";
  return statusText(dayState(data.history, date)) + (time ? " · " + time : "");
}
export const rangeLabel = (start: string, end: string) =>
  formatShortDate(start) +
  (start.slice(0, 4) !== end.slice(0, 4) ? " " + start.slice(0, 4) : "") +
  " – " +
  formatShortDate(end) +
  " " +
  end.slice(0, 4);
export const typeName = (type: ChartType, frequency = false) =>
  ({
    line: tr("Линия", "Line"),
    bar: frequency ? tr("Частоты", "Frequency") : tr("Столбцы", "Bars"),
    ring: tr("Кольцо", "Ring"),
    heatmap: tr("Карта", "Calendar"),
  })[type];
export const metricName = (key: ChartMetric) =>
  ({
    sum: tr("Сумма", "Total"),
    avg: tr("Среднее", "Average"),
    min: tr("Минимум", "Minimum"),
    max: tr("Максимум", "Maximum"),
    days: tr("Выполнено", "Completed"),
    percent: tr("Выполнение", "Completion"),
    recorded: tr("Дни с записью", "Days recorded"),
    progress: tr("Накоплено", "Progress"),
    mode: tr("Чаще всего", "Most frequent"),
    streak: tr("Лучшая серия", "Best streak"),
  })[key];

export function useSwipe(step: (direction: number) => void, close?: () => void) {
  const origin = useRef<number[]>([]);
  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      origin.current = t && e.touches.length === 1 ? [t.clientX, t.clientY] : [];
    },
    onTouchEnd: (e: TouchEvent) => {
      const [x, y] = origin.current;
      const t = e.changedTouches[0];
      if (t && x !== undefined && y !== undefined) {
        const dx = t.clientX - x,
          dy = t.clientY - y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
        if (dy > 70 && dy > Math.abs(dx) * 1.4) close?.();
      }
    },
  };
}

export function Sheet({
  title,
  close,
  children,
  wide = false,
  extra,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  extra?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useSwipe(() => undefined, close);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={"md-sheet" + (wide ? " is-wide" : "")}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="md-sheet-inner">
        <header className="md-row" {...swipe}>
          <strong className="md-fill">{title}</strong>
          {extra}
          <button aria-label={tr("Закрыть", "Close")} onClick={close}>
            ×
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function DateNav({
  view,
  dates = view.data.dates,
  date,
  clear = false,
}: {
  view: Selection;
  dates?: string[];
  date: string;
  clear?: boolean;
}) {
  const i = dates.indexOf(date);
  const prev = dates[i - 1],
    next = dates[i + 1];
  return (
    <div className="md-row md-date-nav">
      <button
        disabled={!prev}
        aria-label={tr("Предыдущая дата", "Previous date")}
        onClick={() => prev && view.select(prev)}
      >
        ‹
      </button>
      <button className="md-fill" onClick={() => view.inspect(date)}>
        {formatShortDate(date)} · {date.slice(0, 4)}
      </button>
      <button
        disabled={!next}
        aria-label={tr("Следующая дата", "Next date")}
        onClick={() => next && view.select(next)}
      >
        ›
      </button>
      {clear && (
        <button
          aria-label={tr("Снять выделение", "Clear selection")}
          onClick={() => view.select(null)}
        >
          ×
        </button>
      )}
    </div>
  );
}
