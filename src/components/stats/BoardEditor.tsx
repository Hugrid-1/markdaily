import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { t } from "../../i18n";
import type { Chart, ChartSize } from "../../types";
import { createId } from "../../utils/id";
import { chartFor } from "../../stats/overview";
import { ChartCard, chartName } from "./ChartCard";
import { ChartEditor, type ChartDraft } from "./ChartEditor";
import { Sheet, tr, type Selection } from "./shared";
import { useElementSize } from "../../hooks/useElementSize";

export function BoardEditor({
  view,
  charts,
  set,
  add,
  onFinish,
  cancel,
  busy,
}: {
  view: Selection;
  charts: Chart[];
  set: (next: Chart[]) => void;
  add: boolean;
  onFinish: () => void;
  cancel: () => void;
  busy: boolean;
}) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const mobile = size.width > 0 && size.width < 660;
  const goal = view.data.goals.find((g) => g.status === "active");
  const [selected, choose] = useState(charts[0]?.id);
  const [sheet, show] = useState(false);
  const [draft, edit] = useState<ChartDraft | null>(() =>
    add && goal ? { chart: chartFor(goal), index: charts.length, mode: "new" } : null,
  );
  const [remove, confirm] = useState<Chart | null>(null);
  const [undo, remember] = useState<{ chart: Chart; index: number } | null>(null);
  const [drag, start] = useState<{
    id: string;
    pointer: number;
    initial: Chart[];
    x: number;
    y: number;
    resize: boolean;
  } | null>(null);
  const moved = useRef(false);
  const c = charts.find((item) => item.id === selected) ?? charts[0];
  const i = c ? charts.indexOf(c) : -1;
  const update = (id: string, change: Partial<Chart>) =>
    set(charts.map((item) => (item.id === id ? { ...item, ...change } : item)));
  const move = (item: Chart, to: number) => {
    if (to < 0 || to >= charts.length || charts.indexOf(item) === to) return;
    const others = charts.filter((row) => row !== item);
    others.splice(to, 0, item);
    set(others);
  };
  useEffect(() => {
    if (!drag) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        set(drag.initial);
        start(null);
      }
    };
    activeDocument.addEventListener("keydown", escape, true);
    return () => activeDocument.removeEventListener("keydown", escape, true);
  }, [drag, set]);
  const grip = (item: Chart, resize = false) => ({
    className: "md-grip" + (resize ? " is-resize" : ""),
    "aria-label": resize
      ? tr("Изменить размер", "Resize")
      : tr("Переместить", "Move") + " " + chartName(item, view),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        choose(item.id);
        move(item, charts.indexOf(item) + (["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : 1));
      }
    },
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      // The handle itself changes its DOM position as the order changes.
      // Capture on the stable board so dragging continues through multiple rows.
      ref.current?.setPointerCapture(e.pointerId);
      moved.current = false;
      choose(item.id);
      start({
        id: item.id,
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        initial: charts,
        resize,
      });
    },
  });
  const pointerHandlers = {
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (!drag || drag.pointer !== e.pointerId || !e.buttons) return;
      const item = charts.find((row) => row.id === drag.id);
      if (!item) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) < 6) return;
      moved.current = true;
      if (drag.resize) {
        const initial = drag.initial.find((row) => row.id === item.id)?.size;
        const tall = dy > 55 || (initial === "2x2" && dy > -55);
        const wide = dx > 60 || (initial !== "1x1" && !!initial && dx > -60);
        update(item.id, { size: tall ? "2x2" : wide ? "2x1" : "1x1" });
      } else {
        const target = e.currentTarget.ownerDocument
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>("[data-chart-id]");
        if (target)
          move(
            item,
            charts.findIndex((row) => row.id === target.dataset.chartId),
          );
      }
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      if (e.pointerId === drag?.pointer) start(null);
    },
    onPointerCancel: (e: PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== drag?.pointer) return;
      set(drag.initial);
      start(null);
    },
  };
  const insert = (item: Chart, at: number) => {
    const next = [...charts];
    next.splice(at, 0, item);
    set(next);
    choose(item.id);
  };
  const visibility = (item: Chart) => (
    <button
      aria-label={item.hidden ? tr("Показать", "Show") : tr("Скрыть", "Hide")}
      aria-pressed={!item.hidden}
      onClick={() => {
        choose(item.id);
        update(item.id, { hidden: !item.hidden });
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        stroke="currentColor"
        fill="none"
        strokeWidth="1.8"
      >
        <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        {item.hidden && <path d="M2 2L22 22" />}
      </svg>
    </button>
  );
  const actions = c && (
    <>
      <div className="md-row">
        <b className="md-fill">{chartName(c, view)}</b>
        {i + 1} / {charts.length}
        {visibility(c)}
      </div>
      <div className="md-row">
        <button disabled={!i} onClick={() => move(c, i - 1)}>
          ↑ {tr("Выше", "Up")}
        </button>
        <button disabled={i === charts.length - 1} onClick={() => move(c, i + 1)}>
          ↓ {tr("Ниже", "Down")}
        </button>
      </div>
      <div className="md-segments">
        {(["1x1", "2x1", "2x2"] as ChartSize[]).map((value) => (
          <button
            key={value}
            aria-pressed={value === (c.size ?? "1x1")}
            onClick={() => update(c.id, { size: value })}
          >
            {value.replace("x", " × ")}
          </button>
        ))}
      </div>
      {mobile && (
        <small>
          {tr(
            "На телефоне все графики занимают всю ширину. 2 × 2 увеличивает высоту.",
            "On phones all cards are full width. 2 × 2 is taller.",
          )}
        </small>
      )}
      <div className="md-row">
        <button
          onClick={() => {
            show(false);
            edit({ mode: "edit", chart: c, index: i });
          }}
        >
          {t("common.edit")}
        </button>
        <button
          onClick={() => {
            show(false);
            edit({
              mode: "copy",
              index: i + 1,
              chart: {
                ...c,
                id: createId("chart"),
                createdAt: new Date().toISOString(),
                title: chartName(c, view).slice(0, 110) + tr(" · копия", " · copy"),
              },
            });
          }}
        >
          {tr("Дублировать", "Duplicate")}
        </button>
        <button
          className="md-delete"
          onClick={() => {
            show(false);
            confirm(c);
          }}
        >
          {tr("Удалить", "Delete")}
        </button>
      </div>
    </>
  );
  const list = (
    <div className="md-list">
      <div className="md-row">
        <b>{tr("Порядок и видимость", "Order and visibility")}</b>
        {charts.some((item) => item.hidden) && (
          <button onClick={() => set(charts.map((item) => ({ ...item, hidden: false })))}>
            {tr("Показать все", "Show all")}
          </button>
        )}
      </div>
      {charts.map((item, j) => (
        <div
          className={
            "md-row" + (c === item ? " is-selected" : "") + (item.hidden ? " is-hidden" : "")
          }
          key={item.id}
          data-chart-id={item.id}
        >
          <button {...grip(item)}>⠿</button>
          <button
            className="md-fill md-name"
            onClick={() => {
              choose(item.id);
              show(mobile);
            }}
          >
            {j + 1}. {chartName(item, view)}
          </button>
          {visibility(item)}
        </div>
      ))}
    </div>
  );
  const grid: ReactNode[] = [];
  let half: Chart | undefined;
  for (const item of [...charts.filter((item) => !item.hidden), null]) {
    const wide = item && item.size && item.size !== "1x1";
    if (half && (!item || wide)) {
      const last = half;
      grid.push(
        <button
          key={last.id + "-fill"}
          className="md-free"
          onClick={() => update(last.id, { size: "2x1" })}
        >
          {tr("Расширить соседний график", "Expand adjacent chart")} ↔
        </button>,
      );
      half = undefined;
    }
    if (!item) continue;
    half = wide || half ? undefined : item;
    grid.push(
      <section
        key={item.id}
        data-chart-id={item.id}
        className={
          "md-tile md-size-" +
          item.size +
          (item === c ? " is-selected" : "") +
          (item.id === drag?.id ? " is-dragging" : "")
        }
        onClick={() => choose(item.id)}
      >
        <button
          {...grip(item)}
          onClick={() => {
            if (!moved.current) choose(item.id);
          }}
        >
          ⠿ {chartName(item, view)}
        </button>
        <div
          ref={(node) => {
            if (node) node.inert = true;
          }}
          className="md-inert"
        >
          <ChartCard chart={item} view={view} />
        </div>
        <button {...grip(item, true)}>◢</button>
      </section>,
    );
  }
  return (
    <div className="md-organize" ref={ref} {...pointerHandlers}>
      <div className="md-row md-actions">
        <button
          disabled={!goal || busy}
          onClick={() => goal && edit({ mode: "new", chart: chartFor(goal), index: charts.length })}
        >
          {tr("+ График", "+ Chart")}
        </button>
        <small className="md-fill">
          {drag && c ? chartName(c, view) + " · № " + (i + 1) : tr("Черновик", "Draft")}
        </small>
        <button disabled={busy} onClick={cancel}>
          {t("common.cancel")}
        </button>
        <button disabled={busy} className="md-primary" onClick={onFinish}>
          {t("streak.done")}
        </button>
      </div>
      {undo && (
        <div role="status" className="md-row">
          {chartName(undo.chart, view)} · {tr("Удалено", "Deleted")}
          <button
            onClick={() => {
              insert(undo.chart, undo.index);
              remember(null);
            }}
          >
            {tr("Вернуть", "Undo")}
          </button>
        </div>
      )}
      <div className="md-workspace">
        <aside className="md-panel">
          {!mobile && actions}
          {list}
        </aside>
        {!mobile && <div className="md-grid">{grid}</div>}
      </div>
      {sheet && c && mobile && (
        <Sheet title={chartName(c, view)} close={() => show(false)}>
          <div className="md-sheet-scroll md-fields">
            <ChartCard chart={c} view={view} preview />
            {actions}
          </div>
        </Sheet>
      )}
      {draft && (
        <ChartEditor
          view={view}
          draft={draft}
          close={() => edit(null)}
          save={(next) => {
            if (draft.mode === "edit") update(next.id, next);
            else insert(next, draft.index);
            edit(null);
          }}
        />
      )}
      {remove && (
        <Sheet title={tr("Удалить график?", "Delete chart?")} close={() => confirm(null)}>
          <div className="md-sheet-scroll">
            {chartName(remove, view)}
            <p>{tr("Записи и цели сохранятся.", "Journal entries and goals will be kept.")}</p>
          </div>
          <footer className="md-row">
            <button onClick={() => confirm(null)}>{t("common.cancel")}</button>
            <button
              className="md-delete"
              onClick={() => {
                remember({ chart: remove, index: charts.indexOf(remove) });
                set(charts.filter((item) => item !== remove));
                confirm(null);
              }}
            >
              {tr("Удалить", "Delete")}
            </button>
          </footer>
        </Sheet>
      )}
    </div>
  );
}
