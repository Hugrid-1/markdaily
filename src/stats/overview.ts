import type { Chart, ChartMetric, ChartType, Goal, GoalValues } from "../types";
import { isTimeOfDayGoal, goalValueDisplay } from "../goals/normalize";
import { resolveGoalOn } from "../goals/revisions";
import { isGoalScheduledOn, startOfIsoWeek } from "../goals/schedule";
import { addIsoDays, lastDays, inclusiveDateRange } from "../utils/date";
import { createId } from "../utils/id";
import { formatClock } from "../utils/time";
import { formatNumber } from "../utils/numbers";
import { toDailyPoint, wellbeingCorrelation } from "./calculate";
import { calendarStats, type History } from "./history";

export const periods = [7, 14, 30, 90, 365, 0];
export const category = (g: Goal) => g.type === "tracker" && g.format === "enum";
export const comparable = (g: Goal) =>
  g.type === "counter" || (g.type === "tracker" && !category(g));
export const unitOf = (g: Goal) =>
  g.system ? "/5" : g.format === "money" ? g.currency : g.format === "time" ? "min" : g.unit;
export const relativeScale = (goals: Goal[]) => new Set(goals.map(unitOf)).size > 1;
export function typesFor(g: Goal): ChartType[] {
  if (category(g)) return ["bar", "heatmap"];
  if (isTimeOfDayGoal(g)) return ["line", "heatmap"];
  if (g.type === "goal") return ["line", "bar", "ring"];
  if (g.type === "binary") return ["heatmap", "ring"];
  if (g.type === "counter") return ["bar", "line", "heatmap", "ring"];
  return g.system ? ["line", "bar", "heatmap"] : ["bar", "line", "heatmap"];
}

export function metricsFor(g: Goal, type: ChartType): ChartMetric[] {
  if (category(g)) return ["mode", "recorded"];
  if (isTimeOfDayGoal(g)) return ["avg", "min", "max", "recorded"];
  if (g.system) return ["avg", "max", "recorded"];
  if (g.type === "goal") return ["progress", "sum", "percent"];
  if (g.type === "binary" || type === "ring") return ["days", "percent", "streak"];
  if (g.type === "counter") return ["sum", "avg", "max", "days", "percent", "streak"];
  return ["sum", "avg", "max", "recorded"];
}

export function chartFor(g: Goal): Chart {
  const type = typesFor(g)[0] ?? "line";
  const now = new Date().toISOString();
  return {
    id: createId("chart"),
    goalId: g.id,
    title: "",
    type,
    color: null,
    period: "custom",
    periodDays: 30,
    aggregation: g.system || isTimeOfDayGoal(g) ? "avg" : "sum",
    metric: metricsFor(g, type)[0],
    createdAt: now,
    updatedAt: now,
  };
}

export function compatibleChart(chart: Chart, g: Goal): Chart {
  const types = typesFor(g);
  const type = types.includes(chart.type) ? chart.type : (types[0] ?? "line");
  const metrics = metricsFor(g, type);
  const metric = chart.metric ?? chart.aggregation;
  return { ...chart, type, metric: metrics.includes(metric) ? metric : metrics[0] };
}

export function valueLabel(goal: Goal, n: number | null) {
  if (n === null) return "—";
  if (isTimeOfDayGoal(goal)) return formatClock(Math.round(n));
  if (goal.system) return formatNumber(n) + " / 5";
  if (
    goal.type !== "binary" &&
    !category(goal) &&
    goal.format !== "time" &&
    goal.format !== "money"
  ) {
    return formatNumber(n) + (goal.unit ? " " + goal.unit : "");
  }
  return goalValueDisplay(goal, Math.round(n * 100) / 100);
}

function seriesFor(goal: Goal, dates: string[], history: History) {
  let total = 0,
    completed = 0,
    planned = 0,
    streak = 0,
    best = 0;
  if (goal.type === "goal") {
    for (const [date, day] of history) {
      const n = day?.goals[goal.id];
      if (date < (dates[0] ?? "") && typeof n === "number" && !day?.skips.includes(goal.id))
        total += n;
    }
  }
  const frequencies = new Map<string, string[]>();
  const values: number[] = [];
  const points = dates.map((date) => {
    const day = history.get(date);
    const raw = day?.goals[goal.id] ?? null;
    const resolved = resolveGoalOn(goal, date);
    const state =
      day === null
        ? "error"
        : day?.skips.includes(goal.id)
          ? "skipped"
          : goal.start && date < goal.start && raw === null
            ? "preStart"
            : !isGoalScheduledOn(resolved, date)
              ? "unplanned"
              : "point";
    const p = toDailyPoint(resolved, date, raw);
    const n =
      state !== "point" || raw === null || (isTimeOfDayGoal(goal) && !p.completed)
        ? null
        : p.numeric;
    if (state === "point") {
      planned++;
      if (p.completed) completed++;
      streak = p.completed ? streak + 1 : 0;
      best = Math.max(best, streak);
    } else if (state === "error") streak = 0;
    if (n !== null) {
      total += n;
      values.push(n);
      if (category(goal)) {
        const list = frequencies.get(p.display) ?? [];
        list.push(date);
        frequencies.set(p.display, list);
      }
    }
    return {
      ...p,
      display: n !== null && comparable(goal) ? valueLabel(goal, n) : p.display,
      state,
      n,
      total,
      target: resolved.target,
    };
  });
  const sum = values.reduce((a, b) => a + b, 0);
  const recorded = values.length;
  const sorted = Array.from(frequencies).sort((a, b) => b[1].length - a[1].length);
  const denominator = goal.type === "goal" ? goal.target : planned;
  const numerator = goal.type === "goal" ? total : completed;
  const metrics: Record<ChartMetric, number | null> = {
    sum: recorded ? sum : null,
    recorded,
    days: completed,
    progress: total,
    streak: best,
    avg: recorded ? sum / recorded : null,
    min: recorded ? Math.min(...values) : null,
    max: recorded ? Math.max(...values) : null,
    percent: denominator ? Math.round((100 * numerator) / denominator) : null,
    mode: sorted[0]?.[1].length ?? null,
  };
  const label = (key: ChartMetric) => {
    const n = metrics[key];
    if (n === null) return "—";
    if (key === "mode") return sorted[0]?.[0] ?? "—";
    if (key === "percent") return n + "%";
    if (key === "days") return completed + " / " + planned;
    if (key === "recorded" || key === "streak") return formatNumber(n);
    return valueLabel(goal, n);
  };
  return {
    goal,
    points,
    frequencies: sorted,
    metrics,
    label,
    completed,
    planned,
    numerator,
    denominator,
  };
}

export type Series = ReturnType<typeof seriesFor>;
export type Point = Series["points"][number];

function windowData(goals: Goal[], dates: string[], history: History) {
  const series = new Map(goals.map((goal) => [goal.id, seriesFor(goal, dates, history)]));
  const daily = Array.from(series.values()).filter(
    (s) => s.goal.status === "active" && !s.goal.system && s.goal.type !== "goal",
  );
  let planned = 0,
    completed = 0,
    perfect = 0;
  dates.forEach((_, index) => {
    let plan = 0,
      done = 0;
    for (const s of daily) {
      const p = s.points[index];
      if (p?.state === "point") {
        plan++;
        if (p.completed) done++;
      }
    }
    if (plan && plan === done) perfect++;
    planned += plan;
    completed += done;
  });
  return {
    dates,
    series,
    planned,
    completed,
    perfect,
    percent: planned ? Math.round((100 * completed) / planned) : null,
  };
}

export function buildOverview(goals: Goal[], history: History, end: string, days: number) {
  const entries = new Map<string, GoalValues>();
  const skips = new Map<string, string[]>();
  let first = end;
  for (const [date, day] of history) {
    if (date < first) first = date;
    if (day) {
      entries.set(date, day.goals);
      skips.set(date, day.skips);
    }
  }
  const dates = days ? lastDays(end, days) : inclusiveDateRange(first, end);
  const start = dates[0] ?? end;
  const previous =
    days && first < start
      ? windowData(goals, lastDays(addIsoDays(start, -1), days), history)
      : null;
  return {
    ...windowData(goals, dates, history),
    history,
    previous,
    start,
    end,
    goals,
    correlation: wellbeingCorrelation(entries, goals, dates, skips),
    ...calendarStats(history, dates),
  };
}
export type Overview = ReturnType<typeof buildOverview>;
export type Group = "day" | "week" | "month";

export function groupDates(dates: string[], by: Group) {
  const groups = new Map<string, number[]>();
  dates.forEach((date, i) => {
    const key = by === "day" ? date : by === "week" ? startOfIsoWeek(date) : date.slice(0, 7);
    const group = groups.get(key) ?? [];
    group.push(i);
    groups.set(key, group);
  });
  return Array.from(groups.values());
}

export function bucketValues(s: Series, groups: number[][], chart: Chart, relative: boolean) {
  const { goal, points, metrics } = s;
  const cumulative = goal.type === "goal" && chart.type === "line";
  const mean = chart.type === "line" || goal.system;
  const scale = relative ? 100 / (metrics.max || Math.abs(metrics.min ?? 0) || 1) : 1;
  return groups.map((indices) => {
    const last = points[indices[indices.length - 1] ?? -1];
    const values = indices.flatMap((i) => {
      const p = points[i];
      if (!p || p.state !== "point") return [];
      if (cumulative) return [p.total];
      return p.n === null ? [] : [p.n];
    });
    let n = values.length ? values.reduce((a, b) => a + b, 0) / (mean ? values.length : 1) : null;
    if (cumulative) n = values[values.length - 1] ?? null;
    const targets = indices.flatMap((i) => {
      const p = points[i];
      return p && p.state === "point" && p.target !== null ? [p.target] : [];
    });
    const target = targets.length
      ? cumulative
        ? (last?.target ?? null)
        : targets.reduce((a, b) => a + b, 0) / (mean ? targets.length : 1)
      : null;
    return { n: n === null ? null : n * scale, target };
  });
}

export function smoothThree(values: (number | null)[]) {
  return values.map((n, i) => {
    const a = values[i - 2],
      b = values[i - 1];
    return a == null || b == null || n === null ? null : (a + b + n) / 3;
  });
}
