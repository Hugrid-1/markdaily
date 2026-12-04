import type { Goal } from "../types";
import { forms, t } from "../i18n";
import { plural } from "../utils/date";
import { formatNumber } from "../utils/numbers";
import { formatDuration, isTimeOfDayGoal } from "../goals/normalize";

// Pure period-over-period delta formatting — covered by unit tests.
// The arrows render from text so they stay crisp in every theme.

export function formatPercentDelta(
  currentPercent: number,
  previousPercent: number | null,
): string {
  if (previousPercent === null) {
    return "";
  }
  const delta = Math.round(currentPercent - previousPercent);
  if (delta === 0) {
    return t("delta.noChange");
  }
  const unit = t("delta.percentPoints");
  return delta > 0
    ? t("delta.upPoints", { value: delta, unit })
    : t("delta.downPoints", { value: Math.abs(delta), unit });
}

/** The delta of two windows. Without a previous window — or without a value
    in either, as for a time check-off with no recorded time — there is
    nothing to show. */
export function formatValueDelta(
  current: number | null,
  previous: number | null,
  format: (value: number) => string,
): string {
  if (current === null || previous === null) {
    return "";
  }
  const delta = current - previous;
  const rounded = Math.abs(delta) < 0.05 ? 0 : Math.round(delta * 100) / 100;
  if (rounded === 0) {
    return t("delta.noChange");
  }
  return rounded > 0
    ? t("delta.upValue", { value: format(rounded) })
    : t("delta.downValue", { value: format(Math.abs(rounded)) });
}

/** Value formatter behind the «итог» delta: the change in days for
    check-offs, in the goal's unit otherwise. */
export function chartTotalFormat(goal: Goal): (value: number) => string {
  return (value) => {
    if (goal.type === "binary") {
      const days = Math.round(value);
      return `${days} ${plural(days, forms("plural.day"))}`;
    }
    return goal.unit
      ? `${formatNumber(value)} ${goal.unit}`
      : formatNumber(value);
  };
}

/** Value formatter behind the «среднее» delta: percentage points for
    check-offs, the goal's unit otherwise. For the time check-off the
    average is minutes from midnight, so the difference is a duration. */
export function chartAverageFormat(goal: Goal): (value: number) => string {
  if (isTimeOfDayGoal(goal)) {
    return (value) => formatDuration(Math.abs(value));
  }
  return (value) =>
    goal.type === "binary"
      ? `${Math.round(value * 100)} ${t("chartCard.avgPointsUnit")}`
      : goal.unit
        ? `${formatNumber(value)} ${goal.unit}`
        : formatNumber(value);
}
