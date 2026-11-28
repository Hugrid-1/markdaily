// Pure period digest math — no Obsidian/React imports, covered by unit
// tests. Builds the «итог периода» card from the same engines the rest
// of the app uses (day-completion, overallCompletionPercent,
// currentStreak), so its numbers always agree with the day ring and the
// stats screen.

import { dayCompletion } from "../goals/day-completion";
import type { Goal, GoalValues } from "../types";
import {
  currentStreak,
  overallCompletionPercent,
  type GoalSkips,
} from "./calculate";
import { addIsoDays, lastDays } from "../utils/date";
import { isFiniteNumber } from "../utils/numbers";

const MOOD_KEY = "djp_mood";
const ENERGY_KEY = "djp_energy";

export interface DigestGoalChip {
  goalId: string;
  name: string;
  icon: string;
  color: string;
  percent: number;
  /** Previous-window percent for slipping chips; null when unknown. */
  previousPercent?: number | null;
}

export interface PeriodDigest {
  days: number;
  windowStart: string;
  completionPercent: number;
  previousCompletionPercent: number | null;
  perfectDays: number;
  journalDays: number;
  averageMood: number | null;
  averageEnergy: number | null;
  topGoals: DigestGoalChip[];
  slippingGoals: DigestGoalChip[];
  streaks: DigestGoalChip[];
}

export interface PeriodDigestInput {
  goals: Goal[];
  entries: ReadonlyMap<string, GoalValues>;
  skips: GoalSkips | undefined;
  today: string;
  firstEntry: string | null;
  days: number;
}

function chip(goal: Goal, percent: number, previousPercent?: number | null): DigestGoalChip {
  return {
    goalId: goal.id,
    name: goal.name,
    icon: goal.icon,
    color: goal.color,
    percent,
    previousPercent,
  };
}

function averageScale(
  key: string,
  entries: ReadonlyMap<string, GoalValues>,
  dates: string[],
): number | null {
  let sum = 0;
  let count = 0;
  for (const date of dates) {
    const value = entries.get(date)?.[key];
    if (isFiniteNumber(value)) {
      sum += value;
      count += 1;
    }
  }
  return count === 0 ? null : sum / count;
}

export function buildPeriodDigest(input: PeriodDigestInput): PeriodDigest {
  const { goals, entries, skips, today, firstEntry, days } = input;
  const windowDays = Math.max(1, days);

  const dates = lastDays(today, windowDays).filter(
    (date) => firstEntry === null || date >= firstEntry,
  );
  const windowStart = dates[0] ?? today;

  const dailyGoals = goals.filter(
    (goal) => goal.status === "active" && !goal.system && goal.type !== "goal",
  );

  const dayAt = (date: string): { planned: number; completed: number } => {
    const day = dayCompletion(dailyGoals, {
      date,
      goals: entries.get(date) ?? {},
      skips: skips?.get(date),
    });
    return { planned: day.planned, completed: day.completed };
  };

  let plannedTotal = 0;
  let completedTotal = 0;
  let perfectDays = 0;
  let journalDays = 0;
  for (const date of dates) {
    const day = dayAt(date);
    plannedTotal += day.planned;
    completedTotal += day.completed;
    if (day.planned > 0 && day.completed === day.planned) {
      perfectDays += 1;
    }
    if (entries.has(date)) {
      journalDays += 1;
    }
  }

  // The window right before this one, same length — null when the
  // journal does not reach that far back yet.
  const previousDates = lastDays(addIsoDays(today, -windowDays), windowDays);
  const previousReachable =
    firstEntry !== null &&
    previousDates.length > 0 &&
    (previousDates[0] ?? today) >= firstEntry;
  let previousCompletionPercent: number | null = null;
  if (previousReachable) {
    const previousPercentValue = overallCompletionPercent(
      dailyGoals,
      entries,
      previousDates,
      skips,
    );
    // A window with nothing planned at all is no basis for comparison.
    const hasAnything = previousDates.some(
      (date) => dayAt(date).planned > 0 || entries.has(date),
    );
    previousCompletionPercent = hasAnything ? previousPercentValue : null;
  }

  // Per-goal shares for the top / slipping chips.
  const currentPercent = new Map<string, number>();
  const previousPercent = new Map<string, number>();
  for (const goal of dailyGoals) {
    currentPercent.set(
      goal.id,
      overallCompletionPercent([goal], entries, dates, skips),
    );
    if (previousCompletionPercent !== null) {
      previousPercent.set(
        goal.id,
        overallCompletionPercent([goal], entries, previousDates, skips),
      );
    }
  }

  const topGoals = dailyGoals
    .map((goal) => chip(goal, currentPercent.get(goal.id) ?? 0))
    .filter((item) => item.percent > 0)
    .sort((left, right) => right.percent - left.percent)
    .slice(0, 3);

  const slippingGoals =
    previousCompletionPercent !== null
      ? dailyGoals
          .map((goal) =>
            chip(
              goal,
              currentPercent.get(goal.id) ?? 0,
              previousPercent.get(goal.id) ?? 0,
            ),
          )
          .filter(
            (item) =>
              (item.previousPercent ?? 0) - item.percent >= 10 &&
              (item.previousPercent ?? 0) > 0,
          )
          .sort(
            (left, right) =>
              (right.previousPercent ?? 0) -
              right.percent -
              ((left.previousPercent ?? 0) - left.percent),
          )
          .slice(0, 3)
      : [];

  const streaks = dailyGoals
    .map((goal) => ({
      goal,
      count: currentStreak(goal, entries, today, skips),
    }))
    .filter((item) => item.count >= 3)
    .sort((left, right) => right.count - left.count)
    .slice(0, 3)
    .map((item) => chip(item.goal, item.count));

  const completionPercent =
    plannedTotal === 0 ? 0 : (completedTotal / plannedTotal) * 100;

  return {
    days: windowDays,
    windowStart,
    completionPercent,
    previousCompletionPercent,
    perfectDays,
    journalDays,
    averageMood: averageScale(MOOD_KEY, entries, dates),
    averageEnergy: averageScale(ENERGY_KEY, entries, dates),
    topGoals,
    slippingGoals,
    streaks,
  };
}

/** Guard against nonsensical window spans from the UI. */
export function clampDigestDays(days: number): number {
  if (!isFiniteNumber(days)) {
    return 30;
  }
  return Math.max(1, Math.min(3650, Math.round(days)));
}
