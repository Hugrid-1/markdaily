import { useEffect, useState } from "react";
import type { Chart, Goal } from "../../types";
import {
  category,
  compatibleChart,
  metricsFor,
  relativeScale,
  typesFor,
  valueLabel,
  type Group,
  type Series,
} from "../../stats/overview";
import { formatNumber } from "../../utils/numbers";
import { formatShortDate, parseIsoDate, weekdayArrays } from "../../utils/date";
import { isTimeOfDayGoal } from "../../goals/normalize";
import { ProgressRing } from "../ui/ProgressRing";
import { Plot, type Layer } from "./Plot";
import { DayInfo } from "./DayMap";
import { DateNav, metricName, pointText, tr, typeName, useSwipe, type Selection } from "./shared";

function GoalMap({
  s,
  view,
  pick,
  color,
  values,
}: {
  s: Series;
  view: Selection;
  pick: (date: string) => void;
  color: string;
  values?: boolean;
}) {
  const [at, setAt] = useState<string>();
  useEffect(() => {
    setAt(undefined);
  }, [view.selected]);
  const months = Array.from(new Set(view.data.dates.map((d) => d.slice(0, 7))));
  const target = view.selected?.slice(0, 7);
  const month = at && months.includes(at) ? at : (target ?? months[months.length - 1] ?? "");
  const i = months.indexOf(month);
  const paged = s.points.length > 42;
  const visible = s.points.filter((p) => !paged || p.date.startsWith(month));
  const offset = ((parseIsoDate(visible[0]?.date ?? "")?.getDay() ?? 0) + 6) % 7;
  const align = s.points.length > 14;
  return (
    <>
      {paged && (
        <div className="md-row">
          <button disabled={!i} onClick={() => setAt(months[i - 1])}>
            ‹
          </button>
          <small>{month}</small>
          <button disabled={i === months.length - 1} onClick={() => setAt(months[i + 1])}>
            ›
          </button>
        </div>
      )}
      <div className="md-goal-map" onMouseLeave={() => view.preview(null)}>
        {weekdayArrays().weekdays.map((_, i) => (
          <small key={i}>{weekdayArrays().weekdays[(i + (align ? 0 : offset)) % 7]}</small>
        ))}
        {visible.map((p, j) => {
          const info = pointText(p);
          const n = p.n;
          const intensity =
            n === null
              ? 0
              : s.goal.type === "binary" || s.goal.type === "counter"
                ? p.completed
                  ? 100
                  : 17
                : 18 + Math.max(0, n / (s.metrics.max || 1)) * 82;
          const symbol =
            p.state === "error"
              ? "!"
              : p.state === "skipped"
                ? "–"
                : p.state !== "point"
                  ? "·"
                  : p.raw === false
                    ? "×"
                    : p.raw === true
                      ? "✓"
                      : category(s.goal)
                        ? String(p.raw ?? "").slice(0, 2)
                        : n === null
                          ? ""
                          : formatNumber(n);
          return (
            <button
              key={p.date}
              title={formatShortDate(p.date) + " · " + info}
              aria-label={p.date + " " + info}
              className={
                "md-cell" +
                (p.date === (view.hover ?? view.selected) ? " is-current" : "") +
                (n === null ? " is-missing" : "")
              }
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") view.preview(p.date);
              }}
              onClick={() => pick(p.date)}
              style={{
                gridColumn: j === 0 && align ? offset + 1 : undefined,
                backgroundColor:
                  "color-mix(in srgb, " +
                  color +
                  " " +
                  Math.round(intensity * 0.65) +
                  "%, var(--background-primary))",
              }}
            >
              <span>{Number(p.date.slice(-2))}</span>
              {(values || s.goal.type === "binary" || category(s.goal) || p.state !== "point") && (
                <small>{symbol}</small>
              )}
            </button>
          );
        })}
      </div>
      <small className="md-sub">
        {tr(
          "× нет   /   – пропуск   /   · вне плана   /   пунктир без отметки",
          "× no · — skipped · · off plan · dashed if empty",
        )}
      </small>
    </>
  );
}

function Frequency({ series, view, color }: { series: Series; view: Selection; color: string }) {
  return (
    <div className="md-frequency">
      {series.frequencies.map(([name, dates]) => {
        const next = dates.find((d) => d > (view.selected ?? "")) ?? dates[0];
        return (
          <button key={name} onClick={() => next && view.select(next)}>
            <span>{name}</span>
            <progress
              style={{ accentColor: color }}
              value={dates.length}
              max={series.metrics.recorded ?? 1}
            />
            <b>{dates.length}</b>
          </button>
        );
      })}
    </div>
  );
}

export function chartName(c: Chart, view: Selection) {
  return (
    c.title ||
    [c, ...(c.compare ?? [])]
      .map(
        (item) =>
          view.data.series.get(item.goalId)?.goal.name ?? tr("Цель удалена", "Deleted goal"),
      )
      .join(" + ")
  );
}
const signed = (n: number) => (n > 0 ? "+" : "") + formatNumber(n);
const shapes = ["●", "■", "◆"];
export function ChartCard({
  chart: input,
  view,
  open,
  detail = false,
  preview = false,
  changeType,
  inspectGoal,
  muted = [],
  mute,
  jump,
}: {
  chart: Chart;
  view: Selection;
  open?: (date?: string) => void;
  detail?: boolean;
  preview?: boolean;
  changeType?: (chart: Chart) => void;
  inspectGoal?: (goal: Goal) => void;
  muted?: string[];
  mute?: (ids: string[]) => void;
  jump?: (date: string) => void;
}) {
  const { data } = view;
  const [granularity, setGranularity] = useState<Group>();
  const [hidden, setHidden] = useState<string[]>([]);
  const single = data.series.get(input.goalId);
  const selected = view.selected ?? data.end;
  const index = data.dates.indexOf(selected);
  const swipe = useSwipe((n) => {
    const d = data.dates[index + n];
    if (d) view.select(d);
  });
  if (!single)
    return (
      <div className="md-panel">
        {tr(
          "Источник недоступен. Выберите другую цель в настройках.",
          "Source unavailable. Choose a different goal in settings.",
        )}
      </div>
    );
  const { goal, metrics } = single;
  const chart = compatibleChart(input, goal);
  const excluded = mute ? muted : hidden;
  const layers: Layer[] = [chart, ...(chart.compare ?? [])].flatMap((item) => {
    const s = data.series.get(item.goalId);
    return s
      ? [{ s, color: item.color || s.goal.color, hidden: excluded.includes(s.goal.id) }]
      : [];
  });
  if (layers.every((l) => l.hidden) && layers[0]) layers[0].hidden = false;
  const multi = layers.length > 1;
  const relative = relativeScale(layers.map((l) => l.s.goal));
  const metric = chart.metric ?? "avg";
  const previous = data.previous?.series.get(goal.id)?.metrics[metric];
  const n = metrics[metric];
  const delta = previous == null || n === null || metric === "mode" ? null : n - previous;
  const color = chart.color || goal.color;
  const showAverage = multi && chart.showMean;
  const matrixClass = "md-matrix-row" + (showAverage ? " has-average" : "");
  const pick = (date: string) => {
    view.select(date);
    if (!detail && !preview && open) open(date);
  };
  const date = view.hover ?? view.selected ?? data.end;
  const pos = data.dates.indexOf(date);
  const point = single.points[pos];
  const plot = !category(goal) && (chart.type === "bar" || chart.type === "line");
  const options: Group[] =
    data.dates.length <= 14
      ? ["day"]
      : data.dates.length <= 100
        ? ["day", "week"]
        : ["week", "month"];
  const group: Group = multi
    ? "day"
    : granularity && options.includes(granularity)
      ? granularity
      : data.dates.length > 100
        ? "month"
        : data.dates.length > 40
          ? "week"
          : "day";
  const types = multi ? (["line", "bar"] as const) : typesFor(goal);
  const last = single.points[index];
  const closest = !metrics.recorded
    ? Array.from(data.history)
        .filter(
          ([d, day]) =>
            d <= view.today && day?.goals[goal.id] != null && (d < data.start || d > data.end),
        )
        .map(([d]) => d)
        .sort(
          (a, b) =>
            Math.abs(Date.parse(a) - Date.parse(data.end)) -
            Math.abs(Date.parse(b) - Date.parse(data.end)),
        )[0]
    : null;
  return (
    <article className={"md-card md-panel" + (detail ? " is-detail" : "")}>
      <div className="md-row">
        <button className="md-name md-fill" disabled={!open} onClick={() => open?.()}>
          {!multi && goal.icon + " "}
          {chartName(chart, view)}
        </button>
        {open && (
          <button className="md-more" onClick={() => open()}>
            {tr("Подробнее", "Details")} ↗
          </button>
        )}
      </div>
      {detail && (
        <div className="md-row">
          <div className="md-segments">
            {types.map((type) => (
              <button
                key={type}
                aria-pressed={type === chart.type}
                onClick={() => changeType?.(compatibleChart({ ...chart, type }, goal))}
              >
                {typeName(type, category(goal))}
              </button>
            ))}
          </div>
          {plot && !multi && options.length > 1 && (
            <div className="md-segments">
              {options.map((by) => (
                <button key={by} aria-pressed={group === by} onClick={() => setGranularity(by)}>
                  {by === "day"
                    ? tr("Дни", "Days")
                    : by === "week"
                      ? tr("Недели", "Weeks")
                      : tr("Месяцы", "Months")}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!multi ? (
        <div className="md-row md-results">
          {(detail
            ? Array.from(new Set([metric, ...metricsFor(goal, chart.type)])).slice(0, 4)
            : [metric]
          ).map((key) => (
            <div key={key}>
              <small>{metricName(key)}</small>
              <b>{single.label(key)}</b>
            </div>
          ))}
          {chart.showDelta !== false && delta !== null && (
            <span className="md-delta">
              {signed(delta)}
              {metric === "percent"
                ? tr(" п. п.", " pp")
                : isTimeOfDayGoal(goal) && metric !== "recorded"
                  ? tr(" мин", " min")
                  : ""}
            </span>
          )}
        </div>
      ) : (
        <div className="md-legend">
          {layers.map(({ s, color, hidden }, i) => (
            <button
              key={s.goal.id}
              aria-pressed={!hidden}
              className={hidden ? "is-off" : ""}
              disabled={!hidden && layers.filter((l) => !l.hidden).length === 1}
              onClick={() =>
                (mute ?? setHidden)(
                  hidden ? excluded.filter((id) => id !== s.goal.id) : [...excluded, s.goal.id],
                )
              }
            >
              <span style={{ color }}>{shapes[i]}</span> {s.goal.name}{" "}
              <b>{s.label(s.goal.system ? "avg" : "sum")}</b>
              {showAverage && !detail && <small>ø {s.label("avg")}</small>}
            </button>
          ))}
        </div>
      )}
      {!multi && !metrics.recorded && (
        <div className="md-sub">
          {goal.start && goal.start > data.end
            ? tr("Начало", "Start") + " · " + goal.start
            : tr("За этот период нет отметок", "No values for this period")}
          {closest && jump && (
            <button onClick={() => jump(closest)}>
              {tr("К отметке", "Go to value")} · {closest}
            </button>
          )}
        </div>
      )}
      {plot && (
        <Plot
          chart={chart}
          layers={layers}
          view={view}
          by={group}
          pick={pick}
          relative={relative}
          detail={detail}
        />
      )}
      {category(goal) && chart.type === "bar" && (
        <Frequency series={single} view={view} color={color} />
      )}
      {chart.type === "ring" && (
        <div className="md-ring" onClick={() => open?.()}>
          <ProgressRing
            color={color}
            size={142}
            segments={56}
            ratio={(metrics.percent ?? 0) / 100}
            label={single.label("percent")}
          />
          <b>
            {formatNumber(single.numerator)} / {single.denominator ?? "—"}
          </b>
        </div>
      )}
      {(chart.type === "heatmap" ||
        (detail && (category(goal) || (chart.type === "ring" && goal.type !== "goal")))) && (
        <GoalMap view={view} s={single} color={color} pick={pick} values={chart.showValues} />
      )}
      {goal.type === "goal" && detail && (
        <div className="md-row">
          <span>
            {tr("Осталось", "Remaining")} ·{" "}
            {goal.target ? valueLabel(goal, Math.max(0, goal.target - single.numerator)) : "—"}
          </span>
          {goal.deadline && (
            <span>
              {tr("Срок", "Due")} · {goal.deadline}
            </span>
          )}
          <span>{goal.milestones.find((m) => m.target > single.numerator)?.label}</span>
        </div>
      )}
      <div className="md-readout">
        <span>
          {detail && multi && !view.hover ? tr("Максимумы", "Peaks") : formatShortDate(date)}
        </span>
        {multi
          ? layers.map(({ s, color }, i) => {
              const p = s.points[pos];
              return (
                <b key={s.goal.id}>
                  <span style={{ color }}>{shapes[i]}</span>{" "}
                  {detail && !view.hover
                    ? s.label("max")
                    : p && p.n !== null
                      ? valueLabel(s.goal, p.n)
                      : "—"}
                </b>
              );
            })
          : point && (
              <b>
                {pointText(point)}
                {goal.type === "counter" && point.target !== null && point.n !== null
                  ? " / " + formatNumber(point.target)
                  : ""}
              </b>
            )}
      </div>
      {detail && (
        <div className="md-detail-day" {...swipe}>
          <DateNav view={view} date={selected} />
          <div className="md-matrix">
            {multi && (
              <div className={matrixClass + " md-sub"}>
                <span>{tr("Цель", "Goal")}</span>
                <span>{tr("Значение", "Value")}</span>
                <span>Δ</span>
                <span>% {tr("макс.", "peak")}</span>
                {showAverage && <span>{tr("Среднее", "Mean")}</span>}
              </div>
            )}
            {layers.map(({ s, color }, j) => {
              const p = s.points[index],
                prev = s.points[index - 1];
              if (!p) return null;
              return (
                <div key={s.goal.id} className={matrixClass + (!multi ? " is-single" : "")}>
                  {multi ? (
                    <button onClick={() => inspectGoal?.(s.goal)}>
                      <span style={{ color }}>{shapes[j]}</span> {s.goal.name} ›
                    </button>
                  ) : (
                    <span>{s.goal.name}</span>
                  )}
                  <b>{p.n !== null && s.goal.system ? valueLabel(s.goal, p.n) : pointText(p)}</b>
                  {multi && (
                    <>
                      <span>{p.n !== null && prev?.n != null ? signed(p.n - prev.n) : "—"}</span>
                      <span>
                        {p.n !== null && s.metrics.max !== null
                          ? (s.metrics.max ? Math.round((100 * p.n) / s.metrics.max) : 0) + "%"
                          : "—"}
                      </span>
                      {showAverage && <span>{s.label("avg")}</span>}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {layers.map(({ s }) => {
            const p = s.points[index];
            return (
              s.goal.type === "counter" &&
              p?.target != null &&
              p.n !== null && (
                <small key={s.goal.id}>
                  {s.goal.name} · {p.n} / {valueLabel(s.goal, p.target)} {p.completed ? "✓" : ""}
                </small>
              )
            );
          })}
          {last && goal.type === "goal" && (
            <b>
              {tr("Накоплено", "Total")} · {valueLabel(goal, last.total)}
            </b>
          )}
          <DayInfo view={view} date={selected} full omit={layers.map((l) => l.s.goal.id)} />
        </div>
      )}
    </article>
  );
}
