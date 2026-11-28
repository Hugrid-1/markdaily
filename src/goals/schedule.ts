import type { Goal } from "../types";
import { RU_WEEKDAYS } from "../constants";
import { plural } from "../utils/date";
import { forms, t } from "../i18n";

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return 1;
  }

  const parsed = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  return (parsed.getDay() + 6) % 7 + 1;
}

/** Monday of the week containing the given ISO date. */
export function startOfIsoWeek(iso: string): string {
  const offset = isoWeekday(iso) - 1;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return iso;
  }

  const base = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) - offset,
  );
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
}

export function isGoalScheduledOn(goal: Goal, iso: string): boolean {
  const { schedule } = goal;

  if (schedule.kind === "daily") {
    return true;
  }

  if (schedule.kind === "weekdays") {
    return schedule.days.includes(isoWeekday(iso));
  }

  // timesPerWeek: any day may serve as a fill-in day, so every day is a
  // "possible" day; weekly totals are checked separately.
  return true;
}

/** Days of the week (Mon..Sun) that count toward a weekly target. */
export function plannedWeekdays(goal: Goal): number[] | null {
  if (goal.schedule.kind === "weekdays") {
    return [...goal.schedule.days].sort((left, right) => left - right);
  }
  return null;
}

export function scheduleLabel(goal: Goal): string {
  const { schedule } = goal;

  if (schedule.kind === "daily") {
    return t("goalEditor.scheduleDaily");
  }

  if (schedule.kind === "weekdays") {
    return schedule.days
      .slice()
      .sort((left, right) => left - right)
      .map((day) => RU_WEEKDAYS[day - 1] ?? "")
      .filter(Boolean)
      .join(", ");
  }

  return `${schedule.times} ${plural(schedule.times, forms("plural.timesWeek"))}`;
}
