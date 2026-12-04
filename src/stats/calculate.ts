import {
  goalIsCompleted,
  goalValueDisplay,
  isTimeOfDayGoal,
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
  lastDays,
  plural,
} from "../utils/date";
import { formatNumber, isFiniteNumber, safeNumber } from "../utils/numbers";
import { formatClock, parseTime } from "../utils/time";
import { forms, t } from "../i18n";
import { weekdayArrays } from "../utils/date";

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
 * The goal as it counts on `date`, or null when the goal is skipped that
 * day, or when the date is before the goal's start and no value was
 * logged (backfilled pre-start values count; empty pre-start days do not).
 * Target/schedule come from the revision effective on the date.
 */
export function goalOn(
  goal: Goal,
  date: string,
  skips?: GoalSkips,
  value?: GoalValue | null,
): Goal | null {
  if (isSkippedOn(skips, date, goal.id)) {
    return null;
  }
  if (
    goal.start !== null &&
    date < goal.start &&
    (value === undefined || value === null)
  ) {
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
  /** Points the chart can plot: a recorded time for the time check-off,
   * any recorded value otherwise. A time-of-day chart leaves 0 as a gap. */
  filled: number;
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
  /** Numeric totals behind the delta chips (see delta.ts). The average is
      null for a time check-off without a single recorded time: there is
      nothing to compare against, least of all against 00:00. */
  totalNumeric: number;
  averageNumeric: number | null;
}

/** Same-length window right before the chart window, for delta display. */
export interface ChartPrevious {
  completionPercent: number;
  totalNumeric: number;
  averageNumeric: number | null;
}

/** A calendar day inside a chart window, whether or not it is a plot point. */
export type CalendarDayState = "point" | "unplanned" | "preStart" | "skipped";

export interface CalendarDay {
  date: string;
  state: CalendarDayState;
  /** Present only when state is "point". */
  point?: DailyPoint;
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
  /** Every window date with its calendar state — the heatmap renders
   * from this, not from the sparse point list. */
  calendar: CalendarDay[];
  /** True when the calendar was capped to the most recent years. */
  calendarTruncated: boolean;
  /** The window right before this one; null for «всё время». */
  previous: ChartPrevious | null;
}

function numericGoalValue(goal: Goal, value: GoalValue | null): number {
  if (value === null) {
    return 0;
  }

  if (isTimeOfDayGoal(goal)) {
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
    isTimeOfDayGoal(goal) || (goal.type === "tracker" && goal.format === "enum");

  if (isTimeLike && aggregation === "sum") {
    return {
      aggregation: "avg",
      warning: t("stats.warningSumToAvg"),
    };
  }

  return { aggregation, warning: null };
}

function numericDisplay(
  goal: Goal,
  aggregation: ChartAggregation,
  numeric: number,
  filled: number,
): string {
  if (isTimeOfDayGoal(goal)) {
    // «Подряд» stays a count of days; a period without a recorded time
    // has no time to show.
    if (aggregation === "streak") {
      return `${numeric} ${plural(numeric, forms("plural.day"))}`;
    }
    return filled > 0 ? formatClock(numeric) : "—";
  }

  if (goal.type === "binary") {
    return aggregation === "avg"
      ? `${Math.round(numeric * 100)}%`
      : `${formatNumber(numeric)} ${plural(numeric, forms("plural.day"))}`;
  }

  return goal.unit
    ? `${formatNumber(numeric)} ${goal.unit}`
    : formatNumber(numeric);
}

function longestConsecutiveCompleted(points: DailyPoint[]): number {
  let longest = 0;
  let current = 0;
  let previousDate: string | null = null;

  for (const point of points) {
    // Points are adjacent in the array, not necessarily in the calendar:
    // pre-start backfill and schedule gaps must not glue runs together.
    const consecutive =
      previousDate !== null && diffInDays(previousDate, point.date) === 1;
    if (point.completed) {
      current = consecutive ? current + 1 : 1;
      longest = Math.max(longest, current);
    } else {
      current = 0;
    }
    previousDate = point.date;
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
    return weeklyStreak(goal, entries, today, skips);
  }

  let cursor = today;
  let guard = 0;

  const valueAt = (date: string): GoalValue | null =>
    entries.get(date)?.[goal.id] ?? null;

  // Unplanned, skipped and pre-start days neither extend nor break the
  // streak. The walk stops at the first valueless pre-start day so a
  // long-lived goal never burns the iteration guard on empty history.
  const skipUnplanned = (): void => {
    while (guard < 40_000) {
      if (
        goal.start !== null &&
        cursor < goal.start &&
        valueAt(cursor) === null
      ) {
        return;
      }
      const resolved = goalOn(goal, cursor, skips, valueAt(cursor));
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
  const resolvedToday = goalOn(goal, cursor, skips, valueAt(cursor));
  if (
    resolvedToday === null ||
    !goalIsCompleted(resolvedToday, valueAt(cursor))
  ) {
    cursor = addIsoDays(cursor, -1);
    skipUnplanned();
  }

  let count = 0;

  while (guard < 40_000) {
    const resolved = goalOn(goal, cursor, skips, valueAt(cursor));
    if (
      resolved === null ||
      !isGoalScheduledOn(resolved, cursor) ||
      !goalIsCompleted(resolved, valueAt(cursor))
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
  skips?: GoalSkips,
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
      const resolved = goalOn(
        goal,
        iso,
        skips,
        entries.get(iso)?.[goal.id] ?? null,
      );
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
    return `${weekdayArrays().shortMonths[month - 1]} ${year}`;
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
    // An invalid time («25:99») is a recorded value the chart cannot plot.
    const filled = isTimeOfDayGoal(goal)
      ? completed
      : bucketPoints.filter((point) => point.raw !== null).length;
    let numeric = 0;

    if (isTimeOfDayGoal(goal) && aggregation !== "streak" && filled > 0) {
      // Minutes of the day do not add up: the period is the mean (also for
      // a direct «сумма» call) or the latest of its recorded times.
      const recorded = bucketPoints.filter((point) => point.completed);
      numeric =
        aggregation === "max"
          ? Math.max(...recorded.map((point) => point.numeric))
          : recorded.reduce((sum, point) => sum + point.numeric, 0) / filled;
    } else if (aggregation === "sum") {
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
      filled,
      numeric,
      display: numericDisplay(goal, aggregation, numeric, filled),
    };
  }).filter((bucket): bucket is ChartBucket => bucket !== null);
}

/** Top of the Y axis for a time-of-day chart: the whole hour above the
    latest time, at least one hour so an empty chart keeps a scale, and
    never past the end of the day. */
export function timeAxisMax(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return 60;
  }
  return Math.min(1_440, Math.ceil(minutes / 60) * 60);
}

/** Mean time over the days with a recorded time — the «итог» line of the
    time check-off, where a sum of times of day would mean nothing.
    Null without a single recorded time. */
export function clockSummary(
  points: DailyPoint[],
): { average: number; days: number } | null {
  const recorded = points.filter((point) => point.completed);
  if (recorded.length === 0) {
    return null;
  }
  return {
    average: recorded.reduce((sum, point) => sum + point.numeric, 0) / recorded.length,
    days: recorded.length,
  };
}

function bestCompletedDay(
  goal: Goal,
  points: DailyPoint[],
): DailyPoint | null {
  const completed = points.filter((point) => point.completed);
  if (completed.length === 0) {
    return null;
  }

  if (isTimeOfDayGoal(goal)) {
    return completed.reduce((best, point) =>
      point.numeric < best.numeric ? point : best,
    );
  }

  return completed.reduce((best, point) =>
    point.numeric > best.numeric ? point : best,
  );
}

/** Numeric total behind the «итог» chip: completed days for binaries,
 * summed values for everything else. */
function totalOf(goal: Goal, daily: DailyPoint[]): number {
  if (goal.type === "binary") {
    return daily.filter((point) => point.completed).length;
  }
  return daily.reduce((sum, point) => sum + point.numeric, 0);
}

/** Numeric average behind the «среднее» chip, matching averageDisplay. For
    the time check-off it is null without a single recorded time. */
function averageOf(goal: Goal, daily: DailyPoint[]): number | null {
  if (isTimeOfDayGoal(goal)) {
    const completed = daily.filter((point) => point.completed);
    return completed.length === 0
      ? null
      : completed.reduce((sum, point) => sum + point.numeric, 0) / completed.length;
  }

  if (daily.length === 0) {
    return 0;
  }

  if (goal.type === "binary") {
    return daily.filter((point) => point.completed).length / daily.length;
  }

  const filled = daily.filter((point) => point.raw !== null);
  return filled.length > 0
    ? filled.reduce((sum, point) => sum + point.numeric, 0) / filled.length
    : 0;
}

/** Every window date with its calendar state; only planned days carry
 * points. Days before the goal's start count when a value was logged
 * (backfill), skipped days never do. */
function collectWindow(
  goal: Goal,
  dates: string[],
  entries: ReadonlyMap<string, GoalValues>,
  skips?: GoalSkips,
): CalendarDay[] {
  const calendar: CalendarDay[] = [];
  for (const date of dates) {
    const value = entries.get(date)?.[goal.id] ?? null;
    const resolved = goalOn(goal, date, skips, value);
    if (resolved === null) {
      calendar.push({
        date,
        state: isSkippedOn(skips, date, goal.id) ? "skipped" : "preStart",
      });
      continue;
    }
    if (!isGoalScheduledOn(resolved, date)) {
      calendar.push({ date, state: "unplanned" });
      continue;
    }
    calendar.push({ date, state: "point", point: toDailyPoint(resolved, date, value) });
  }
  return calendar;
}

/** The heatmap calendar is capped so «всё время» on an old vault stays
 * bounded; the UI notes the cutoff. */
const CALENDAR_MAX_DAYS = 1_096;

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

  const calendarAll = collectWindow(goal, dates, entries, skips);
  const calendarTruncated = calendarAll.length > CALENDAR_MAX_DAYS;
  const calendar = calendarTruncated
    ? calendarAll.slice(-CALENDAR_MAX_DAYS)
    : calendarAll;

  const daily = calendar.flatMap((day) => (day.point ? [day.point] : []));

  const buckets = makeBuckets(goal, daily, sanitized.aggregation);
  const hasData = daily.some((point) => point.raw !== null);
  const completedCount = daily.filter((point) => point.completed).length;
  const best = bestCompletedDay(goal, daily);

  const averageNumeric = averageOf(goal, daily);
  let averageDisplay = "—";

  if (daily.length > 0) {
    if (isTimeOfDayGoal(goal)) {
      // The mean exists only over days with a recorded time.
      averageDisplay =
        averageNumeric === null ? "—" : formatClock(averageNumeric);
    } else if (goal.type === "binary") {
      averageDisplay = `${Math.round(
        (completedCount / Math.max(1, daily.length)) * 100,
      )}%`;
    } else {
      averageDisplay = goal.unit
        ? `${formatNumber(averageNumeric ?? 0)} ${goal.unit}`
        : formatNumber(averageNumeric ?? 0);
    }
  }

  const totalNumeric = totalOf(goal, daily);
  let totalDisplay: string;

  if (goal.type === "binary") {
    totalDisplay = `${completedCount} ${plural(completedCount, forms("plural.day"))}`;
  } else {
    totalDisplay = goal.unit
      ? `${formatNumber(totalNumeric)} ${goal.unit}`
      : formatNumber(totalNumeric);
  }

  // The window right before this one, same length — null when there is
  // nothing to compare against («всё время», empty window).
  let previous: ChartPrevious | null = null;
  if (chart.period !== "all") {
    const windowStart = dates[0] ?? today;
    const previousDates = lastDays(
      addIsoDays(windowStart, -1),
      Math.max(1, dates.length),
    );
    const previousDaily = collectWindow(goal, previousDates, entries, skips)
      .flatMap((day) => (day.point ? [day.point] : []));

    if (previousDaily.length > 0) {
      previous = {
        completionPercent:
          (previousDaily.filter((point) => point.completed).length /
            previousDaily.length) *
          100,
        totalNumeric: totalOf(goal, previousDaily),
        averageNumeric: averageOf(goal, previousDaily),
      };
    }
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
      totalNumeric,
      averageNumeric,
    },
    hasData,
    warnings,
    windowStart: dates[0] ?? today,
    calendar,
    calendarTruncated,
    previous,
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
      // Unplanned, skipped and empty pre-start days are excluded from both
      // the numerator and the denominator — same rule as the day engine.
      // Pre-start days with logged values count.
      const resolved = goalOn(goal, date, skips, dayValues?.[goal.id] ?? null);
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
    return point.completed ? point.display : t("stats.heatmap.notCompleted");
  }

  return point.raw === null ? t("stats.heatmap.noData") : point.display;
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
      const resolved = goalOn(goal, date, skips, dayValues?.[goal.id] ?? null);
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
      label: t("stats.correlation.needMood"),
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
      label: t("stats.correlation.noVariation"),
    };
  }

  const correlation = covariance / Math.sqrt(varianceX * varianceY);
  const abs = Math.abs(correlation);
  const strength =
    abs >= 0.7
      ? t("stats.correlation.strong")
      : abs >= 0.4
        ? t("stats.correlation.notable")
        : abs >= 0.2
          ? t("stats.correlation.weak")
          : t("stats.correlation.faint");
  const direction = correlation > 0 ? t("stats.correlation.direct") : t("stats.correlation.inverse");

  return {
    points: n,
    correlation,
    label: t("stats.correlation.label", { strength, direction }),
  };
}
