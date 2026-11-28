import type { DayData, Goal, GoalValue, GoalValues } from "../types";
import { goalIsCompleted } from "./normalize";
import { resolveGoalOn } from "./revisions";
import { isGoalScheduledOn } from "./schedule";

export interface DayCompletion {
  /** Active user goals scheduled (and not skipped) on this date. */
  plannedGoals: Goal[];
  /** Subset of plannedGoals whose value is complete. */
  completedGoals: Goal[];
  /** Active user goals not scheduled on this date (shown muted). */
  unplannedGoals: Goal[];
  /** Goal ids marked «Не сегодня» on this date. */
  skippedIds: string[];
  planned: number;
  completed: number;
  /** completed / planned; 0 when nothing is planned. */
  ratio: number;
}

export interface DayCompletionInput {
  date: string;
  goals: GoalValues;
  skips?: readonly string[] | null;
}

function skippedSet(skips: DayCompletionInput["skips"]): ReadonlySet<string> {
  return new Set(skips ?? []);
}

/**
 * The single source of truth for «how complete is this day». Every
 * consumer (day cover ring, goals section, close modal, flame, overall
 * stats, year mosaic) must use this function — a second formula would
 * break cross-screen consistency.
 *
 * Only active non-system binary/counter/tracker goals scheduled on the
 * date by their effective revision count. Long-term goals (type "goal")
 * have their own progress model; skipped days behave like unplanned ones.
 * Days before the goal's start are not planned — unless a value was
 * logged there, in which case the backfilled day counts.
 */
export function dayCompletion(
  goals: Goal[],
  input: DayCompletionInput,
): DayCompletion {
  const skipped = skippedSet(input.skips);
  const plannedGoals: Goal[] = [];
  const completedGoals: Goal[] = [];
  const unplannedGoals: Goal[] = [];
  const skippedIds: string[] = [];

  for (const goal of goals) {
    if (goal.status !== "active" || goal.system || goal.type === "goal") {
      continue;
    }

    if (skipped.has(goal.id)) {
      skippedIds.push(goal.id);
      continue;
    }

    const value = input.goals[goal.id] ?? null;
    if (goal.start !== null && input.date < goal.start && value === null) {
      continue;
    }

    const resolved = resolveGoalOn(goal, input.date);
    if (!isGoalScheduledOn(resolved, input.date)) {
      unplannedGoals.push(goal);
      continue;
    }

    plannedGoals.push(resolved);
    if (goalIsCompleted(resolved, value)) {
      completedGoals.push(goal);
    }
  }

  const planned = plannedGoals.length;
  const completed = completedGoals.length;

  return {
    plannedGoals,
    completedGoals,
    unplannedGoals,
    skippedIds,
    planned,
    completed,
    ratio: planned > 0 ? completed / planned : 0,
  };
}

/** True when the goal counts toward day completion on this date. Pre-start
 * days count only when a value was logged there. */
export function isGoalCountedOn(
  goal: Goal,
  date: string,
  skips: readonly string[] | null | undefined,
  value?: GoalValue | null,
): boolean {
  if (goal.status !== "active" || goal.system || goal.type === "goal") {
    return false;
  }
  if ((skips ?? []).includes(goal.id)) {
    return false;
  }
  if (
    goal.start !== null &&
    date < goal.start &&
    (value === undefined || value === null)
  ) {
    return false;
  }
  return isGoalScheduledOn(resolveGoalOn(goal, date), date);
}

export type DayCompletionData = Pick<DayData, "date" | "goals" | "skips">;
