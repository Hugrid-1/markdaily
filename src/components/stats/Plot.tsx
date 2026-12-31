import { useElementSize } from "../../hooks/useElementSize";
import { useMemo } from "react";
import type { Chart } from "../../types";
import {
  bucketValues,
  groupDates,
  smoothThree,
  type Group,
  type Series,
} from "../../stats/overview";
import { formatNumber } from "../../utils/numbers";
import { formatClock } from "../../utils/time";
import { formatShortDate } from "../../utils/date";
import { isTimeOfDayGoal } from "../../goals/normalize";
import { tr, type Selection } from "./shared";

export interface Layer {
  s: Series;
  color: string;
  hidden: boolean;
}
interface PlotProps {
  chart: Chart;
  view: Selection;
  layers: Layer[];
  by: Group;
  relative: boolean;
  pick: (date: string) => void;
  detail: boolean;
}

function marker(i: number, x: number, y: number, r: number, fill: string) {
  if (i === 1) return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} rx={1} fill={fill} />;
  if (i === 2)
    return (
      <path
        d={
          "M" +
          x +
          " " +
          (y - r - 1) +
          "l" +
          (r + 1) +
          " " +
          (r + 1) +
          " -" +
          (r + 1) +
          " " +
          (r + 1) +
          " -" +
          (r + 1) +
          " -" +
          (r + 1) +
          "Z"
        }
        fill={fill}
      />
    );
  return <circle cx={x} cy={y} r={r} fill={fill} />;
}

export function Plot({ chart, view, layers, by, relative, pick, detail }: PlotProps) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const { dates } = view.data;
  const width = Math.max(180, size.width);
  const height = detail ? (width > 640 ? 300 : 224) : chart.size === "2x2" ? 290 : 172;
  const groups = useMemo(() => groupDates(dates, by), [dates, by]);
  const single = layers.length === 1;
  const goal = layers[0]?.s.goal;
  const clock = goal && isTimeOfDayGoal(goal);
  const rating = layers.every((l) => l.s.goal.system);
  const target =
    single &&
    chart.showTarget !== false &&
    (goal?.type === "counter" || (goal?.type === "goal" && chart.type === "line"));
  const bars = chart.type === "bar";
  const rows = layers.map((layer) => ({
    ...layer,
    points: bucketValues(layer.s, groups, chart, relative),
  }));
  const all = rows.flatMap((r) =>
    r.points.flatMap((p) => [p.n, target ? p.target : null].filter((n): n is number => n !== null)),
  );
  const low =
    rating && !bars
      ? 1
      : clock && all.length
        ? Math.max(0, Math.min(...all) - 20)
        : Math.min(0, ...all);
  const high = rating ? 5 : relative ? 100 : Math.max(1, ...all) + (clock ? 20 : 0);
  const tick = (n: number) =>
    clock
      ? formatClock(Math.min(1439, Math.round(n)))
      : formatNumber(Math.round(n * 10) / 10) + (relative ? "%" : "");
  const left = clock
    ? 67
    : Math.max(34, Math.min(79, Math.max(tick(low).length, tick(high).length) * 7 + 10));
  const top = 18,
    base = height - 27;
  const unit = (width - left - 7) / groups.length;
  const x = (i: number) => left + (i + 0.5) * unit;
  const y = (n: number) => base - ((n - low) / (high - low)) * (base - top);
  const dateOf = (i: number) => dates[groups[i]?.[0] ?? 0] ?? view.data.start;
  const at = (coord: number) =>
    Math.max(0, Math.min(groups.length - 1, Math.floor((coord - left) / unit)));
  const focus = view.hover ?? view.selected;
  const index = focus ? dates.indexOf(focus) : -1;
  const selected = groups.findIndex((g) => g.includes(index));
  const axis = [
    ...new Set([
      0,
      ...Array.from({ length: Math.floor((width - left) / 115) }, (_, i) =>
        Math.round(((i + 1) * (groups.length - 1)) / (Math.floor((width - left) / 115) + 1)),
      ),
      groups.length - 1,
    ]),
  ];
  const zero = y(Math.max(low, 0));
  const path = (ns: (number | null)[], step = false) => {
    let d = "";
    ns.forEach((n, i) => {
      if (n === null) return;
      const start = i === 0 || ns[i - 1] === null;
      if (step) d += (start ? "M" : "L") + (x(i) - unit / 2) + " " + y(n) + "H" + (x(i) + unit / 2);
      else d += (start ? "M" : "L") + x(i) + " " + y(n);
    });
    return d;
  };
  const visible = rows.filter((layer) => !layer.hidden);
  const slot = Math.min(56, unit * 0.78) / Math.max(1, visible.length);
  return (
    <div ref={ref} className="md-plot">
      {/* Obsidian 1.9 expects an HTMLElement for hover labels. Keep all
          pointer and accessibility handling on this wrapper. */}
      <div
        className="md-plot-control"
        tabIndex={0}
        role="slider"
        aria-label={chart.title || goal?.name}
        aria-valuemin={1}
        aria-valuemax={dates.length}
        aria-valuenow={index < 0 ? dates.length : index + 1}
        aria-valuetext={focus ?? view.data.end}
        onMouseMove={(e) =>
          view.preview(dateOf(at(e.clientX - e.currentTarget.getBoundingClientRect().left)))
        }
        onMouseLeave={() => view.preview(null)}
        onClick={(e) => pick(dateOf(at(e.clientX - e.currentTarget.getBoundingClientRect().left)))}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            e.stopPropagation();
            const d =
              dates[(index < 0 ? dates.length - 1 : index) + (e.key === "ArrowLeft" ? -1 : 1)];
            if (d) view.select(d);
          } else if (e.key === "Enter") pick(focus ?? view.data.end);
        }}
      >
        <svg
          aria-hidden="true"
          viewBox={"0 0 " + width + " " + height}
          width="100%"
          height={height}
        >
          {Array.from({ length: 5 }, (_, i) => {
            const n = low + ((high - low) * i) / 4;
            return (
              <g key={i}>
                <line
                  x1={left}
                  x2={width - 6}
                  y1={y(n)}
                  y2={y(n)}
                  stroke="var(--background-modifier-border)"
                  strokeDasharray={i ? "3 4" : undefined}
                />
                <text x={left - 8} y={y(n) + 4} textAnchor="end">
                  {tick(n)}
                </text>
              </g>
            );
          })}
          {axis.map((i, j) => (
            <text
              key={i}
              x={j === 0 ? left : i === groups.length - 1 ? width - 5 : x(i)}
              y={height - 5}
              textAnchor={j === 0 ? "start" : i === groups.length - 1 ? "end" : "middle"}
            >
              {formatShortDate(dateOf(i))}
            </text>
          ))}
          {selected >= 0 && (
            <g>
              <rect
                x={x(selected) - unit / 2}
                width={unit}
                y={top - 6}
                height={base - top + 10}
                rx={4}
                fill="var(--djp-accent)"
                opacity=".1"
              />
              <path
                d={"M" + x(selected) + " " + (top - 5) + "V" + base}
                stroke="var(--text-muted)"
                strokeDasharray="3 3"
              />
            </g>
          )}
          {rows.map((row, j) => {
            if (row.hidden) return null;
            const values = row.points.map((p) => p.n);
            const smooth = chart.smooth && by === "day" && !bars;
            const nums = values.filter((v): v is number => v !== null);
            const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
            return (
              <g key={row.s.goal.id}>
                {!bars && (
                  <path
                    d={path(values)}
                    stroke={row.color}
                    strokeWidth={smooth ? 1.25 : 2.4}
                    opacity={smooth ? 0.5 : 1}
                    fill="none"
                    strokeLinejoin="round"
                  />
                )}
                {smooth && (
                  <path
                    d={path(smoothThree(values))}
                    stroke={row.color}
                    strokeWidth={2.7}
                    fill="none"
                    strokeLinejoin="round"
                  />
                )}
                {values.map((v, i) => {
                  if (v === null) return null;
                  const selectedPoint = selected === i;
                  const px = x(i) + (visible.indexOf(row) - (visible.length - 1) / 2) * slot;
                  const show =
                    selectedPoint ||
                    (chart.markers !== false && unit >= 7) ||
                    (values[i - 1] == null && values[i + 1] == null);
                  return (
                    <g key={i}>
                      {bars ? (
                        <rect
                          x={px - slot * 0.44}
                          width={Math.max(0.65, slot * 0.88)}
                          y={Math.min(y(v), zero) - Number(v === 0)}
                          height={Math.max(2, Math.abs(zero - y(v)))}
                          fill={row.color}
                          rx={Math.min(4, slot * 0.18)}
                          opacity={selectedPoint ? 1 : 0.8}
                        />
                      ) : (
                        show && marker(j, x(i), y(v), selectedPoint ? 5 : 3, row.color)
                      )}
                      {single &&
                        chart.showValues &&
                        (unit > tick(v).length * 7 + 4 || selectedPoint) && (
                          <text x={x(i)} y={y(v) - 8} textAnchor="middle">
                            {tick(v)}
                          </text>
                        )}
                    </g>
                  );
                })}
                {target && (
                  <path
                    d={path(
                      row.points.map((p) => p.target),
                      true,
                    )}
                    stroke="var(--text-muted)"
                    strokeWidth="1.5"
                    strokeDasharray="5 4"
                    fill="none"
                  />
                )}
                {single && chart.showMean && nums.length > 0 && (
                  <line
                    x1={left}
                    x2={width - 7}
                    y1={y(mean)}
                    y2={y(mean)}
                    stroke={row.color}
                    strokeDasharray="2 4"
                    strokeWidth="2"
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="md-legend md-sub">
        {target && <span>┄ {tr("Норма", "Target")}</span>}
        {chart.showMean && single && (
          <span>
            ··· {tr("Среднее", "Mean")}{" "}
            {(() => {
              const nums = rows[0]?.points.flatMap((p) => (p.n === null ? [] : [p.n])) ?? [];
              return nums.length ? tick(nums.reduce((a, b) => a + b, 0) / nums.length) : "—";
            })()}
          </span>
        )}
        {chart.smooth && by === "day" && !bars && (
          <span>∿ {tr("Среднее за 3 дня", "3-day average")}</span>
        )}
        {relative && (
          <span>
            {tr(
              "100 % — максимум каждой цели за период",
              "100% is each goal’s peak over the period",
            )}
          </span>
        )}
        {by !== "day" && (
          <span>
            {bars && !rating
              ? tr("Суммы", "Totals")
              : goal?.type === "goal"
                ? tr("Накоплено", "Progress")
                : tr("Средние", "Averages")}
          </span>
        )}
      </div>
      {detail && by !== "day" && (
        <div className="md-strip">
          {groups[
            groups.findIndex((g) => g.includes(dates.indexOf(view.selected ?? view.data.end)))
          ]?.map((i) => {
            const d = dates[i];
            return (
              d && (
                <button key={d} aria-pressed={d === view.selected} onClick={() => view.select(d)}>
                  {formatShortDate(d)}
                </button>
              )
            );
          })}
        </div>
      )}
    </div>
  );
}
