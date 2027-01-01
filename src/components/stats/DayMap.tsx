import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useElementSize } from "../../hooks/useElementSize";
import { dayState, completionStreak } from "../../stats/history";
import { groupDates, valueLabel } from "../../stats/overview";
import {
  formatLongDate,
  formatMonthYear,
  formatMediumDate,
  weekdayShort,
  parseIsoDate,
  formatShortDate,
  monthName,
  weekdayArrays,
} from "../../utils/date";
import { dayCompletion } from "../../goals/day-completion";
import { DayFlame } from "../day/DayFlame";
import {
  DateNav,
  dayStatus,
  pointText,
  tr,
  useSwipe,
  statusText,
  type State,
  type Selection,
} from "./shared";

function Mark({ state }: { state: State }) {
  if (state === "closed")
    return (
      <svg width="14" height="17" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">
        <path d="M8 19C.8 19-1 11.4 4 5.7c-.2 2.2.4 3.3 1.4 3.8C8.1 7.8 9 4.3 7.7.3 16 5.9 18.4 17.9 8 19Z" />
        <path
          d="M8 18.9c-3.2-.1-4.2-3.2-2-6.4l1.2 1.7q2-1.7 1.5-4.8c4.4 5.7 2.7 9.5-.7 9.5"
          fill="#ffe19c"
        />
      </svg>
    );
  return <span aria-hidden="true">{state === "open" ? "✎" : state === "error" ? "!" : "·"}</span>;
}

export function DayInfo({
  view,
  date,
  full = false,
  omit = [],
}: {
  view: Selection;
  date: string;
  full?: boolean;
  omit?: string[];
}) {
  const { data } = view;
  const day = data.history.get(date);
  const i = data.dates.indexOf(date);
  const state = dayState(data.history, date);
  const nearby = (dir: number) => {
    for (let k = i + dir; k >= 0 && k < data.dates.length; k += dir) {
      const iso = data.dates[k];
      if (iso && data.history.get(iso)) return iso;
    }
    return null;
  };
  const plan = day && dayCompletion(data.goals, { ...day, date });
  const run = state === "closed" ? completionStreak(data.history, date) : 0;
  return (
    <div className="md-day-info">
      <div className={"md-status is-" + state}>
        <Mark state={state} />
        {dayStatus(data, date)}
      </div>
      {run > 0 && <DayFlame compact days={run} />}
      {day && plan ? (
        <>
          <div className="md-facts">
            <span>
              {tr("Цели", "Goals")}
              <b>{plan.planned ? plan.completed + " / " + plan.planned : "—"}</b>
            </span>
            <span>
              {tr("Настроение", "Mood")}
              <b>{day.mood ? day.mood + " / 5" : "—"}</b>
            </span>
            <span>
              {tr("Энергия", "Energy")}
              <b>{day.energy ? day.energy + " / 5" : "—"}</b>
            </span>
          </div>
          {day.highlight && <blockquote>«{day.highlight}»</blockquote>}
          {full &&
            Array.from(data.series.values()).map(({ goal, points }) => {
              const p = points[i];
              if (!p || goal.system || goal.status !== "active" || omit.includes(goal.id))
                return null;
              return (
                <div key={goal.id} className="md-data-row">
                  <span>
                    {goal.icon} {goal.name}
                  </span>
                  <b>
                    {goal.type === "counter" && p.n !== null && p.target !== null
                      ? valueLabel({ ...goal, unit: "" }, p.n) + " / " + valueLabel(goal, p.target)
                      : pointText(p)}
                  </b>
                </div>
              );
            })}
          <div className="md-row">
            {!full && (
              <button onClick={() => view.inspect(date)}>{tr("Итоги дня", "Day summary")}</button>
            )}
            <button className="md-primary md-fill" onClick={() => view.openDay(date)}>
              {tr("Открыть день", "Open day")} ↗
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            {state === "error"
              ? tr(
                  "Не удалось прочитать свойства записи. Проверьте YAML в заметке.",
                  "Cannot read the note properties. Check the YAML in the note.",
                )
              : tr("За этот день нет заметки.", "No journal note for this date.")}
          </p>
          <div className="md-row">
            {[-1, 1].map((dir) => {
              const iso = nearby(dir);
              return (
                iso && (
                  <button key={dir} onClick={() => view.select(iso)}>
                    {dir < 0 ? "← " : ""}
                    {formatShortDate(iso)}
                    {dir > 0 ? " →" : ""}
                  </button>
                )
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

const weekday = (date: string) => ((parseIsoDate(date)?.getDay() ?? 0) + 6) % 7;
export function DayMap({ view }: { view: Selection }) {
  const { data, selected, hover, today } = view;
  const { ref, size } = useElementSize<HTMLDivElement>();
  const mobile = size.width < 640;
  const [filter, setFilter] = useState<State | null>(null);
  const { dates, history, counts } = data;
  const long = dates.length > 35;
  const dense = long && !mobile;
  const short = dates.length <= 14;
  const pageSize = mobile && long ? 7 : dates.length > 366 ? 4 : 0;
  const pages = useMemo(
    () => (pageSize ? Array.from(new Set(dates.map((d) => d.slice(0, pageSize)))) : [""]),
    [pageSize, dates],
  );
  const [anchor, setAnchor] = useState(selected ?? data.end);
  useEffect(() => {
    setAnchor(selected ?? data.end);
  }, [selected, data.end]);
  const page = pages.includes(anchor.slice(0, pageSize))
    ? anchor.slice(0, pageSize)
    : (pages[pages.length - 1] ?? "");
  const at = pages.indexOf(page);
  const step = (n: number) => {
    const key = pages[at + n];
    if (key) setAnchor(key + "-01");
  };
  const swipe = useSwipe(step);
  const visible = dates.filter((d) => d.startsWith(page));
  const filtered = filter ? dates.filter((d) => dayState(history, d) === filter) : dates;
  useEffect(() => {
    if (filter && selected && dayState(history, selected) !== filter) setFilter(null);
  }, [history, selected, filter]);
  const highlighted = hover ?? selected;
  function cell(d: string, style?: CSSProperties) {
    const state = dayState(history, d);
    const label = formatLongDate(d) + " · " + dayStatus(data, d);
    const muted = !!filter && filter !== state;
    return (
      <button
        key={d}
        data-date={d}
        className={
          "md-cell is-" +
          state +
          (highlighted === d ? " is-current" : "") +
          (d === today ? " is-today" : "") +
          (muted ? " is-muted" : "")
        }
        aria-label={label}
        aria-pressed={selected === d}
        title={label}
        style={style}
        disabled={muted}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") view.preview(d);
        }}
        onClick={() => (selected === d ? view.inspect(d) : view.select(d))}
        onKeyDown={(e) => {
          const n = (
            {
              ArrowLeft: dense ? -7 : -1,
              ArrowRight: dense ? 7 : 1,
              ArrowUp: dense ? -1 : -7,
              ArrowDown: dense ? 1 : 7,
            } as Record<string, number>
          )[e.key];
          if (!n) return;
          e.preventDefault();
          e.stopPropagation();
          const next = filtered[filtered.indexOf(d) + (filter ? Math.sign(n) : n)];
          if (next) {
            view.select(next);
            window.requestAnimationFrame(() =>
              ref.current?.querySelector<HTMLButtonElement>('[data-date="' + next + '"]')?.focus(),
            );
          }
        }}
      >
        {(!dense || dates.length <= 100) && <span>{Number(d.slice(-2))}</span>}
        {(!dense || state === "error") && <Mark state={state} />}
      </button>
    );
  }
  function weeks(days: string[]) {
    const columns = groupDates(days, "week");
    let prev = -8;
    return (
      <div
        key={days[0]}
        className={"md-weeks" + (dates.length > 100 ? " is-year" : "")}
        style={{ gridTemplateColumns: "22px repeat(" + columns.length + ",minmax(0,1fr))" }}
      >
        {columns.map((indices, i) => {
          const first = days[indices[0] ?? 0];
          if (!first || i - prev < 4 || (i && Number(first.slice(-2)) > 7)) return null;
          prev = i;
          return (
            <small key={first} style={{ gridColumn: i + 2, gridRow: 1 }}>
              {monthName(Number(first.slice(5, 7))).slice(0, 3)}
            </small>
          );
        })}
        {days.slice(0, 7).map((d) => (
          <small key={d} style={{ gridColumn: 1, gridRow: weekday(d) + 2 }}>
            {weekdayShort(d)}
          </small>
        ))}
        {columns.flatMap((indices, i) =>
          indices.map((j) => {
            const d = days[j];
            return d ? cell(d, { gridColumn: i + 2, gridRow: weekday(d) + 2 }) : null;
          }),
        )}
      </div>
    );
  }
  const middle = visible.findIndex((d) => d.slice(5, 7) === "07" && d.endsWith("-01"));
  const split = visible.length > 230 && size.width < 940;
  const cut = middle > 85 && middle < visible.length - 85 ? middle : Math.ceil(visible.length / 2);
  const first = visible[0] ?? data.start;
  return (
    <section className="md-panel md-map" ref={ref}>
      <div className="md-row">
        <div className="md-fill">
          <strong>{tr("Завершено дней", "Days closed")}</strong>
          <div className="md-quantity">
            {counts.closed}{" "}
            <small>
              {tr("из", "of")} {dates.length}
            </small>
          </div>
        </div>
        <span className="md-record">
          {tr("Лучшая серия", "Best streak")} <b>{data.best}</b>
        </span>
      </div>
      <div className={"md-calendar-layout" + (!dense && size.width > 750 ? " is-side" : "")}>
        <div className="md-calendar" {...swipe} onPointerLeave={() => view.preview(null)}>
          {pageSize > 0 && (
            <div className="md-row">
              <button
                aria-label={tr("Назад", "Previous")}
                disabled={at <= 0}
                onClick={() => step(-1)}
              >
                ‹
              </button>
              <strong className="md-fill">
                {pageSize === 7 ? formatMonthYear(+page.slice(0, 4), +page.slice(-2)) : page}
              </strong>
              <button
                aria-label={tr("Вперёд", "Next")}
                disabled={at >= pages.length - 1}
                onClick={() => step(1)}
              >
                ›
              </button>
            </div>
          )}
          {dense ? (
            split ? (
              [weeks(visible.slice(0, cut)), weeks(visible.slice(cut))]
            ) : (
              weeks(visible)
            )
          ) : (
            <div className="md-month">
              {Array.from({ length: 7 }, (_, i) => {
                return (
                  <small key={i}>
                    {weekdayArrays().weekdays[(i + (short ? weekday(first) : 0)) % 7]}
                  </small>
                );
              })}
              {visible.map((d, i) =>
                cell(d, i === 0 && !short ? { gridColumn: weekday(d) + 1 } : undefined),
              )}
            </div>
          )}
          <div className="md-legend">
            {(Object.keys(counts) as State[]).map((state) =>
              state === "error" && !counts.error ? null : (
                <button
                  key={state}
                  className={"md-status is-" + state}
                  disabled={!counts[state]}
                  aria-pressed={filter === state}
                  onClick={() => {
                    const next = filter === state ? null : state;
                    setFilter(next);
                    if (next && (!selected || dayState(history, selected) !== next))
                      view.select(dates.find((d) => dayState(history, d) === next) ?? null);
                  }}
                >
                  <Mark state={state} />
                  {statusText(state)} · {counts[state]}
                </button>
              ),
            )}
          </div>
        </div>
        <aside className="md-map-info">
          {selected ? (
            <>
              <DateNav
                clear
                view={view}
                date={selected}
                dates={filtered.includes(selected) ? filtered : dates}
              />
              {mobile ? (
                <button className="md-mobile-result" onClick={() => view.inspect(selected)}>
                  {formatMediumDate(selected)} · {dayStatus(data, selected)} ›
                </button>
              ) : (
                <DayInfo view={view} date={selected} />
              )}
            </>
          ) : (
            <div className="md-map-hint md-sub">
              <span aria-hidden={!!hover}>
                {tr(
                  "Выберите дату, чтобы посмотреть итоги дня на всех графиках.",
                  "Select a date to see the day across all charts.",
                )}
              </span>
              {hover && (
                <span className="md-map-preview">
                  {formatMediumDate(hover)} · {dayStatus(data, hover)}
                </span>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
