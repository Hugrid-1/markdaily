import type { ReactNode } from "react";
import type { Chart, Goal } from "../../types";
import type { ChartCalculationResult } from "../../stats/calculate";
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
    return "последние 7 дней";
  }
  if (chart.period === "month") {
    return "последние 30 дней";
  }
  if (chart.period === "year") {
    return "последние 365 дней";
  }
  if (chart.period === "all") {
    return "всё время";
  }

  const days = chart.periodDays ?? 30;
  return `последние ${days} ${plural(days, ["день", "дня", "дней"])}`;
}

function aggregationLabel(aggregation: Chart["aggregation"]): string {
  if (aggregation === "sum") {
    return "сумма";
  }
  if (aggregation === "avg") {
    return "среднее";
  }
  if (aggregation === "max") {
    return "максимум";
  }
  return "подряд";
}

function totalDeltaFormat(goal: Goal): (value: number) => string {
  return (value) =>
    goal.type === "binary"
      ? plural(Math.round(value), ["день", "дня", "дней"])
      : goal.unit
        ? `${formatNumber(value)} ${goal.unit}`
        : formatNumber(value);
}

function averageDeltaFormat(goal: Goal): (value: number) => string {
  return (value) =>
    goal.type === "binary"
      ? `${Math.round(value * 100)} п.п.`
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
    openDjpModal(store, "Удалить график?", (close) => (
      <div className="djp-confirm">
        <div className="djp-confirm__text">
          Значения целей и дневниковые заметки не будут удалены — исчезнет
          только описание этого графика.
        </div>

        <div className="djp-confirm__actions">
          <Button tone="ghost" onClick={close}>
            Отмена
          </Button>
          <Button
            tone="danger"
            onClick={() => {
              void store.deleteChart(chart.id).then(close);
            }}
          >
            Удалить график
          </Button>
        </div>
      </div>
    ));
  };

  const color = chart.color ?? goal?.color ?? "var(--djp-accent)";
  const title = chart.title || goal?.name || "График без цели";

  // The period window can be wider than the goal's life: days before the
  // goal's start are not chart points at all. Without this hint a short
  // plotted range reads like a broken period filter.
  const goalStartHint =
    goal?.start && result && goal.start > result.windowStart
      ? ` · цель с ${formatShortDate(goal.start)}`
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
          <IconButton label="Редактировать график" onClick={() => openChartEditor(store, chart)}>
            ✎
          </IconButton>
          <IconButton
            label="Удалить график"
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
          title="Цель не найдена"
          description="Отредактируйте график или восстановите нужную цель в конструкторе."
          action={<Button onClick={() => openChartEditor(store, chart)}>Открыть настройки</Button>}
        />
      ) : error ? (
        <div className="djp-chart-error">
          {error}
          <Button onClick={() => openChartEditor(store, chart)}>Изменить</Button>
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
                выполнено дней в периоде
              </div>
            </div>
          ) : null}
          </div>

          <div className="djp-summary-strip">
            <div className="djp-summary-metric">
              <span>🔥</span>
              <strong>{result.summary.currentStreak}</strong>
              <small>текущий стрик</small>
            </div>
            <div className="djp-summary-metric">
              <span>✓</span>
              <strong>
                {Math.round(result.summary.completionPercent)}%
              </strong>
              <small>выполнение</small>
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
              <small>итог</small>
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
              <small>среднее</small>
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
              <small>лучший день · {result.summary.bestDayLabel}</small>
            </div>
          </div>

          {!result.hasData ? (
            <StatusPill>В выбранном периоде ещё нет значений</StatusPill>
          ) : null}
        </>
      )}
    </section>
  );
}
