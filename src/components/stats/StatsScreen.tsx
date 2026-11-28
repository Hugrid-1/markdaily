import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { Platform } from "obsidian";
import type { ChartCalculationResult } from "../../stats/calculate";
import type { Chart, ChartLayout, DesktopRect, Goal } from "../../types";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { Button, Chip, EmptyState, IconButton } from "../ui/Primitives";
import { openChartEditor } from "./ChartEditor";
import { ChartCard } from "./ChartCard";
import { PeriodDigestCard } from "./PeriodDigestCard";
import { cn } from "../../utils/classnames";
import { errorMessage } from "../../utils/errors";
import { clamp, formatNumber, formatPercent } from "../../utils/numbers";
import { formatPercentDelta } from "../../stats/delta";
import { useSortable } from "../../hooks/useSortable";

import { t } from "../../i18n";
interface ChartCacheEntry {
  loading: boolean;
  error: string | null;
  result: ChartCalculationResult | null;
}

interface LayoutInteraction {
  chartId: string;
  pointerId: number;
  mode: "move" | "resize";
  startX: number;
  startY: number;
  original: DesktopRect;
  containerWidth: number;
}

function cloneLayout(layout: ChartLayout): ChartLayout {
  return {
    ...layout,
    desktop: { ...layout.desktop },
  };
}

function defaultLayouts(
  charts: Chart[],
  containerWidth: number,
): Record<string, ChartLayout> {
  const columns = containerWidth > 1_300 ? 3 : 2;
  const width = Math.min(440, Math.max(300, Math.floor(containerWidth / columns) - 34));
  // Heatmaps need vertical room: their cells are sized from the card area.
  const heights = charts.map((chart) => (chart.type === "heatmap" ? 400 : 292));

  const rowMax: number[] = [];
  for (let index = 0; index < charts.length; index += 1) {
    const row = Math.floor(index / columns);
    rowMax[row] = Math.max(rowMax[row] ?? 0, heights[index] ?? 292);
  }

  const rowTop: number[] = [];
  let cursor = 16;
  for (let row = 0; row < rowMax.length; row += 1) {
    rowTop[row] = cursor;
    cursor += (rowMax[row] ?? 292) + 20;
  }

  const map: Record<string, ChartLayout> = {};
  charts.forEach((chart, index) => {
    const row = Math.floor(index / columns);
    map[chart.id] = {
      chartId: chart.id,
      desktop: {
        x: 16 + (index % columns) * (width + 20),
        y: rowTop[row] ?? 16,
        width,
        height: heights[index] ?? 292,
      },
      mobileOrder: index,
    };
  });
  return map;
}

function clampRect(
  rect: DesktopRect,
  containerWidth: number,
): DesktopRect {
  const safeWidth = clamp(rect.width, 280, Math.max(280, containerWidth - 32));
  const safeHeight = clamp(rect.height, 180, 1_200);

  return {
    width: safeWidth,
    height: safeHeight,
    x: clamp(rect.x, 0, Math.max(0, containerWidth - safeWidth - 16)),
    y: clamp(rect.y, 0, 6_000),
  };
}

function canvasHeight(layouts: ChartLayout[]): number {
  return Math.max(
    360,
    ...layouts.map((layout) => layout.desktop.y + layout.desktop.height + 32),
  );
}

export function StatsScreen(): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const containerRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<LayoutInteraction | null>(null);
  const layoutRef = useRef<Record<string, ChartLayout>>({});
  const [containerWidth, setContainerWidth] = useState(960);
  const [layouts, setLayouts] = useState<Record<string, ChartLayout>>({});
  const [cache, setCache] = useState<Record<string, ChartCacheEntry>>({});
  const [overall, setOverall] = useState<{
    loading: boolean;
    perfectStreak: number;
    journalStreak: number;
    completionPercent: number;
    previousCompletionPercent: number | null;
  }>({
    loading: true,
    perfectStreak: 0,
    journalStreak: 0,
    completionPercent: 0,
    previousCompletionPercent: null,
  });
  const [wellbeing, setWellbeing] = useState<{
    points: number;
    correlation: number | null;
    label: string;
  }>({ points: 0, correlation: null, label: "" });
  const [activeChartId, setActiveChartId] = useState<string | null>(null);

  const goalById = useMemo(
    () => new Map(snapshot.goals.map((goal) => [goal.id, goal] as const)),
    [snapshot.goals],
  );

  const layoutById = useMemo(
    () =>
      new Map(
        snapshot.layouts.map((layout) => [layout.chartId, cloneLayout(layout)] as const),
      ),
    [snapshot.layouts],
  );

  const layoutKey = useMemo(
    () =>
      snapshot.layouts
        .map(
          (layout) =>
            `${layout.chartId}:${layout.desktop.x}:${layout.desktop.y}:${layout.desktop.width}:${layout.desktop.height}:${layout.mobileOrder}`,
        )
        .join("|"),
    [snapshot.layouts],
  );

  useEffect(() => {
    const next: Record<string, ChartLayout> = {};
    const defaults = defaultLayouts(snapshot.charts, containerWidth);

    snapshot.charts.forEach((chart) => {
      const existing = layoutById.get(chart.id);
      next[chart.id] = existing
        ? cloneLayout(existing)
        : defaults[chart.id] ?? {
            chartId: chart.id,
            desktop: { x: 16, y: 16, width: 300, height: 292 },
            mobileOrder: 0,
          };
    });

    layoutRef.current = next;
    setLayouts(next);
  }, [containerWidth, layoutById, layoutKey, snapshot.charts]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 960;
      setContainerWidth(width);

      const next: Record<string, ChartLayout> = {};
      for (const chart of snapshot.charts) {
        const layout = layoutRef.current[chart.id];
        if (!layout) {
          continue;
        }

        const clamped = clampRect(layout.desktop, width);
        next[chart.id] = {
          ...layout,
          desktop: clamped,
        };
      }

      layoutRef.current = next;
      setLayouts(next);
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [snapshot.charts]);

  useEffect(() => {
    let active = true;

    const load = async (): Promise<void> => {
      const charts = snapshot.charts;

      if (charts.length === 0) {
        setCache({});
        return;
      }

      setCache(
        Object.fromEntries(
          charts.map((chart) => [
            chart.id,
            { loading: true, error: null, result: null },
          ] as const),
        ),
      );

      const results = await Promise.all(
        charts.map(async (chart): Promise<[string, ChartCacheEntry]> => {
          try {
            const result = await store.calculateChart(chart);
            if (!result) {
              return [
                chart.id,
                {
                  loading: false,
                  error: t("stats.goalMissing", { id: chart.goalId }),
                  result: null,
                },
              ];
            }

            return [
              chart.id,
              { loading: false, error: null, result },
            ];
          } catch (error) {
            return [
              chart.id,
              { loading: false, error: errorMessage(error), result: null },
            ];
          }
        }),
      );

      if (active) {
        setCache(Object.fromEntries(results));
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [snapshot.charts, snapshot.statsVersion, store]);

  useEffect(() => {
    let active = true;

    setOverall((current) => ({ ...current, loading: true }));

    void store
      .overallSummary()
      .then((result) => {
        if (active) {
          setOverall({
            loading: false,
            perfectStreak: result.perfectStreak,
            journalStreak: result.journalStreak,
            completionPercent: result.completionPercent,
            previousCompletionPercent: result.previousCompletionPercent,
          });
        }
      })
      .catch((error) => {
        if (active) {
          setOverall({
            loading: false,
            perfectStreak: 0,
            journalStreak: 0,
            completionPercent: 0,
            previousCompletionPercent: null,
          });
          console.error(error);
        }
      });

    return () => {
      active = false;
    };
  }, [snapshot.goals, snapshot.statsVersion, store, snapshot.today]);

  useEffect(() => {
    let active = true;

    void store
      .wellbeingSummary()
      .then((result) => {
        if (active) {
          setWellbeing(result);
        }
      })
      .catch((error) => {
        if (active) {
          setWellbeing({ points: 0, correlation: null, label: "" });
          console.error(error);
        }
      });

    return () => {
      active = false;
    };
  }, [snapshot.goals, snapshot.statsVersion, store, snapshot.today]);

  const isCompact = Platform.isMobile || containerWidth < 640;

  const startDesktopInteraction = (
    event: ReactPointerEvent<HTMLButtonElement>,
    chartId: string,
    mode: LayoutInteraction["mode"],
  ): void => {
    const layout = layouts[chartId];
    if (!layout) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    interactionRef.current = {
      chartId,
      pointerId: event.pointerId,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      original: { ...layout.desktop },
      containerWidth,
    };
    setActiveChartId(chartId);
  };

  useEffect(() => {
    const handleMove = (event: PointerEvent): void => {
      const interaction = interactionRef.current;
      const layout = interaction
        ? layouts[interaction.chartId]
        : null;

      if (!interaction || !layout || event.pointerId !== interaction.pointerId) {
        return;
      }

      event.preventDefault();
      const dx = event.clientX - interaction.startX;
      const dy = event.clientY - interaction.startY;
      const next: DesktopRect =
        interaction.mode === "move"
          ? {
              ...interaction.original,
              x: interaction.original.x + dx,
              y: interaction.original.y + dy,
            }
          : {
              ...interaction.original,
              width: interaction.original.width + dx,
              height: interaction.original.height + dy,
            };

      const clamped = clampRect(next, interaction.containerWidth);
      const updated = { ...layout, desktop: clamped };
      layoutRef.current = { ...layoutRef.current, [interaction.chartId]: updated };
      setLayouts(layoutRef.current);
    };

    const finish = async (event: PointerEvent): Promise<void> => {
      const interaction = interactionRef.current;
      if (!interaction || event.pointerId !== interaction.pointerId) {
        return;
      }

      interactionRef.current = null;
      setActiveChartId(null);
      const layout = layoutRef.current[interaction.chartId];

      if (layout) {
        await store.saveDesktopLayout(
          interaction.chartId,
          layout.desktop,
        );
      }
    };

    const handlePointerUp = (event: PointerEvent): void => {
      void finish(event).catch((error) => {
        console.error(error);
      });
    };

    activeDocument.addEventListener("pointermove", handleMove, {
      passive: false,
    });
    activeDocument.addEventListener("pointerup", handlePointerUp);
    activeDocument.addEventListener("pointercancel", handlePointerUp);

    return () => {
      activeDocument.removeEventListener("pointermove", handleMove);
      activeDocument.removeEventListener("pointerup", handlePointerUp);
      activeDocument.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [layouts, store]);

  const autoArrange = useCallback(async (): Promise<void> => {
    const map = defaultLayouts(snapshot.charts, containerWidth);

    layoutRef.current = map;
    setLayouts(map);

    await store.saveDesktopLayouts(
      Object.fromEntries(
        Object.entries(map).map(
          ([chartId, layout]) => [chartId, layout.desktop] as const,
        ),
      ),
    );
  }, [containerWidth, snapshot.charts, store]);

  const mobileCharts = useMemo(() => {
    const order = new Map(
      snapshot.layouts.map(
        (layout) => [layout.chartId, layout.mobileOrder] as const,
      ),
    );

    return [...snapshot.charts].sort(
      (left, right) =>
        (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0),
    );
  }, [snapshot.charts, snapshot.layouts]);

  const reorderMobile = useCallback(
    async (from: number, to: number): Promise<void> => {
      const next = [...mobileCharts];
      const [moved] = next.splice(from, 1);

      if (!moved) {
        return;
      }

      next.splice(to, 0, moved);
      await store.saveMobileOrder(next.map((chart) => chart.id));
    },
    [mobileCharts, store],
  );

  const sortable = useSortable(
    mobileCharts,
    mobileCharts.map((chart) => chart.id).join(","),
    (from, to) => reorderMobile(from, to),
    isCompact,
  );

  const activeGoals = snapshot.goals.filter(
    (goal) => goal.status === "active" && !goal.system,
  );

  const periodDaysActive = (days: number): boolean =>
    snapshot.charts.length > 0 &&
    snapshot.charts.every(
      (chart) => chart.period === "custom" && chart.periodDays === days,
    );

  const periodAllActive =
    snapshot.charts.length > 0 &&
    snapshot.charts.every((chart) => chart.period === "all");

  const renderChart = (chart: Chart, goal: Goal | null): ReactNode => {
    const entry = cache[chart.id] ?? {
      loading: true,
      error: null,
      result: null,
    };

    return (
      <ChartCard
        chart={chart}
        goal={goal}
        loading={entry.loading}
        error={entry.error}
        result={entry.result}
      />
    );
  };

  if (snapshot.charts.length === 0) {
    return (
      <div className="djp-stats-screen" ref={containerRef}>
        <ScreenHeader title={t("stats.title")} />
        <EmptyState
          icon="📈"
          title={t("stats.emptyTitle")}
          description={t("stats.emptyHint")}
          action={
            <Button tone="primary" size="large" onClick={() => openChartEditor(store, null)}>
              {t("stats.createChart")}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="djp-stats-screen" ref={containerRef}>
      <ScreenHeader title={t("stats.title")} />
      <header className="djp-stats-header">
        <div>
          <div className="djp-screen-title">{t("stats.title")}</div>
          <div className="djp-screen-subtitle">
            {t("stats.subtitle", { count: formatNumber(snapshot.charts.length) })}
          </div>
        </div>

        <div className="djp-stats-toolbar">
          {!isCompact ? (
            <Button onClick={() => void autoArrange()}>{t("stats.autoArrange")}</Button>
          ) : null}

          {isCompact ? (
            <IconButton label={t("stats.createChart")} onClick={() => openChartEditor(store, null)}>
              ＋
            </IconButton>
          ) : (
            <Button tone="primary" size="large" onClick={() => openChartEditor(store, null)}>
              {t("stats.newChart")}
            </Button>
          )}
        </div>
      </header>

      <section className="djp-stats-period-toolbar" aria-label={t("stats.periodAria")}>
        {[7, 14, 30, 90, 365].map((days) => (
          <Chip
            key={days}
            active={periodDaysActive(days)}
            onClick={() => void store.setAllChartPeriods("custom", days)}
          >
            {t("stats.forDays", { days })}
          </Chip>
        ))}
        <Chip
          active={periodAllActive}
          onClick={() => void store.setAllChartPeriods("all", null)}
        >
          {t("stats.allTime")}
        </Chip>
      </section>

      <section className="djp-overall-summary" aria-label={t("stats.overallAria")}>
        <div className="djp-summary-card">
          <span>🔥</span>
          <strong>{overall.loading ? "…" : overall.perfectStreak}</strong>
          <small>{t("stats.perfectStreak")}</small>
        </div>
        <div className="djp-summary-card">
          <span>📝</span>
          <strong>{overall.loading ? "…" : overall.journalStreak}</strong>
          <small>{t("stats.journalStreak")}</small>
        </div>
        <div className="djp-summary-card">
          <span>✓</span>
          <strong>
            {overall.loading ? "…" : formatPercent(overall.completionPercent)}
          </strong>
          <small>{t("stats.completion30")}</small>
          {!overall.loading && overall.previousCompletionPercent !== null ? (
            <em
              className={cn(
                "djp-metric-delta",
                overall.completionPercent >= overall.previousCompletionPercent
                  ? "is-up"
                  : "is-down",
              )}
            >
              {formatPercentDelta(
                overall.completionPercent,
                overall.previousCompletionPercent,
              )}
            </em>
          ) : null}
        </div>
        <div className="djp-summary-card">
          <span>★</span>
          <strong>{activeGoals.length}</strong>
          <small>{t("stats.activeGoals")}</small>
        </div>
      </section>

      {wellbeing.correlation !== null ? (
        <div className="djp-wellbeing-card" aria-label={t("stats.wellbeingAria")}>
          <span aria-hidden="true">🪞</span>
          <div>
            <strong>
              {t("stats.wellbeingCard", { r: `${wellbeing.correlation >= 0 ? "+" : ""}${wellbeing.correlation.toFixed(2)}` })}
            </strong>
            <small>{wellbeing.label}</small>
          </div>
        </div>
      ) : null}

      <PeriodDigestCard />

      {isCompact ? (
        <div className="djp-dashboard-mobile" ref={sortable.containerRef}>
          {sortable.items.map((chart, index) => {
            const goal = goalById.get(chart.goalId) ?? null;

            return (
              <div
                key={chart.id}
                className={cn(
                  "djp-dashboard-mobile-item",
                  sortable.draggingIndex === index && "is-dragging",
                )}
                data-sort-index={index}
              >
                <div className="djp-dashboard-mobile-handle">
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={t("stats.moveChartAria", { name: index + 1 })}
                    onPointerDown={(event) => sortable.beginDrag(event, index)}
                  >
                    ⠿
                  </span>
                  <span>
                    {chart.title || goal?.name || chart.type}
                  </span>
                </div>
                {renderChart(chart, goal)}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="djp-dashboard-canvas"
          style={{ height: canvasHeight(Object.values(layouts)) }}
        >
          {snapshot.charts.map((chart) => {
            const layout = layouts[chart.id];
            const goal = goalById.get(chart.goalId) ?? null;

            if (!layout) {
              return null;
            }

            return (
              <div
                key={chart.id}
                id={`djp-chart-${chart.id}`}
                className={cn(
                  "djp-dashboard-card",
                  activeChartId === chart.id && "is-interacting",
                )}
                style={{
                  width: layout.desktop.width,
                  height: layout.desktop.height,
                  transform: `translate3d(${layout.desktop.x}px, ${layout.desktop.y}px, 0)`,
                }}
              >
                <div className="djp-dashboard-card__shell">
                <button
                  type="button"
                  className="djp-dashboard-drag-handle"
                  aria-label={t("stats.moveChartAria", { name: chart.title || chart.id })}
                  onPointerDown={(event) =>
                    startDesktopInteraction(event, chart.id, "move")
                  }
                >
                  {t("stats.dragHandle")}
                </button>

                <div className="djp-dashboard-card__content">
                  {renderChart(chart, goal)}
                </div>

                <button
                  type="button"
                  className="djp-dashboard-resize-handle"
                  aria-label={t("stats.resizeAria", { name: chart.title || chart.id })}
                  onPointerDown={(event) =>
                    startDesktopInteraction(event, chart.id, "resize")
                  }
                >
                  ◢
                </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        className="djp-stats-fab"
        aria-label={t("stats.createAria")}
        onClick={() => openChartEditor(store, null)}
      >
        ＋
      </button>
    </div>
  );
}
