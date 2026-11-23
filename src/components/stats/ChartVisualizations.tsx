import type { CSSProperties, ReactNode } from "react";
import type { Goal } from "../../types";
import {
  heatmapDisplay,
  heatmapIntensity,
  type ChartBucket,
  type DailyPoint,
} from "../../stats/calculate";
import { parseIsoDate } from "../../utils/date";
import { cn } from "../../utils/classnames";

interface HeatmapProps {
  points: DailyPoint[];
  goal: Goal;
  color: string;
}

export function Heatmap({ points, goal, color }: HeatmapProps): ReactNode {
  let maxValue = 1;

  for (const point of points) {
    if (Number.isFinite(point.numeric) && point.numeric > maxValue) {
      maxValue = point.numeric;
    }
  }

  const firstDate = points[0]?.date;
  const firstParsed = firstDate ? parseIsoDate(firstDate) : null;
  const leadingBlankCount = firstParsed ? (firstParsed.getDay() + 6) % 7 : 0;

  return (
    <div className="djp-heatmap-wrap">
      <div
        className="djp-heatmap"
        style={
          { "--djp-heat-color": color } as CSSProperties
        }
        role="img"
        aria-label={`Тепловая карта цели ${goal.name}`}
      >
        {Array.from({ length: leadingBlankCount }, (_, index) => (
          <span
            key={`blank-${index}`}
            className="djp-heatmap-cell is-blank"
            aria-hidden="true"
          />
        ))}
        {points.map((point) => {
          const rawIntensity = Number(heatmapIntensity(goal, point, maxValue));
          const intensity = Number.isFinite(rawIntensity)
            ? Math.min(1, Math.max(0, rawIntensity))
            : 0;

          return (
            <span
              key={point.date}
              className={cn(
                "djp-heatmap-cell",
                point.completed ? "is-complete" : "is-empty",
              )}
              title={`${point.date}: ${heatmapDisplay(goal, point)}`}
              style={
                {
                  "--heat-intensity": intensity,
                } as CSSProperties
              }
            />
          );
        })}
      </div>
    </div>
  );
}

interface SeriesProps {
  buckets: ChartBucket[];
  color: string;
  target: number | null;
}

export function LineChart({
  buckets,
  color,
  target,
}: SeriesProps): ReactNode {
  const values = buckets.map((bucket) => bucket.numeric);
  const max = Math.max(1, ...values, target ?? 0);
  const points = buckets.map((bucket, index) => {
    const x =
      buckets.length === 1
        ? 150
        : 12 + (index * 276) / (buckets.length - 1);
    const y = 112 - (bucket.numeric / max) * 92;
    return { x, y, bucket };
  });

  const path = points
    .map((point, index) =>
      index === 0 ? `M ${point.x} ${point.y}` : `L ${point.x} ${point.y}`,
    )
    .join(" ");

  const targetY = target === null ? null : 112 - (target / max) * 92;
  const labels =
    buckets.length <= 6
      ? buckets.map((bucket) => bucket.label)
      : [buckets[0]?.label, buckets.at(-1)?.label].filter(
          (label): label is string => Boolean(label),
        );

  return (
    <svg
      className="djp-svg-chart"
      viewBox="0 0 300 132"
      preserveAspectRatio="none"
      role="img"
      aria-label="Линейный график"
    >
      <line x1="12" y1="20" x2="288" y2="20" className="djp-chart-grid" />
      <line x1="12" y1="66" x2="288" y2="66" className="djp-chart-grid" />
      <line x1="12" y1="112" x2="288" y2="112" className="djp-chart-axis" />

      {targetY !== null ? (
        <line
          x1="12"
          y1={targetY}
          x2="288"
          y2={targetY}
          className="djp-chart-target"
        />
      ) : null}

      <path
        d={`${path} L ${points.at(-1)?.x ?? 12} 112 L ${points[0]?.x ?? 12} 112 Z`}
        fill={color}
        opacity="0.13"
        className="linepath"
      />

      <path
        d={path}
        stroke={color}
        strokeWidth="2.5"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="linepath"
      />

      {points.map((point, index) => (
        <circle
          key={point.bucket.key}
          cx={point.x}
          cy={point.y}
          r={points.length === 1 ? 5 : 3.5}
          fill={color}
          stroke="var(--djp-surface)"
          strokeWidth="2"
          style={
            {
              animationDelay: `${index * 12}ms`,
            } as CSSProperties
          }
        >
          <title>{`${point.bucket.label}: ${point.bucket.display}`}</title>
        </circle>
      ))}

      {labels.map((label, index) => (
        <text
          key={label}
          className="djp-chart-label"
          x={
            labels.length === 1
              ? 150
              : index === 0
                ? 12
                : 288
          }
          y="127"
          textAnchor={
            labels.length === 1
              ? "middle"
              : index === 0
                ? "start"
                : "end"
          }
        >
          {label}
        </text>
      ))}
    </svg>
  );
}

export function BarChart({
  buckets,
  color,
  target,
}: SeriesProps): ReactNode {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.numeric), target ?? 0);
  const gap = buckets.length > 18 ? 2 : 5;
  const totalGap = gap * (buckets.length + 1);
  const width = buckets.length > 0 ? Math.max(4, (288 - totalGap) / buckets.length) : 0;
  const targetY = target === null ? null : 112 - (target / max) * 92;

  return (
    <svg
      className="djp-svg-chart"
      viewBox="0 0 300 132"
      preserveAspectRatio="none"
      role="img"
      aria-label="Столбчатый график"
    >
      <line x1="12" y1="112" x2="288" y2="112" className="djp-chart-axis" />

      {targetY !== null ? (
        <line
          x1="12"
          y1={targetY}
          x2="288"
          y2={targetY}
          className="djp-chart-target"
        />
      ) : null}

      {buckets.map((bucket, index) => {
        const height = Math.max(2, (bucket.numeric / max) * 92);
        const x = 12 + gap + index * (width + gap);

        return (
          <g key={bucket.key}>
            <rect
              x={x}
              y={112 - height}
              width={width}
              height={height}
              rx={Math.min(4, width / 3)}
              fill={color}
              className="djp-bar"
              opacity={bucket.total === 0 ? 0.2 : 0.85}
              style={
                {
                  animationDelay: `${index * 12}ms`,
                } as CSSProperties
              }
            >
              <title>{`${bucket.label}: ${bucket.display}`}</title>
            </rect>
          </g>
        );
      })}

      {[buckets[0]?.label, buckets.at(-1)?.label].filter(Boolean).map((label) => (
        <text
          key={label}
          className="djp-chart-label"
          x={label === buckets[0]?.label ? 12 : 288}
          y="127"
          textAnchor={label === buckets[0]?.label ? "start" : "end"}
        >
          {label ?? ""}
        </text>
      ))}
    </svg>
  );
}
