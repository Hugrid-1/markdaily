import type { TimeFormat } from "../types";

export interface TimeValue {
  hours: number;
  minutes: number;
  totalMinutes: number;
  /** Canonical 24-hour `HH:MM` — the form stored in notes. */
  display: string;
}

const pad = (value: number): string => String(value).padStart(2, "0");

// Clock format singleton — the same pattern as the locale: pure modules
// (statistics, the readable note body) format times outside the React tree,
// so the store pushes the preference here whenever settings are applied.
let currentTimeFormat: TimeFormat = "24h";

export function setTimeFormat(format: TimeFormat): void {
  currentTimeFormat = format;
}

export function getTimeFormat(): TimeFormat {
  return currentTimeFormat;
}

export function parseTime(value: unknown): TimeValue | null {
  if (typeof value !== "string") {
    return null;
  }

  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match?.[1] || !match[2]) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    return null;
  }

  const totalMinutes = hours * 60 + minutes;
  return {
    hours,
    minutes,
    totalMinutes,
    display: `${pad(hours)}:${pad(minutes)}`,
  };
}

/** `HH:MM` in 24-hour form regardless of the display format. */
export function clockTime(hours: number, minutes: number): string {
  return `${pad(hours)}:${pad(minutes)}`;
}

/** Minutes since midnight as a clock time in the display format. */
export function formatClock(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60) % 24;
  const minutes = safeMinutes % 60;

  if (currentTimeFormat === "12h") {
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${hour12}:${pad(minutes)} ${hours < 12 ? "AM" : "PM"}`;
  }

  return clockTime(hours, minutes);
}

/** A stored `H(H):MM` value in the display format. Anything that is not a
 * valid time is returned untouched, so the user sees what the note holds. */
export function formatClockValue(value: string): string {
  const parsed = parseTime(value);
  return parsed ? formatClock(parsed.totalMinutes) : value;
}

/** Local wall-clock time of a date in the display format. */
export function clockLabelFromDate(date: Date): string {
  return formatClock(date.getHours() * 60 + date.getMinutes());
}

export function normalizeTimeString(value: string): string | null {
  return parseTime(value)?.display ?? null;
}
