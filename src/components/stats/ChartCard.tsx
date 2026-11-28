import type { ReactNode } from "react";
import type { Chart, Goal } from "../../types";
import type { ChartCalculationResult } from "../../stats/calculate";
import { forms, t } from "../../i18n";
import { plural, formatShortDate } from "../../utils/date";
import { formatNumber } from "../../utils/numbers";
import { formatPercentDelta, formatValueDelta } from "../../stats/delta";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { Button, EmptyState, IconButton, Skeleton, StatusPill } from "../ui/Primitives";
import { ProgressRing } from "../ui/ProgressRing";
import { BarChart, Heatmap, LineChart } from "./ChartVisualizations";
import { openChartEditor } from "./ChartEditor";
import { openDjpModal } from "../ui/Modal";
import { cn } from "../../utils/classnames";

interface ChartCardProps {
  chart: Chart;
  goal: Goal | null;
  result: ChartCalculationResult | null;
  loading: boolean;
  error: string | null;
}

function MetricDelta({ value }: { value: string }): ReactNode {
  if (!value) {
    return null;
  }
  return (
    <em
      className={cn(
        "djp-metric-delta",
        value.startsWith("▲") && "is-up",
        value.startsWith("▼") && "is-down",
      )}
    >
      {value}
    </em>
  );
}

function periodLabel(chart: Chart): string {
  if (chart.period === "week") {
    return t("chartCard.period7");
  }
  if (chart.period === "month") {
    return t("chartCard.period30");
  }
  if (chart.period === "year") {
    return t("chartCard.period365");
  }
  if (chart.period === "all") {
    return t("chartCard.periodAll");
  }

  const days = chart.periodDays ?? 30;
  return t("chartCard.lastDays", { days, unit: plural(days, forms("plural.day")) });
}

function aggregationLabel(aggregation: Chart["aggregation"]): string {
  if (aggregation === "sum") {
    return t("chartCard.aggregation.sum");
  }
  if (aggregation === "avg") {
    return t("chartCard.aggregation.avg");
  }
  if (aggregation === "max") {
    return t("chartCard.aggregation.max");
  }
  return t("chartCard.aggregation.streak");
}

function totalDeltaFormat(goal: Goal): (value: number) => string {
  return (value) =>
    goal.type === "binary"
      ? plural(Math.round(value), forms("plural.day"))
      : goal.unit
        ? `${formatNumber(value)} ${goal.unit}`
        : formatNumber(value);
}

function averageDeltaFormat(goal: Goal): (value: number) => string {
  return (value) =>
    goal.type === "binary"
      ? t("chartCard.avgPointsUnit", { value: Math.round(value * 100) })
      : goal.unit
        ? `${formatNumber(value)} ${goal.unit}`
        : formatNumber(value);
}

export function ChartCard({
  chart,
  goal,
  result,
  loading,
  error,
}: ChartCardProps): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();

  const confirmDelete = (): void => {
    openDjpModal(store, t("chartCard.deleteTitle"), (close) => (
      <div className="djp-confirm">
        <div className="djp-confirm__text">
          {t("chartCard.deleteHint")}
        </div>

        <div className="djp-confirm__actions">
          <Button tone="ghost" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button
            tone="danger"
            onClick={() => {
              void store.deleteChart(chart.id).then(close);
            }}
          >
            {t("chartCard.deleteButton")}
          </Button>
        </div>
      </div>
    ));
  };

  const color = chart.color ?? goal?.color ?? "var(--djp-accent)";
  const title = chart.title || goal?.name || t("chartCard.untitled");

  // The period window can be wider than the goal's life: days before the
  // goal's start are not chart points at all. Without this hint a short
  // plotted range reads like a broken period filter.
  const goalStartHint =
    goal?.start && result && goal.start > result.windowStart
      ? t("chartCard.startHint", { date: formatShortDate(goal.start) })
      : "";

  return (
    <section className="djp-chart-card" aria-label={title}>
      <header className="djp-chart-card__header">
        <div className="djp-chart-card__identity">
          <span className="djp-chart-card__icon" aria-hidden="true">
            {goal?.icon ?? "⚠"}
          </span>
          <div>
            <div className="djp-chart-card__title">{title}</div>
            <div className="djp-chart-card__meta">
              {periodLabel(chart)} · {aggregationLabel(chart.aggregation)}
              {goalStartHint}
            </div>
          </div>
        </div>

        <div className="djp-chart-card__actions">
          <IconButton label={t("chartCard.editAria")} onClick={() => openChartEditor(store, chart)}>
            ✎
          </IconButton>
          <IconButton
            label={t("chartCard.deleteAria")}
            className="djp-icon-button--danger"
            onClick={confirmDelete}
          >
            🗑
          </IconButton>
        </div>
      </header>

      {result?.warnings.map((warning) => (
        <div key={warning} className="djp-chart-warning">
          {warning}
        </div>
      ))}

      {!goal ? (
        <EmptyState
          icon="⚠"
          title={t("chartCard.goalMissingTitle")}
          description={t("chartCard.goalMissingHint")}
          action={<Button onClick={() => openChartEditor(store, chart)}>{t("chartCard.openSettings")}</Button>}
        />
      ) : error ? (
        <div className="djp-chart-error">
          {error}
          <Button onClick={() => openChartEditor(store, chart)}>{t("chartCard.edit")}</Button>
        </div>
      ) : loading || !result ? (
        <Skeleton lines={5} />
      ) : (
        <>
          <div
            className={cn(
              "djp-chart-card__visual",
              chart.type === "heatmap" && "djp-chart-card__visual--heatmap",
            )}
          >
          {chart.type === "heatmap" ? (
            <Heatmap
              calendar={result.calendar}
              goal={goal}
              color={color}
              today={snapshot.today}
              truncated={result.calendarTruncated}
            />
          ) : null}

          {chart.type === "line" ? (
            <LineChart
              buckets={Array.isArray(result.buckets) ? result.buckets : []}
              color={color}
              target={goal.target}
            />
          ) : null}

          {chart.type === "bar" ? (
            <BarChart
              buckets={Array.isArray(result.buckets) ? result.buckets : []}
              color={color}
              target={goal.target}
            />
          ) : null}

          {chart.type === "ring" ? (
            <div className="djp-ring-panel">
              <ProgressRing
                size={132}
                segments={60}
                ratio={result.summary.completionPercent / 100}
                color={color}
                label={
                  <span className="djp-ring-value">
                    {Math.round(result.summary.completionPercent)}%
                  </span>
                }
              />
              <div className="djp-ring-sublabel">
                {t("chartCard.ringCaption")}
              </div>
            </div>
          ) : null}
          </div>

          <div className="djp-summary-strip">
            <div className="djp-summary-metric">
              <span>🔥</span>
              <strong>{result.summary.currentStreak}</strong>
              <small>{t("chartCard.metricStreak")}</small>
            </div>
            <div className="djp-summary-metric">
              <span>✓</span>
              <strong>
                {Math.round(result.summary.completionPercent)}%
              </strong>
              <small>{t("chartCard.metricCompletion")}</small>
              <MetricDelta
                value={formatPercentDelta(
                  result.summary.completionPercent,
                  result.previous?.completionPercent ?? null,
                )}
              />
            </div>
            <div className="djp-summary-metric">
              <span>∑</span>
              <strong>{result.summary.totalDisplay}</strong>
              <small>{t("chartCard.metricTotal")}</small>
              <MetricDelta
                value={formatValueDelta(
                  result.summary.totalNumeric,
                  result.previous?.totalNumeric ?? null,
                  totalDeltaFormat(goal),
                )}
              />
            </div>
            <div className="djp-summary-metric">
              <span>↑</span>
              <strong>{result.summary.averageDisplay}</strong>
              <small>{t("chartCard.metricAverage")}</small>
              <MetricDelta
                value={formatValueDelta(
                  result.summary.averageNumeric,
                  result.previous?.averageNumeric ?? null,
                  averageDeltaFormat(goal),
                )}
              />
            </div>
            <div className="djp-summary-metric">
              <span>★</span>
              <strong>{result.summary.bestValueDisplay}</strong>
              <small>{t("chartCard.metricBest", { date: result.summary.bestDayLabel })}</small>
            </div>
          </div>

          {!result.hasData ? (
            <StatusPill>{t("chartCard.noData")}</StatusPill>
          ) : null}
        </>
      )}
    </section>
  );
}
