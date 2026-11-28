import type {
  Chart,
  ChartAggregation,
  ChartLayout,
  ChartPeriod,
  ChartType,
  DesktopRect,
} from "../types";
import { compareLocale } from "../i18n";
import { createId } from "../utils/id";
import { clamp, hexColor, isFiniteNumber } from "../utils/numbers";

const TYPES = new Set<ChartType>(["heatmap", "line", "bar", "ring"]);
const PERIODS = new Set<ChartPeriod>([
  "week",
  "month",
  "year",
  "all",
  "custom",
]);
const AGGREGATIONS = new Set<ChartAggregation>([
  "sum",
  "avg",
  "max",
  "streak",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeText(value: unknown, fallback = "", max = 160): string {
  if (typeof value !== "string") {
    return fallback;
  }
  return value.trim().slice(0, max) || fallback;
}

function safeIso(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date().toISOString();
}

export function sanitizeDesktopRect(value: unknown, index = 0): DesktopRect {
  const record = isRecord(value) ? value : {};
  const columns = index % 2;
  const rows = Math.floor(index / 2);

  return {
    x: Math.round(clamp(isFiniteNumber(record.x) ? record.x : 16 + columns * 440, 0, 2_000)),
    y: Math.round(clamp(isFiniteNumber(record.y) ? record.y : 16 + rows * 320, 0, 8_000)),
    width: Math.round(clamp(isFiniteNumber(record.width) ? record.width : 416, 280, 1_200)),
    height: Math.round(clamp(isFiniteNumber(record.height) ? record.height : 292, 180, 1_200)),
  };
}

export function normalizeCharts(raw: unknown): Chart[] {
  const usedIds = new Set<string>();
  const charts: Chart[] = [];

  if (!Array.isArray(raw)) {
    return charts;
  }

  for (const value of raw) {
    if (!isRecord(value)) {
      continue;
    }

    const type = safeText(value.type, "line", 32) as ChartType;
    const aggregation = safeText(
      value.aggregation,
      "avg",
      32,
    ) as ChartAggregation;

    const requestedDays = value.periodDays ?? value.days;
    let period = safeText(value.period, "custom", 32) as ChartPeriod;
    if (!PERIODS.has(period)) {
      period = "custom";
    }

    const legacyDays =
      period === "week"
        ? 7
        : period === "month"
          ? 30
          : period === "year"
            ? 365
            : period === "all"
              ? 365
              : clamp(
                  isFiniteNumber(requestedDays)
                    ? requestedDays
                    : Number(requestedDays) || 30,
                  1,
                  3650,
                );

    if (
      period === "week" ||
      period === "month" ||
      period === "year" ||
      period === "custom"
    ) {
      period = "custom";
    }

    const normalizedDays =
      period === "all"
        ? null
        : clamp(
            isFiniteNumber(requestedDays)
              ? requestedDays
              : Number(requestedDays) || legacyDays,
            1,
            3650,
          );

    let id = safeText(value.id, "", 64);
    if (!id || usedIds.has(id)) {
      id = createId("chart");
    }
    while (usedIds.has(id)) {
      id = createId("chart");
    }
    usedIds.add(id);

    charts.push({
      id,
      goalId: safeText(value.goalId ?? value.goal, "", 80),
      title: safeText(value.title, "", 120),
      type: TYPES.has(type) ? type : "line",
      period,
      periodDays: normalizedDays,
      aggregation: AGGREGATIONS.has(aggregation) ? aggregation : "avg",
      color:
        typeof value.color === "string" && value.color.trim()
          ? hexColor(value.color, "")
          : null,
      createdAt: safeIso(value.createdAt ?? value.created),
      updatedAt: safeIso(value.updatedAt ?? value.updated),
    });
  }

  return charts;
}

export function defaultLayoutForCharts(charts: Chart[]): ChartLayout[] {
  return charts.map((chart, index) => ({
    chartId: chart.id,
    desktop: sanitizeDesktopRect({}, index),
    mobileOrder: index,
  }));
}

export function normalizeLayouts(
  raw: unknown,
  charts: Chart[],
): ChartLayout[] {
  const chartIds = new Set(charts.map((chart) => chart.id));
  const byChart = new Map<string, ChartLayout>();

  if (Array.isArray(raw)) {
    for (const value of raw) {
      if (!isRecord(value)) {
        continue;
      }

      const chartId = safeText(value.chartId ?? value.chart ?? value.id, "", 80);
      if (!chartIds.has(chartId)) {
        continue;
      }

      byChart.set(chartId, {
        chartId,
        desktop: sanitizeDesktopRect(value.desktop ?? value, 0),
        mobileOrder: isFiniteNumber(value.mobileOrder)
          ? Math.max(0, Math.round(value.mobileOrder))
          : byChart.size,
      });
    }
  }

  return charts.map((chart, index) => {
    const existing = byChart.get(chart.id);
    return (
      existing ?? {
        chartId: chart.id,
        desktop: sanitizeDesktopRect({}, index),
        mobileOrder: index,
      }
    );
  });
}

export function sortAndRenumberStats(
  charts: Chart[],
  layouts: ChartLayout[],
): { charts: Chart[]; layouts: ChartLayout[] } {
  const layoutByChart = new Map(
    layouts.map((layout) => [layout.chartId, layout] as const),
  );

  const ordered = [...charts].sort((left, right) => {
    const leftOrder = layoutByChart.get(left.id)?.mobileOrder ?? 0;
    const rightOrder = layoutByChart.get(right.id)?.mobileOrder ?? 0;

    return (
      leftOrder - rightOrder ||
      left.createdAt.localeCompare(right.createdAt) ||
      left.title.localeCompare(right.title, compareLocale())
    );
  });

  return {
    charts: ordered.map((chart) => ({ ...chart })),
    layouts: ordered.map((chart, index) => {
      const existing = layoutByChart.get(chart.id);
      return {
        chartId: chart.id,
        desktop: existing?.desktop ?? sanitizeDesktopRect({}, index),
        mobileOrder: index,
      };
    }),
  };
}

export function sortChartsByMobileLayout(
  charts: Chart[],
  layouts: ChartLayout[],
): Chart[] {
  const orderByChart = new Map(
    layouts.map((layout, index) => [
      layout.chartId,
      layout.mobileOrder || index,
    ] as const),
  );

  return [...charts].sort(
    (left, right) =>
      (orderByChart.get(left.id) ?? 0) - (orderByChart.get(right.id) ?? 0),
  );
}
