import {
  RU_LONG_MONTHS,
  RU_LONG_WEEKDAYS,
  RU_SHORT_MONTHS,
  RU_WEEKDAYS,
} from "../constants";
import {
  compareLocale,
  getLocale,
  intlLocale,
  t,
} from "../i18n";
import {
  EN_LONG_MONTHS,
  EN_LONG_WEEKDAYS,
  EN_SHORT_MONTHS,
  EN_WEEKDAYS,
} from "../i18n/en";

export interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

const pad = (value: number): string => String(value).padStart(2, "0");

export function toIsoDate(date: Date): string {
  return `${pad(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);

  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  )
    ? parsed
    : null;
}

function toUtcDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }

  const parsed = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  const date = new Date(parsed);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function addIsoDays(value: string, amount: number): string {
  const base = toUtcDate(value);
  if (!base) {
    return value;
  }

  const next = new Date(base.getTime() + amount * 86_400_000);
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

export function diffInDays(from: string, to: string): number {
  const left = toUtcDate(from);
  const right = toUtcDate(to);
  if (!left || !right) {
    return 0;
  }
  return Math.round((right.getTime() - left.getTime()) / 86_400_000);
}

export function shiftIsoMonths(value: string, amount: number): string {
  const parsed = parseIsoDate(value);
  if (!parsed) {
    return value;
  }

  const target = new Date(parsed.getFullYear(), parsed.getMonth() + amount, 1);
  return toIsoDate(target);
}

export function inclusiveDateRange(start: string, end: string): string[] {
  if (!isValidIsoDate(start) || !isValidIsoDate(end)) {
    return [];
  }

  const orderedStart = start <= end ? start : end;
  const orderedEnd = start <= end ? end : start;
  const result: string[] = [];

  for (
    let cursor = orderedStart;
    cursor <= orderedEnd;
    cursor = addIsoDays(cursor, 1)
  ) {
    result.push(cursor);
    if (result.length > 40_000) {
      break;
    }
  }

  return result;
}

export function lastDays(end: string, count: number): string[] {
  const start = addIsoDays(end, -(Math.max(1, count) - 1));
  return inclusiveDateRange(start, end);
}

export function dateRangeForPeriod(
  period: "week" | "month" | "year" | "all" | "custom",
  today: string,
  firstEntry: string | null,
  periodDays: number | null = null,
): string[] {
  switch (period) {
    case "week":
      return lastDays(today, 7);
    case "month":
      return lastDays(today, 30);
    case "year":
      return lastDays(today, 365);
    case "all":
      if (!firstEntry || firstEntry > today) {
        return [today];
      }
      return inclusiveDateRange(firstEntry, today);
    case "custom":
      return lastDays(today, periodDays ?? 30);
  }
}

export function yearOf(iso: string): number {
  return Number(iso.slice(0, 4));
}

export function monthOf(iso: string): number {
  return Number(iso.slice(5, 7));
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function monthCalendarMatrix(year: number, month: number): CalendarCell[] {
  const firstDay = new Date(year, month - 1, 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const total = daysInMonth(year, month);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < 42; i += 1) {
    const date = new Date(year, month - 1, i - offset + 1);
    cells.push({
      iso: toIsoDate(date),
      day: date.getDate(),
      inMonth: date.getMonth() === month - 1,
    });
  }

  return cells.slice(0, Math.ceil((offset + total) / 7) * 7);
}

export function weekdayArrays(): {
  weekdays: readonly string[];
  longWeekdays: readonly string[];
  shortMonths: readonly string[];
  longMonths: readonly string[];
} {
  if (getLocale() === "en") {
    return {
      weekdays: EN_WEEKDAYS,
      longWeekdays: EN_LONG_WEEKDAYS,
      shortMonths: EN_SHORT_MONTHS,
      longMonths: EN_LONG_MONTHS,
    };
  }
  return {
    weekdays: RU_WEEKDAYS,
    longWeekdays: RU_LONG_WEEKDAYS,
    shortMonths: RU_SHORT_MONTHS,
    longMonths: RU_LONG_MONTHS,
  };
}

/** Long month name in the current locale, 1-based month. */
export function monthName(month: number): string {
  return weekdayArrays().longMonths[Math.max(0, Math.min(11, month - 1))] ?? "";
}

export function formatLongDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return iso;
  }

  try {
    return new Intl.DateTimeFormat(intlLocale(), {
      day: "numeric",
      month: "long",
      year: "numeric",
      weekday: "long",
    }).format(parsed);
  } catch {
    return `${parsed.getDate()} ${weekdayArrays().longMonths[parsed.getMonth()]} ${parsed.getFullYear()}`;
  }
}

export function formatShortDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return iso;
  }
  return `${parsed.getDate()} ${weekdayArrays().shortMonths[parsed.getMonth()]}`;
}

export function formatMediumDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return iso;
  }
  if (getLocale() === "ru") {
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(parsed);
  }
  return `${parsed.getDate()} ${monthName(parsed.getMonth() + 1)}`;
}

export function formatMonthYear(year: number, month: number): string {
  return `${weekdayArrays().longMonths[month - 1]} ${year}`;
}

export function weekdayShort(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return "";
  }
  return weekdayArrays().weekdays[(parsed.getDay() + 6) % 7] ?? "";
}

export interface DateHeading {
  date: string;
  weekday: string;
}

function capitalize(value: string): string {
  return value
    ? value.charAt(0).toLocaleUpperCase(compareLocale()) + value.slice(1)
    : value;
}

export function formatDateHeading(iso: string): DateHeading {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return { date: iso, weekday: "" };
  }

  const arrays = weekdayArrays();

  try {
    return {
      date: new Intl.DateTimeFormat(intlLocale(), {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(parsed),
      weekday: capitalize(
        new Intl.DateTimeFormat(intlLocale(), { weekday: "long" }).format(
          parsed,
        ),
      ),
    };
  } catch {
    return {
      date: `${parsed.getDate()} ${arrays.longMonths[parsed.getMonth()]} ${parsed.getFullYear()}`,
      weekday: arrays.longWeekdays[(parsed.getDay() + 6) % 7] ?? "",
    };
  }
}

export function relativeDayLabel(iso: string, today: string): string {
  const offset = diffInDays(today, iso);
  if (offset === -1) {
    return t("date.yesterday");
  }
  if (offset === 0) {
    return t("date.today");
  }
  if (offset === 1) {
    return t("date.tomorrow");
  }
  return formatShortDate(iso);
}

export function plural(count: number, forms: [string, string, string]): string {
  const one = forms[0] ?? "";
  const few = forms[1] ?? "";
  const many = forms[2] ?? "";
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }

  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }

  return many;
}
