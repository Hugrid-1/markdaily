import { goalIsCompleted } from "./normalize";
import type { Goal, GoalValue } from "../types";
import { roundToStep, safeNumber } from "../utils/numbers";

export function nextCounterValue(
  goal: Goal,
  current: GoalValue | null | undefined,
  delta: number,
): GoalValue {
  const base = safeNumber(current ?? null) ?? 0;
  const step =
    goal.step && Number.isFinite(goal.step) && goal.step > 0 ? goal.step : 1;
  const next = Math.max(0, roundToStep(base + delta * step, step));
  return next;
}

export function toggleBinaryValue(
  goal: Goal,
  current: GoalValue | null | undefined,
): GoalValue | null {
  if (goal.input === "time") {
    return current === undefined || current === null ? null : null;
  }

  // Unchecking clears the value entirely: a stale `false` in frontmatter
  // would read as a logged-but-unfulfilled day.
  return current === true ? null : true;
}

export function isGoalComplete(
  goal: Goal,
  value: GoalValue | null | undefined,
): boolean {
  return goalIsCompleted(goal, value);
}
