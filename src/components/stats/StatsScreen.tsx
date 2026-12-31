import { requireApiVersion } from "obsidian";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Chart, Goal } from "../../types";
import { t } from "../../i18n";
import { addIsoDays, formatLongDate } from "../../utils/date";
import { errorMessage } from "../../utils/errors";
import type { History } from "../../stats/history";
import { buildOverview, chartFor, periods } from "../../stats/overview";
import { useAppSnapshot, useDjpContext, useNav } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { BoardEditor } from "./BoardEditor";
import { DayInfo, DayMap } from "./DayMap";
import { ChartCard, chartName } from "./ChartCard";
import { PeriodDigestCard } from "./PeriodDigestCard";
import { rangeLabel, typeName, Sheet, tr, useSwipe, DateNav, type Selection } from "./shared";

interface Session {
  days: number;
  end: string | null;
  selected: string | null;
  detail: Chart | null;
  from: Chart | null;
  collapsed: boolean;
  scroll: number;
  overviewScroll: number;
  origin?: string;
  last: Record<string, string>;
  muted: Record<string, string[]>;
}

const sessions = new WeakMap<object, Session>();
const pref = "markdaily-1.1-period";
function initial(saved: unknown): Session {
  return {
    days: typeof saved === "number" && periods.includes(saved) ? saved : 30,
    end: null,
    selected: null,
    detail: null,
    from: null,
    collapsed: false,
    scroll: 0,
    overviewScroll: 0,
    last: {},
    muted: {},
  };
}

export function StatsScreen() {
  const { app, store, leaf } = useDjpContext();
  const key = leaf ?? store;
  const { charts, statsVersion, today, goals } = useAppSnapshot();
  const nav = useNav();
  const root = useRef<HTMLDivElement>(null);
  const [state, record] = useState<Session>(
    () =>
      sessions.get(key) ??
      initial(requireApiVersion("1.8.7") ? (app.loadLocalStorage(pref) as unknown) : undefined),
  );
  const patch = (next: Partial<Session>) => record((s) => ({ ...s, ...next }));
  const { days, detail, selected, from } = state;
  const [history, setHistory] = useState<History>();
  const [error, report] = useState("");
  const [hover, preview] = useState<string | null>(null);
  const [sheet, show] = useState(false);
  const [picker, pickPeriod] = useState(false);
  const [draft, setDraft] = useState<Chart[] | null>(null);
  const [add, create] = useState(false);
  const [busy, lock] = useState(false);
  const [undo, revert] = useState<Chart | null>(null);
  const savedBase = useRef("");
  const end = days && state.end && state.end < today ? state.end : today;
  useEffect(() => {
    let active = true;
    void store
      .statisticsDays()
      .then((days) => {
        if (active) setHistory(days);
      })
      .catch((e) => {
        if (active) report(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [store, statsVersion]);
  const data = useMemo(
    () => buildOverview(goals, history ?? new Map(), end, days),
    [history, goals, end, days],
  );
  const getScroll = () => root.current?.closest<HTMLElement>(".view-content") ?? root.current;
  const ready = !!history;
  const restore = useRef(true);
  useLayoutEffect(() => {
    if (!ready || !restore.current) return;
    restore.current = false;
    const el = getScroll();
    if (el) el.scrollTop = state.scroll;
    if (!detail && state.origin)
      Array.from(root.current?.querySelectorAll<HTMLElement>("[data-goal],[data-card]") ?? [])
        .find((el) => (el.dataset.goal ?? el.dataset.card) === state.origin)
        ?.focus({ preventScroll: true });
  }, [ready, state.scroll, state.origin, detail, draft]);
  useEffect(() => {
    sessions.set(key, state);
  }, [key, state]);
  const select = (date: string | null) => {
    preview(null);
    patch({ selected: date });
  };
  const view: Selection = {
    data,
    today,
    selected,
    hover,
    select,
    preview,
    inspect: (date) => {
      select(date);
      show(true);
    },
    openDay: (date) => {
      if (!history?.get(date) && !(date === today && history?.size === 0)) return;
      sessions.set(key, { ...state, selected: date, scroll: getScroll()?.scrollTop ?? 0 });
      void nav.open({ screen: "day", selectedDate: date });
    },
  };
  const stepDay = (n: number) => {
    const next = data.dates[data.dates.indexOf(selected ?? end) + n];
    if (next) select(next);
  };
  const swipe = useSwipe(stepDay);
  const range = (length: number, last: string, pin?: string) => {
    if (requireApiVersion("1.8.7")) app.saveLocalStorage(pref, length);
    const within =
      selected && selected <= last && (!length || selected >= addIsoDays(last, 1 - length));
    patch({
      days: length,
      end: last === today ? null : last,
      selected: pin ?? (within ? selected : detail ? last : null),
    });
    preview(null);
  };
  const startEdit = (add: boolean) => {
    savedBase.current = JSON.stringify(charts);
    setDraft(charts);
    create(add);
    revert(null);
    report("");
    preview(null);
  };
  const save = async (next: Chart[], after: () => void) => {
    if (busy) return;
    if (draft && savedBase.current !== JSON.stringify(store.getSnapshot().charts)) {
      report(
        tr(
          "Список изменён извне. Отмените черновик и повторите правки.",
          "Charts changed externally. Cancel this draft and reapply changes.",
        ),
      );
      return;
    }
    lock(true);
    report("");
    try {
      await store.saveChartBoard(next);
      after();
    } catch (e) {
      report(errorMessage(e));
    } finally {
      lock(false);
    }
  };
  const open = (c: Chart, date?: string, origin?: string) => {
    const from = detail?.compare?.length && origin ? detail : null;
    const overviewScroll = detail ? state.overviewScroll : (getScroll()?.scrollTop ?? 0);
    restore.current = true;
    patch({
      detail: c,
      from,
      origin: detail ? state.origin : (origin ?? c.id),
      overviewScroll,
      scroll: 0,
      selected: date ?? selected ?? end,
      last: { ...state.last, [c.goalId]: c.id },
    });
    preview(null);
    revert(null);
  };
  const inspectGoal = (g: Goal) => {
    const own = charts.filter((c) => c.goalId === g.id && !c.compare?.length);
    const visible = own.filter((c) => !c.hidden);
    open(
      visible.find((c) => c.id === state.last[g.id]) ?? visible[0] ?? own[0] ?? chartFor(g),
      undefined,
      g.id,
    );
  };
  const back = () => {
    restore.current = true;
    patch({ detail: from, from: null, scroll: from ? 0 : state.overviewScroll });
    revert(null);
    preview(null);
  };
  const saved = charts.find((c) => c.id === detail?.id);
  const visible = charts.filter((c) => !c.hidden);
  const quickRanges = (
    <div className="md-segments">
      {periods.map((n) => (
        <button
          aria-pressed={n === days}
          key={n}
          onClick={() => {
            range(n, n ? end : today);
            pickPeriod(false);
          }}
        >
          {n === 0 ? tr("Всё время", "All time") : n === 365 ? tr("Год", "Year") : n}
        </button>
      ))}
    </div>
  );
  const period = (
    <section className="md-period md-row">
      <div className="md-row md-dates">
        <button
          aria-label={tr("Предыдущий период", "Previous period")}
          disabled={!days}
          onClick={() => range(days, addIsoDays(end, -days))}
        >
          ‹
        </button>
        <button title={tr("Выбрать период", "Choose period")} onClick={() => pickPeriod(true)}>
          {rangeLabel(data.start, end)}
        </button>
        <button
          aria-label={tr("Следующий период", "Next period")}
          disabled={!days || end >= today}
          onClick={() => {
            const next = addIsoDays(end, days);
            range(days, next > today ? today : next);
          }}
        >
          ›
        </button>
      </div>
      {quickRanges}
      {picker && (
        <Sheet title={tr("Общий период", "Shared period")} close={() => pickPeriod(false)}>
          <div className="md-sheet-scroll md-fields">
            {rangeLabel(data.start, end)}
            {quickRanges}
            <button
              onClick={() => {
                range(days, today);
                pickPeriod(false);
              }}
            >
              {tr("К сегодняшнему дню", "Return to today")}
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
  const bindings = (c: Chart) => ({
    muted: state.muted[c.id],
    mute: (ids: string[]) => patch({ muted: { ...state.muted, [c.id]: ids } }),
  });
  return (
    <div
      className="djp-stats-screen md-stats"
      ref={root}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (draft || sheet || picker || (e.target as HTMLElement).matches("input,select")) return;
        if (e.key === "Escape") {
          if (detail) back();
          else select(null);
        }
        if ((detail || selected) && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          stepDay(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <ScreenHeader title={t("stats.title")} />
      <div className="md-main">
        <div className="md-row md-head">
          {!detail ? (
            <>
              <h2 className="md-fill">{t("stats.title")}</h2>
              {!draft && (
                <button onClick={() => startEdit(false)}>{tr("Настроить", "Customize")}</button>
              )}
            </>
          ) : (
            <>
              <button onClick={back}>
                ← {from ? tr("К сравнению", "Comparison") : tr("Обзор", "Overview")}
              </button>
              <select
                aria-label={tr("График", "Chart")}
                value={detail.id}
                onChange={(e) => {
                  const chosen = charts.find((c) => c.id === e.currentTarget.value);
                  if (chosen) open(chosen);
                }}
              >
                {[...(!saved || saved.hidden ? [detail] : []), ...visible].map((c) => (
                  <option key={c.id} value={c.id}>
                    {chartName(c, view)} · {typeName(c.type)}
                  </option>
                ))}
              </select>
              {!saved || saved.hidden ? (
                <button
                  className="md-primary"
                  disabled={busy}
                  onClick={() => {
                    const next = { ...detail, hidden: false };
                    void save(
                      saved
                        ? charts.map((c) => (c.id === next.id ? { ...c, hidden: false } : c))
                        : [...charts, next],
                      () => revert(detail),
                    );
                  }}
                >
                  {saved
                    ? tr("Вернуть в обзор", "Show in overview")
                    : tr("Добавить в обзор", "Add to overview")}
                </button>
              ) : (
                <span className="md-sub">{tr("В обзоре", "In overview")}</span>
              )}
              {undo && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void save(
                      undo.hidden
                        ? charts.map((c) => (c.id === undo.id ? undo : c))
                        : charts.filter((c) => c.id !== undo.id),
                      () => revert(null),
                    )
                  }
                >
                  {tr("Отменить", "Undo")}
                </button>
              )}
            </>
          )}
        </div>
        {period}
        {detail && !saved && (
          <span className="md-sub">
            {tr("Предпросмотр · график ещё не добавлен", "Preview · chart not yet added")}
          </span>
        )}
        {error && <div role="alert">{error}</div>}
        {history?.size === 0 && !detail && !draft && (
          <div className="md-panel md-row">
            <span className="md-fill">
              {tr("В дневнике пока нет записей.", "No journal entries yet.")}
            </span>
            <button className="md-primary" onClick={() => view.openDay(today)}>
              {tr("Начать запись за сегодня", "Start today’s entry")}
            </button>
          </div>
        )}
        {!history ? (
          <div>{tr("Загрузка…", "Loading…")}</div>
        ) : draft ? (
          <BoardEditor
            charts={draft}
            view={view}
            set={setDraft}
            add={add}
            busy={busy}
            cancel={() => {
              setDraft(null);
              report("");
            }}
            onFinish={() => void save(draft, () => setDraft(null))}
          />
        ) : detail ? (
          <ChartCard
            key={detail.id}
            chart={detail}
            view={view}
            detail
            {...bindings(detail)}
            inspectGoal={inspectGoal}
            changeType={(c) => patch({ detail: c })}
            jump={(d) => range(days, d, d)}
          />
        ) : (
          <>
            <DayMap key={days + "-" + end} view={view} />
            <PeriodDigestCard
              data={data}
              open={inspectGoal}
              collapsed={state.collapsed}
              toggle={() => patch({ collapsed: !state.collapsed })}
            />
            <div className="md-row">
              <div className="md-fill">
                <h3>{tr("Мои графики", "My charts")}</h3>
                {data.previous && (
                  <small className="md-sub">
                    {tr("Сравнение с", "Compared with")}{" "}
                    {rangeLabel(data.previous.dates[0] ?? "", addIsoDays(data.start, -1))}
                  </small>
                )}
              </div>
              <button onClick={() => startEdit(true)}>{tr("+ График", "+ Chart")}</button>
            </div>
            {!visible.length && (
              <div className="md-panel">
                {charts.length
                  ? tr(
                      "Все графики скрыты. Верните их в режиме «Настроить».",
                      "All charts are hidden. Use Customize to show them.",
                    )
                  : tr(
                      "Выберите цель в сводке или создайте первый график.",
                      "Choose a goal in the summary or add your first chart.",
                    )}
              </div>
            )}
            <div className="md-grid">
              {visible.map((c) => (
                <div tabIndex={-1} key={c.id} data-card={c.id} className={"md-size-" + c.size}>
                  <ChartCard chart={c} view={view} open={(d) => open(c, d)} {...bindings(c)} />
                </div>
              ))}
            </div>
          </>
        )}
        {sheet && selected && (
          <Sheet title={tr("Итоги дня", "Day summary")} close={() => show(false)}>
            <div className="md-sheet-scroll" {...swipe}>
              <DateNav view={view} date={selected} />
              <p>{formatLongDate(selected)}</p>
              <DayInfo view={view} date={selected} full />
            </div>
          </Sheet>
        )}
      </div>
    </div>
  );
}
