import type { Goal } from "../types";

/**
 * The goal as it applies on a specific date: target and schedule come
 * from the revision effective on that date, so norm changes never rewrite
 * history. Days before the goal's start keep their own semantics handled
 * by callers (they simply aren't scheduled).
 */
export function resolveGoalOn(goal: Goal, date: string): Goal {
  let chosen: Goal["revisions"][number] | null = null;

  for (const revision of goal.revisions) {
    // Revisions are sorted: null from = base, then by date ascending.
    if (revision.from === null || revision.from <= date) {
      chosen = revision;
    } else {
      break;
    }
  }

  if (!chosen) {
    return goal;
  }

  const unchanged =
    (chosen.target ?? null) === (goal.target ?? null) &&
    JSON.stringify(chosen.schedule) === JSON.stringify(goal.schedule);

  return unchanged ? goal : { ...goal, target: chosen.target, schedule: chosen.schedule };
}
