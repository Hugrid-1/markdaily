import {
  goalIsCompleted,
  goalValueDisplay,
} from "../goals/normalize";
import { resolveGoalOn } from "../goals/revisions";
import {
  isGoalScheduledOn,
  startOfIsoWeek,
} from "../goals/schedule";
import type {
  Chart,
  ChartAggregation,
  Goal,
  GoalValue,
  GoalValues,
} from "../types";
import {
  addIsoDays,
  diffInDays,
  dateRangeForPeriod,
  formatShortDate,
  plural,
} from "../utils/date";
import { RU_SHORT_MONTHS } from "../constants";
import { formatNumber, isFiniteNumber, safeNumber } from "../utils/numbers";
import { minutesToTime, parseTime } from "../utils/time";

/** date → goal ids skipped that day («Не сегодня»). */
export type GoalSkips = ReadonlyMap<string, readonly string[]>;

function isSkippedOn(
  skips: GoalSkips | undefined,
  date: string,
  goalId: string,
): boolean {
  const list = skips?.get(date);
  return list !== undefined && list.includes(goalId);
}

/**
 * The goal as it counts on `date`, or null when the date is before the
 * goal's start or the goal is skipped that day. Target/schedule come from
 * the revision effective on the date.
 */
export function goalOn(
  goal: Goal,
  date: string,
  skips?: GoalSkips,
): Goal | null {
  if (goal.start !== null && date < goal.start) {
    return null;
  }
  if (isSkippedOn(skips, date, goal.id)) {
    return null;
  }
  return resolveGoalOn(goal, date);
}

export interface DailyPoint {
  date: string;
  raw: GoalValue | null;
  numeric: number;
  completed: boolean;
  display: string;
}

export interface ChartBucket {
  key: string;
  label: string;
  start: string;
  end: string;
  points: DailyPoint[];
  completed: number;
  total: number;
  numeric: number;
  display: string;
}

export interface ChartSummary {
  currentStreak: number;
  longestStreak: number;
  completionPercent: number;
  averageDisplay: string;
  totalDisplay: string;
  bestDayLabel: string;
  bestValueDisplay: string;
}

export interface ChartCalculationResult {
  goalId: string;
  daily: DailyPoint[];
  buckets: ChartBucket[];
  summary: ChartSummary;
  hasData: boolean;
  warnings: string[];
  /** First date of the requested period window (may predate the goal's
   * start — the plotted range can be shorter than the window). */
  windowStart: string;
}

function numericGoalValue(goal: Goal, value: GoalValue | null): number {
  if (value === null) {
    return 0;
  }

  if (goal.type === "binary" && goal.input === "time") {
    return parseTime(value)?.totalMinutes ?? 0;
  }

  if (goal.type === "tracker" && goal.format === "enum") {
    return typeof value === "string" && value.length > 0 ? 1 : 0;
  }

  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }

  return safeNumber(value) ?? 0;
}

export function toDailyPoint(
  goal: Goal,
  date: string,
  value: GoalValue | null | undefined,
): DailyPoint {
  const normalizedValue = value === undefined ? null : value;
  const completed = goalIsCompleted(goal, normalizedValue);

  return {
    date,
    raw: normalizedValue,
    numeric: numericGoalValue(goal, normalizedValue),
    completed,
    display: goalValueDisplay(goal, normalizedValue),
  };
}

export function sanitizeAggregation(
  goal: Goal,
  aggregation: ChartAggregation,
): { aggregation: ChartAggregation; warning: string | null } {
  const isTimeLike =
    (goal.type === "binary" && goal.input === "time") ||
    (goal.type === "tracker" && goal.format === "enum");

  if (isTimeLike && aggregation === "sum") {
    return {
      aggregation: "avg",
      warning: "Сумма недоступна для этого типа; использовано среднее значение",
    };
  }

  return { aggregation, warning: null };
}

function numericDisplay(
  goal: Goal,
  aggregation: ChartAggregation,
  numeric: number,
): string {
  if (goal.type === "binary" && goal.input === "time") {
    return aggregation === "max" || aggregation === "avg"
      ? minutesToTime(numeric)
      : goalValueDisplay(goal, numeric);
  }

  if (goal.type === "binary") {
    return aggregation === "avg"
      ? `${Math.round(numeric * 100)}%`
      : `${formatNumber(numeric)} ${plural(numeric, ["день", "дня", "дней"])}`;
  }

  return goal.unit
    ? `${formatNumber(numeric)} ${goal.unit}`
    : formatNumber(numeric);
}

function longestConsecutiveCompleted(points: DailyPoint[]): number {
  let longest = 0;
  let current = 0;

  for (const point of points) {
    if (point.completed) {
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 0;
    }
  }

  return longest;
}

export function currentStreak(
  goal: Goal,
  entries: ReadonlyMap<string, GoalValues>,
  today: string,
  skips?: GoalSkips,
): number {
  if (goal.schedule.kind === "timesPerWeek") {
    return weeklyStreak(goal, entries, today);
  }

  let cursor = today;
  let guard = 0;

  // Unplanned, skipped and pre-start days neither extend nor break the
  // streak.
  const skipUnplanned = (): void => {
    while (guard < 40_000) {
      const resolved = goalOn(goal, cursor, skips);
      if (resolved !== null && isGoalScheduledOn(resolved, cursor)) {
        return;
      }
      cursor = addIsoDays(cursor, -1);
      guard += 1;
    }
  };

  skipUnplanned();

  if (guard >= 40_000) {
    return 0;
  }

  // A missing today does not break the streak: it continues from the
  // previous scheduled day.
  const resolvedToday = goalOn(goal, cursor, skips);
  if (
    resolvedToday === null ||
    !goalIsCompleted(resolvedToday, entries.get(cursor)?.[goal.id] ?? null)
  ) {
    cursor = addIsoDays(cursor, -1);
    skipUnplanned();
  }

  let count = 0;

  while (guard < 40_000) {
    const resolved = goalOn(goal, cursor, skips);
    if (
      resolved === null ||
      !isGoalScheduledOn(resolved, cursor) ||
      !goalIsCompleted(resolved, entries.get(cursor)?.[goal.id] ?? null)
    ) {
      break;
    }

    count += 1;
    cursor = addIsoDays(cursor, -1);
    guard += 1;
    skipUnplanned();
  }

  return count;
}

/** Streak of consecutive weeks where the goal was completed enough times. */
function weeklyStreak(
  goal: Goal,
  entries: ReadonlyMap<string, GoalValues>,
  today: string,
): number {
  if (goal.schedule.kind !== "timesPerWeek") {
    return 0;
  }

  const required = Math.max(1, goal.schedule.times);
  const currentWeekStart = startOfIsoWeek(today);
  let weekStart = currentWeekStart;
  let streak = 0;
  let guard = 0;

  while (guard < 10_000) {
    guard += 1;

    let done = 0;
    for (let day = 0; day < 7; day += 1) {
      const iso = addIsoDays(weekStart, day);
      if (iso > today) {
        break;
      }
      const resolved = goalOn(goal, iso);
      if (
        resolved !== null &&
        goalIsCompleted(resolved, entries.get(iso)?.[goal.id] ?? null)
      ) {
        done += 1;
      }
    }

    const isCurrentWeek = weekStart === currentWeekStart;

    if (done >= required) {
      streak += 1;
    } else if (!isCurrentWeek) {
      break;
    }

    if (weekStart < "0001-01-01") {
      break;
    }
    weekStart = addIsoDays(weekStart, -7);
  }

  return streak;
}

function bucketKey(
  date: string,
  mode: "day" | "month" | "year",
): string {
  if (mode === "day") {
    return date;
  }

  return mode === "month" ? date.slice(0, 7) : date.slice(0, 4);
}

function bucketLabel(key: string, mode: "day" | "month" | "year"): string {
  if (mode === "day") {
    return formatShortDate(key);
  }

  if (mode === "month") {
    const month = Number(key.slice(5, 7));
    const year = key.slice(0, 4);
    return `${RU_SHORT_MONTHS[month - 1]} ${year}`;
  }

  return key;
}

export function makeBuckets(
  goal: Goal,
  points: DailyPoint[],
  aggregation: ChartAggregation,
  modeOverride?: "day" | "month" | "year",
): ChartBucket[] {
  if (points.length === 0) {
    return [];
  }

  const mode: "day" | "month" | "year" =
    modeOverride ??
    (points.length <= 31
      ? "day"
      : points.length <= 380
        ? "month"
        : "year");

  const groups = new Map<string, DailyPoint[]>();

  for (const point of points) {
    const key = bucketKey(point.date, mode);
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(point);
    } else {
      groups.set(key, [point]);
    }
  }

  return Array.from(groups.entries()).map(([key, bucketPoints]) => {
    const first = bucketPoints[0];
    const last = bucketPoints[bucketPoints.length - 1];
    if (!first || !last) {
      return null;
    }

    const completed = bucketPoints.filter((point) => point.completed).length;
    const total = bucketPoints.length;
    let numeric = 0;

    if (aggregation === "sum") {
      numeric = bucketPoints.reduce((sum, point) => sum + point.numeric, 0);
    } else if (aggregation === "avg") {
      if (goal.type === "binary") {
        numeric = total > 0 ? completed / total : 0;
      } else {
        numeric =
          total > 0
            ? bucketPoints.reduce((sum, point) => sum + point.numeric, 0) / total
            : 0;
      }
    } else if (aggregation === "max") {
      if (goal.type === "binary") {
        numeric = bucketPoints.some((point) => point.completed) ? 1 : 0;
      } else {
        numeric = Math.max(
          0,
          ...bucketPoints.map((point) => point.numeric),
        );
      }
    } else {
      numeric = longestConsecutiveCompleted(bucketPoints);
    }

    return {
      key,
      label: bucketLabel(key, mode),
      start: first.date,
      end: last.date,
      points: bucketPoints,
      completed,
      total,
      numeric,
      display: numericDisplay(goal, aggregation, numeric),
    };
  }).filter((bucket): bucket is ChartBucket => bucket !== null);
}

function bestCompletedDay(
  goal: Goal,
  points: DailyPoint[],
): DailyPoint | null {
  const completed = points.filter((point) => point.completed);
  if (completed.length === 0) {
    return null;
  }

  if (goal.type === "binary" && goal.input === "time") {
    return completed.reduce((best, point) =>
      point.numeric < best.numeric ? point : best,
    );
  }

  return completed.reduce((best, point) =>
    point.numeric > best.numeric ? point : best,
  );
}

export function calculateChart(
  goal: Goal,
  chart: Chart,
  entries: ReadonlyMap<string, GoalValues>,
  today: string,
  firstEntry: string | null,
  skips?: GoalSkips,
): ChartCalculationResult {
  const dates = dateRangeForPeriod(
    chart.period,
    today,
    firstEntry,
    chart.periodDays,
  );
  const warnings: string[] = [];
  const sanitized = sanitizeAggregation(goal, chart.aggregation);

  if (sanitized.warning) {
    warnings.push(sanitized.warning);
  }

  // Days before the goal's start / skipped days are not chart points at
  // all — not zero-valued placeholders.
  const daily = dates
    .map((date) => ({ date, resolved: goalOn(goal, date, skips) }))
    .filter(
      ({ date, resolved }) =>
        resolved !== null && isGoalScheduledOn(resolved, date),
    )
    .map(({ date, resolved }) =>
      toDailyPoint(
        resolved as Goal,
        date,
        entries.get(date)?.[goal.id] ?? null,
      ),
    );

  const buckets = makeBuckets(goal, daily, sanitized.aggregation);
  const hasData = daily.some((point) => point.raw !== null);
  const completedCount = daily.filter((point) => point.completed).length;
  const best = bestCompletedDay(goal, daily);

  let averageNumeric = 0;
  let averageDisplay = "—";

  if (daily.length > 0) {
    if (goal.type === "binary" && goal.input === "time") {
      averageNumeric =
        daily
          .filter((point) => point.completed)
          .reduce((sum, point) => sum + point.numeric, 0) /
        Math.max(1, completedCount);
      averageDisplay = minutesToTime(averageNumeric);
    } else if (goal.type === "binary") {
      averageDisplay = `${Math.round(
        (completedCount / Math.max(1, daily.length)) * 100,
      )}%`;
    } else {
      const filled = daily.filter((point) => point.raw !== null);
      averageNumeric =
        filled.length > 0
          ? filled.reduce((sum, point) => sum + point.numeric, 0) / filled.length
          : 0;
      averageDisplay = goal.unit
        ? `${formatNumber(averageNumeric)} ${goal.unit}`
        : formatNumber(averageNumeric);
    }
  }

  let totalDisplay: string;

  if (goal.type === "binary") {
    totalDisplay = `${completedCount} ${plural(completedCount, ["день", "дня", "дней"])}`;
  } else {
    const total = daily.reduce((sum, point) => sum + point.numeric, 0);
    totalDisplay = goal.unit
      ? `${formatNumber(total)} ${goal.unit}`
      : formatNumber(total);
  }

  const current = currentStreak(goal, entries, today, skips);
  const longest = longestConsecutiveCompleted(daily);

  return {
    goalId: goal.id,
    daily,
    buckets,
    summary: {
      currentStreak: current,
      longestStreak: Math.max(current, longest),
      completionPercent:
        daily.length === 0 ? 0 : (completedCount / daily.length) * 100,
      averageDisplay,
      totalDisplay,
      bestDayLabel: best ? formatShortDate(best.date) : "—",
      bestValueDisplay: best ? best.display : "—",
    },
    hasData,
    warnings,
    windowStart: dates[0] ?? today,
  };
}

export function overallCompletionPercent(
  goals: Goal[],
  entries: ReadonlyMap<string, GoalValues>,
  dates: string[],
  skips?: GoalSkips,
): number {
  const activeGoals = goals.filter(
    (goal) => goal.status === "active" && !goal.system && goal.type !== "goal",
  );
  if (activeGoals.length === 0 || dates.length === 0) {
    return 0;
  }

  let completed = 0;
  let total = 0;

  for (const date of dates) {
    const dayValues = entries.get(date);
    for (const goal of activeGoals) {
      // Unplanned, pre-start and skipped days are excluded from both the
      // numerator and the denominator — same rule as the day engine.
      const resolved = goalOn(goal, date, skips);
      if (resolved === null || !isGoalScheduledOn(resolved, date)) {
        continue;
      }

      total += 1;
      if (
        goalIsCompleted(
          resolved,
          dayValues?.[goal.id] ?? null,
        )
      ) {
        completed += 1;
      }
    }
  }

  return total === 0 ? 0 : (completed / total) * 100;
}

export function daysFromEntriesToToday(
  firstEntry: string | null,
  today: string,
  count: number,
): string[] {
  if (!firstEntry || diffInDays(firstEntry, today) < 0) {
    return [];
  }

  const start = addIsoDays(today, -(Math.max(1, count) - 1));
  const effectiveStart = start > firstEntry ? start : firstEntry;
  const dates: string[] = [];

  for (
    let cursor = effectiveStart;
    cursor <= today;
    cursor = addIsoDays(cursor, 1)
  ) {
    dates.push(cursor);
  }

  return dates;
}

export function heatmapIntensity(
  goal: Goal,
  point: DailyPoint,
  maxValue: number,
): number {
  if (!point.completed) {
    return 0;
  }

  if (goal.type === "binary") {
    return 1;
  }

  if (maxValue <= 0 || !isFiniteNumber(point.numeric)) {
    return 0.25;
  }

  return Math.max(0.12, Math.min(1, point.numeric / maxValue));
}

export function heatmapDisplay(goal: Goal, point: DailyPoint): string {
  if (goal.type === "binary") {
    return point.completed ? point.display : "Не выполнено";
  }

  return point.raw === null ? "Нет данных" : point.display;
}

export interface WellbeingCorrelation {
  points: number;
  correlation: number | null;
  label: string;
}

const MOOD_KEY = "djp_mood";

/**
 * Pearson correlation between the mood scale (1..5) and the share of
 * completed active goals on the same days.
 */
export function wellbeingCorrelation(
  entries: ReadonlyMap<string, GoalValues>,
  goals: Goal[],
  dates: string[],
  skips?: GoalSkips,
): WellbeingCorrelation {
  const activeGoals = goals.filter(
    (goal) => goal.status === "active" && !goal.system && goal.type !== "goal",
  );

  const xs: number[] = [];
  const ys: number[] = [];

  for (const date of dates) {
    const dayValues = entries.get(date);
    const mood = dayValues?.[MOOD_KEY];
    if (!isFiniteNumber(mood)) {
      continue;
    }

    const planned: Goal[] = [];
    let completed = 0;
    for (const goal of activeGoals) {
      const resolved = goalOn(goal, date, skips);
      if (resolved === null || !isGoalScheduledOn(resolved, date)) {
        continue;
      }
      planned.push(resolved);
      if (goalIsCompleted(resolved, dayValues?.[goal.id] ?? null)) {
        completed += 1;
      }
    }

    xs.push(mood);
    ys.push(planned.length > 0 ? completed / planned.length : 0);
  }

  const n = xs.length;
  if (n < 3) {
    return {
      points: n,
      correlation: null,
      label: "Нужно хотя бы 3 дня с отмеченным настроением",
    };
  }

  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;

  let covariance = 0;
  let varianceX = 0;
  let varianceY = 0;

  for (let index = 0; index < n; index += 1) {
    const dx = (xs[index] ?? 0) - meanX;
    const dy = (ys[index] ?? 0) - meanY;
    covariance += dx * dy;
    varianceX += dx * dx;
    varianceY += dy * dy;
  }

  if (varianceX <= 0 || varianceY <= 0) {
    return {
      points: n,
      correlation: null,
      label: "Недостаточно вариации в данных",
    };
  }

  const correlation = covariance / Math.sqrt(varianceX * varianceY);
  const abs = Math.abs(correlation);
  const strength =
    abs >= 0.7
      ? "Сильная"
      : abs >= 0.4
        ? "Заметная"
        : abs >= 0.2
          ? "Слабая"
          : "Едва заметная";
  const direction = correlation > 0 ? "прямая" : "обратная";

  return {
    points: n,
    correlation,
    label: `${strength} ${direction} связь`,
  };
}
