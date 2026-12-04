import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { Goal } from "../../types";
import {
  heatmapDisplay,
  heatmapIntensity,
  timeAxisMax,
  type CalendarDay,
  type ChartBucket,
} from "../../stats/calculate";
import {
  computeHeatmapLayout,
  weekSpan,
} from "../../stats/heatmap-layout";
import { diffInDays, formatShortDate } from "../../utils/date";
import { formatClock } from "../../utils/time";
import { startOfIsoWeek } from "../../goals/schedule";
import { useElementSize } from "../../hooks/useElementSize";
import { cn } from "../../utils/classnames";

// Plot geometry shared by line and bar charts. The left gutter holds the
// Y-axis tick labels, so the drawing area starts at 36 instead of 12.
import { t } from "../../i18n";
const PLOT_LEFT = 36;
const PLOT_RIGHT = 292;
const PLOT_TOP = 20;
const PLOT_BOTTOM = 112;

function tickText(value: number): string {
  if (!Number.isFinite(value)) {
    return "—";
  }
  if (Math.abs(value) >= 100) {
    return String(Math.round(value));
  }
  return String(Math.round(value * 10) / 10);
}

function YAxisTicks({
  max,
  timeOfDay = false,
}: {
  max: number;
  timeOfDay?: boolean;
}): ReactNode {
  const half = max / 2;
  const text = (value: number): string =>
    timeOfDay ? formatClock(value) : tickText(value);
  return (
    <>
      <text className="djp-chart-y-label" x={4} y={PLOT_TOP + 3}>
        {text(max)}
      </text>
      <text className="djp-chart-y-label" x={4} y={(PLOT_TOP + PLOT_BOTTOM) / 2 + 3}>
        {text(half)}
      </text>
      <text className="djp-chart-y-label" x={4} y={PLOT_BOTTOM + 3}>
        {text(0)}
      </text>
    </>
  );
}

function labelX(
  index: number,
  count: number,
  xAt: (i: number) => number,
): number {
  if (count === 1) {
    return (PLOT_LEFT + PLOT_RIGHT) / 2;
  }
  return xAt(index);
}

function labelAnchor(index: number, count: number): "start" | "middle" | "end" {
  if (count === 1) {
    return "middle";
  }
  if (index === 0) {
    return "start";
  }
  if (index === count - 1) {
    return "end";
  }
  return "middle";
}

interface HeatmapProps {
  /** Every window date with its calendar state — not just plot points. */
  calendar: CalendarDay[];
  goal: Goal;
  color: string;
  today?: string;
  truncated?: boolean;
}

function captionFor(goal: Goal, day: CalendarDay): string {
  if (day.state === "skipped") {
    return t("heatmap.skipCaption", { date: formatShortDate(day.date) });
  }
  if (day.state === "preStart") {
    return t("heatmap.preStartCaption", { date: formatShortDate(day.date) });
  }
  if (day.state === "unplanned") {
    return t("heatmap.unplannedCaption", { date: formatShortDate(day.date) });
  }
  if (!day.point) {
    return formatShortDate(day.date);
  }
  return `${formatShortDate(day.date)} · ${heatmapDisplay(goal, day.point)}`;
}

export function Heatmap({
  calendar,
  goal,
  color,
  today,
  truncated = false,
}: HeatmapProps): ReactNode {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const [selected, setSelected] = useState<string | null>(null);

  let maxValue = 1;
  for (const day of calendar) {
    if (
      day.point &&
      Number.isFinite(day.point.numeric) &&
      day.point.numeric > maxValue
    ) {
      maxValue = day.point.numeric;
    }
  }

  const first = calendar[0]?.date ?? null;
  const last = calendar[calendar.length - 1]?.date ?? null;
  const layout =
    first !== null && last !== null && size.width > 0 && size.height > 0
      ? computeHeatmapLayout({
          weekCount: weekSpan(first, last),
          availableWidth: size.width,
          availableHeight: size.height,
        })
      : null;
  const weekStart = first !== null ? startOfIsoWeek(first) : null;

  const selectedDay =
    selected !== null
      ? calendar.find((day) => day.date === selected) ?? null
      : null;

  return (
    <div className="djp-heatmap-wrap" ref={ref}>
      {layout !== null && weekStart !== null ? (
        <div
          className="djp-heatmap"
          style={
            {
              "--djp-heat-color": color,
              "--djp-heat-cell": `${layout.cellSize}px`,
              "--djp-heat-gap": `${layout.gap}px`,
              gridTemplateColumns: `repeat(${layout.columns}, var(--djp-heat-cell))`,
              gridTemplateRows: `repeat(${layout.rows}, var(--djp-heat-cell))`,
            } as CSSProperties
          }
          role="group"
          aria-label={t("heatmap.aria", { name: goal.name })}
        >
          {calendar.map((day) => {
            // Pre-start slots stay empty: the gap keeps weekday alignment.
            if (day.state === "preStart") {
              return null;
            }

            const offset = diffInDays(weekStart, day.date);
            const weekIndex = Math.floor(offset / 7);
            const weekday = offset % 7;
            const position: CSSProperties =
              layout.orientation === "weeksAsColumns"
                ? { gridColumn: weekIndex + 1, gridRow: weekday + 1 }
                : { gridColumn: weekday + 1, gridRow: weekIndex + 1 };

            const point = day.point ?? null;
            const rawIntensity = point
              ? Number(heatmapIntensity(goal, point, maxValue))
              : 0;
            const intensity = Number.isFinite(rawIntensity)
              ? Math.min(1, Math.max(0, rawIntensity))
              : 0;
            const caption = captionFor(goal, day);

            return (
              <span
                key={day.date}
                role="button"
                tabIndex={0}
                aria-label={caption}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") {
                    return;
                  }
                  event.preventDefault();
                  setSelected(day.date);
                }}
                className={cn(
                  "djp-heatmap-cell",
                  day.state === "point"
                    ? point?.completed
                      ? "is-complete"
                      : "is-empty"
                    : `is-${day.state}`,
                  today === day.date && "is-today",
                  selected === day.date && "is-selected",
                )}
                title={caption}
                style={
                  {
                    ...position,
                    "--heat-intensity": intensity,
                  } as CSSProperties
                }
                onClick={() => setSelected(day.date)}
              />
            );
          })}
        </div>
      ) : null}

      {truncated ? (
        <div className="djp-heatmap-note">{t("heatmap.truncated")}</div>
      ) : null}

      {selectedDay ? (
        <div className="djp-heatmap-caption" role="status">
          {captionFor(goal, selectedDay)}
        </div>
      ) : null}
    </div>
  );
}

interface SeriesProps {
  buckets: ChartBucket[];
  color: string;
  target: number | null;
  /** The values are minutes from midnight (the time check-off): the axis
      ends on a whole hour and is labelled with times, and a period without
      a recorded time is a gap instead of a point at 00:00. */
  timeOfDay?: boolean;
}

/** Top of the Y scale: the widest value, or the whole hour above it for a
    time-of-day chart. */
function axisMax(values: number[], target: number | null, timeOfDay: boolean): number {
  const peak = Math.max(1, ...values, target ?? 0);
  return timeOfDay ? timeAxisMax(peak) : peak;
}

interface LabelItem {
  bucketIndex: number;
  label: string;
}

function buildLabels(buckets: ChartBucket[]): LabelItem[] {
  if (buckets.length <= 6) {
    return buckets.map((bucket, index) => ({
      bucketIndex: index,
      label: bucket.label,
    }));
  }
  const first = buckets[0];
  const last = buckets.at(-1);
  const items: LabelItem[] = [];
  if (first) {
    items.push({ bucketIndex: 0, label: first.label });
  }
  if (last && last.label !== first?.label) {
    items.push({ bucketIndex: buckets.length - 1, label: last.label });
  }
  return items;
}

export function LineChart({
  buckets,
  color,
  target,
  timeOfDay = false,
}: SeriesProps): ReactNode {
  const [selected, setSelected] = useState<number | null>(null);

  const max = axisMax(
    buckets.map((bucket) => bucket.numeric),
    target,
    timeOfDay,
  );

  const xAt = (index: number): number =>
    buckets.length === 1
      ? (PLOT_LEFT + PLOT_RIGHT) / 2
      : PLOT_LEFT + (index * (PLOT_RIGHT - PLOT_LEFT)) / (buckets.length - 1);

  const yAt = (value: number): number =>
    PLOT_BOTTOM - (value / max) * (PLOT_BOTTOM - PLOT_TOP);

  const points = buckets.map((bucket, index) => ({
    x: xAt(index),
    y: yAt(bucket.numeric),
    bucket,
    index,
  }));

  // One polyline per run of consecutive plotted points, each closing its
  // own area, so a gap is really empty and the fill does not bridge it.
  const segments: Array<{ line: string; area: string }> = [];
  let run: typeof points = [];
  const closeRun = (): void => {
    const first = run[0];
    const last = run[run.length - 1];
    if (first && last) {
      const line = run
        .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
        .join(" ");
      segments.push({
        line,
        area: `${line} L ${last.x} ${PLOT_BOTTOM} L ${first.x} ${PLOT_BOTTOM} Z`,
      });
    }
    run = [];
  };
  for (const point of points) {
    if (timeOfDay && point.bucket.filled === 0) {
      closeRun();
    } else {
      run.push(point);
    }
  }
  closeRun();

  // A gap gets no point: its «—» would sit on the zero line.
  const plotted = points.filter(
    (point) => !timeOfDay || point.bucket.filled > 0,
  );

  const targetY = target === null ? null : yAt(target);
  const labels = buildLabels(buckets);
  const selectedPoint =
    selected !== null ? points[selected] ?? null : null;

  return (
    <svg
      className="djp-svg-chart"
      viewBox="0 0 300 132"
      preserveAspectRatio="none"
      role="img"
      aria-label={t("chart.lineAria")}
    >
      <line
        x1={PLOT_LEFT}
        y1={PLOT_TOP}
        x2={PLOT_RIGHT}
        y2={PLOT_TOP}
        className="djp-chart-grid"
      />
      <line
        x1={PLOT_LEFT}
        y1={(PLOT_TOP + PLOT_BOTTOM) / 2}
        x2={PLOT_RIGHT}
        y2={(PLOT_TOP + PLOT_BOTTOM) / 2}
        className="djp-chart-grid"
      />
      <line
        x1={PLOT_LEFT}
        y1={PLOT_BOTTOM}
        x2={PLOT_RIGHT}
        y2={PLOT_BOTTOM}
        className="djp-chart-axis"
      />

      {targetY !== null ? (
        <line
          x1={PLOT_LEFT}
          y1={targetY}
          x2={PLOT_RIGHT}
          y2={targetY}
          className="djp-chart-target"
        />
      ) : null}

      <YAxisTicks max={max} timeOfDay={timeOfDay} />

      {segments.map((segment, index) => (
        <path
          key={`area-${index}`}
          d={segment.area}
          fill={color}
          opacity="0.13"
          className="djp-linepath"
        />
      ))}

      {segments.map((segment, index) => (
        <path
          key={`line-${index}`}
          d={segment.line}
          stroke={color}
          strokeWidth="2.5"
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="djp-linepath"
        />
      ))}

      {plotted.map((point) => {
        const isActive = selected === point.index;

        return (
          <circle
            key={point.bucket.key}
            cx={point.x}
            cy={point.y}
            r={isActive ? 5.5 : plotted.length === 1 ? 5 : 3.5}
            fill={color}
            stroke="var(--djp-surface)"
            strokeWidth="2"
            tabIndex={0}
            role="button"
            aria-label={`${point.bucket.label}: ${point.bucket.display}`}
            className="djp-chart-point"
            style={{
              animationDelay: `${point.index * 12}ms`,
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") {
                return;
              }
              event.preventDefault();
              setSelected((current) => (current === point.index ? null : point.index));
            }}
            onClick={() =>
              setSelected((current) => (current === point.index ? null : point.index))
            }
          >
            <title>{`${point.bucket.label}: ${point.bucket.display}`}</title>
          </circle>
        );
      })}

      {selectedPoint ? (
        <text
          className="djp-chart-value-label"
          x={Math.min(
            PLOT_RIGHT - 28,
            Math.max(PLOT_LEFT + 28, selectedPoint.x),
          )}
          y={Math.max(12, selectedPoint.y - 8)}
          textAnchor="middle"
        >
          {`${selectedPoint.bucket.label}: ${selectedPoint.bucket.display}`}
        </text>
      ) : null}

      {labels.map((item, itemIndex) => (
        <text
          key={`${item.bucketIndex}-${item.label}`}
          className="djp-chart-label"
          x={labelX(item.bucketIndex, labels.length, xAt)}
          y="127"
          textAnchor={labelAnchor(itemIndex, labels.length)}
        >
          {item.label}
        </text>
      ))}
    </svg>
  );
}

export function BarChart({
  buckets,
  color,
  target,
  timeOfDay = false,
}: SeriesProps): ReactNode {
  const [selected, setSelected] = useState<number | null>(null);

  const max = axisMax(
    buckets.map((bucket) => bucket.numeric),
    target,
    timeOfDay,
  );
  const gap = buckets.length > 18 ? 2 : 5;
  const plotWidth = PLOT_RIGHT - PLOT_LEFT;
  const totalGap = gap * (buckets.length + 1);
  const width = buckets.length > 0 ? Math.max(4, (plotWidth - totalGap) / buckets.length) : 0;
  const yAt = (value: number): number =>
    PLOT_BOTTOM - (value / max) * (PLOT_BOTTOM - PLOT_TOP);
  const targetY = target === null ? null : yAt(target);
  const labels = buildLabels(buckets);

  const centerXAt = (index: number): number =>
    PLOT_LEFT + gap + index * (width + gap) + width / 2;

  const selectedBucket = selected !== null ? buckets[selected] ?? null : null;

  return (
    <svg
      className="djp-svg-chart"
      viewBox="0 0 300 132"
      preserveAspectRatio="none"
      role="img"
      aria-label={t("chart.barAria")}
    >
      <line
        x1={PLOT_LEFT}
        y1={PLOT_BOTTOM}
        x2={PLOT_RIGHT}
        y2={PLOT_BOTTOM}
        className="djp-chart-axis"
      />

      {targetY !== null ? (
        <line
          x1={PLOT_LEFT}
          y1={targetY}
          x2={PLOT_RIGHT}
          y2={targetY}
          className="djp-chart-target"
        />
      ) : null}

      <YAxisTicks max={max} timeOfDay={timeOfDay} />

      {buckets.map((bucket, index) => {
        // A period without a recorded time has no bar, not a stub.
        if (timeOfDay && bucket.filled === 0) {
          return null;
        }
        const height = Math.max(2, (bucket.numeric / max) * (PLOT_BOTTOM - PLOT_TOP));
        const x = PLOT_LEFT + gap + index * (width + gap);
        const isActive = selected === index;

        return (
          <g key={bucket.key}>
            <rect
              x={x}
              y={PLOT_BOTTOM - height}
              width={width}
              height={height}
              rx={Math.min(4, width / 3)}
              fill={color}
              tabIndex={0}
              role="button"
              aria-label={`${bucket.label}: ${bucket.display}`}
              className="djp-bar djp-chart-point"
              opacity={isActive ? 1 : bucket.total === 0 ? 0.2 : 0.85}
              style={{
                animationDelay: `${index * 12}ms`,
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") {
                  return;
                }
                event.preventDefault();
                setSelected((current) => (current === index ? null : index));
              }}
              onClick={() =>
                setSelected((current) => (current === index ? null : index))
              }
            >
              <title>{`${bucket.label}: ${bucket.display}`}</title>
            </rect>
          </g>
        );
      })}

      {selectedBucket ? (
        <text
          className="djp-chart-value-label"
          x={Math.min(
            PLOT_RIGHT - 28,
            Math.max(PLOT_LEFT + 28, centerXAt(selected ?? 0)),
          )}
          y={Math.max(
            12,
            yAt(selectedBucket.numeric) - 8,
          )}
          textAnchor="middle"
        >
          {`${selectedBucket.label}: ${selectedBucket.display}`}
        </text>
      ) : null}

      {labels.map((item, itemIndex) => (
        <text
          key={`${item.bucketIndex}-${item.label}`}
          className="djp-chart-label"
          x={
            labels.length === 1
              ? (PLOT_LEFT + PLOT_RIGHT) / 2
              : itemIndex === 0
                ? PLOT_LEFT
                : itemIndex === labels.length - 1
                  ? PLOT_RIGHT
                  : centerXAt(item.bucketIndex)
          }
          y="127"
          textAnchor={
            labels.length === 1
              ? "middle"
              : itemIndex === 0
                ? "start"
                : itemIndex === labels.length - 1
                  ? "end"
                  : "middle"
          }
        >
          {item.label}
        </text>
      ))}
    </svg>
  );
}
