import type { DayData } from "../types";
import { addIsoDays } from "../utils/date";

export type HistoryDay = Pick<
  DayData,
  "goals" | "skips" | "closedAt" | "highlight" | "mood" | "energy"
>;
/** An absent key is a missing note. A null value is an unreadable note. */
export type History = ReadonlyMap<string, HistoryDay | null>;

export function historyDay({
  goals,
  skips,
  closedAt,
  highlight,
  mood,
  energy,
}: DayData): HistoryDay {
  return { goals: { ...goals }, skips: [...skips], closedAt, highlight, mood, energy };
}

export function dayState(history: History, date: string) {
  const day = history.get(date);
  if (day === undefined) return "missing";
  if (day === null) return "error";
  return day.closedAt ? "closed" : "open";
}

export function completionStreak(history: History, date: string): number {
  let length = 0;
  while (history.get(date)?.closedAt) {
    length++;
    date = addIsoDays(date, -1);
  }
  return length;
}

export function calendarStats(history: History, dates: string[]) {
  const counts = { closed: 0, open: 0, missing: 0, error: 0 };
  let run = 0,
    best = 0;
  for (const date of dates) {
    const status = dayState(history, date);
    counts[status]++;
    run = status === "closed" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { counts, best };
}
