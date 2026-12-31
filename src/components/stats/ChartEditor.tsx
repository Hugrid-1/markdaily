import { useRef, useState } from "react";
import type { Chart, Goal, ChartType } from "../../types";
import { t } from "../../i18n";
import {
  category,
  chartFor,
  comparable,
  compatibleChart,
  metricsFor,
  typesFor,
} from "../../stats/overview";
import { ChartCard } from "./ChartCard";
import { goalGroup } from "./PeriodDigestCard";
import { type Selection, Sheet, metricName, rangeLabel, tr, typeName } from "./shared";

export type ChartDraft = { chart: Chart; mode: "new" | "edit" | "copy"; index: number };
const colors = ["#8671f6", "#4293ed", "#18a988", "#e99834", "#ea6474", "#cb76cc"];
function ColorField({
  goal,
  color,
  change,
}: {
  goal: Goal;
  color: string | null;
  change: (color: string | null) => void;
}) {
  const manual = useRef<string>(color || goal.color);
  const set = (next: string) => {
    manual.current = next;
    change(next);
  };
  return (
    <div className="md-color md-row">
      <label>
        <input
          type="checkbox"
          checked={!color}
          onChange={(e) => change(e.currentTarget.checked ? null : manual.current)}
        />
        {tr("Цвет цели", "Goal color")}
      </label>
      {colors.map((hex) => (
        <button
          key={hex}
          style={{ backgroundColor: hex }}
          title={hex}
          aria-label={hex}
          aria-pressed={color === hex}
          onClick={() => set(hex)}
        />
      ))}
      <input
        aria-label={tr("Свой цвет", "Custom color")}
        type="color"
        value={color || goal.color}
        onChange={(e) => set(e.currentTarget.value)}
      />
    </div>
  );
}

export function ChartEditor({
  draft,
  view,
  save,
  close,
}: {
  draft: ChartDraft;
  view: Selection;
  save: (c: Chart) => void;
  close: () => void;
}) {
  const { data } = view;
  const initial = draft.chart;
  const [chart, set] = useState(initial);
  const [pin, select] = useState(view.selected);
  const [hover, preview] = useState<string | null>(null);
  const [advanced, expand] = useState(false);
  const [resetId, reset] = useState(0);
  const byGoal = useRef(new Map<string, Chart>());
  const autoType = useRef<ChartType>();
  const sample = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const goals = data.goals.filter((g) => g.status === "active" || g.id === chart.goalId);
  const goal = goals.find((g) => g.id === chart.goalId) ?? goals[0];
  if (!goal) return null;
  const c = compatibleChart({ ...chart, goalId: goal.id }, goal);
  const update = (patch: Partial<Chart>) => set(compatibleChart({ ...c, ...patch }, goal));
  const changeSource = (g: Goal) => {
    byGoal.current.set(goal.id, c);
    autoType.current = undefined;
    set(
      byGoal.current.get(g.id) ?? {
        ...chartFor(g),
        id: initial.id,
        hidden: initial.hidden,
        size: initial.size,
        createdAt: initial.createdAt,
      },
    );
  };
  const compare = c.compare ?? [];
  const multi = !!compare.length;
  const extras = goals.filter((g) => comparable(g) && g.id !== goal.id);
  const unused = extras.filter((g) => !compare.some((l) => l.goalId === g.id));
  const plot = !category(goal) && (c.type === "line" || c.type === "bar");
  const line = c.type === "line";
  const labels = {
    new: tr("Создать график", "Create chart"),
    copy: tr("Создать копию", "Create copy"),
    edit: tr("Сохранить изменения", "Save changes"),
  };
  const add = () => {
    const g = unused[0];
    if (!g) return;
    if (!plot) autoType.current = c.type;
    update({
      type: plot ? c.type : "line",
      compare: [...compare, { goalId: g.id, color: null }],
      size: !multi && draft.mode === "new" ? "2x1" : c.size,
    });
  };
  const remove = (i: number) => {
    const others = compare.filter((_, j) => i !== j);
    update({ compare: others, type: others.length ? c.type : (autoType.current ?? c.type) });
    if (!others.length) autoType.current = undefined;
  };
  const option = (
    key: "showTarget" | "showValues" | "showDelta" | "markers" | "smooth" | "showMean",
    label: string,
    defaultValue = false,
  ) => (
    <label className="md-check">
      <input
        type="checkbox"
        checked={c[key] ?? defaultValue}
        onChange={(e) => update({ [key]: e.currentTarget.checked })}
      />
      {label}
    </label>
  );
  return (
    <Sheet
      wide
      title={draft.mode === "edit" ? tr("Изменить график", "Edit chart") : labels[draft.mode]}
      close={close}
      extra={
        <button
          onClick={() => {
            if (!sample.current || !scroll.current) return;
            const y = sample.current.offsetTop;
            scroll.current.scrollTo({ top: Math.abs(scroll.current.scrollTop - y) < 10 ? 0 : y });
          }}
        >
          {tr("Предпросмотр", "Preview")}
        </button>
      }
    >
      <div ref={scroll} className="md-sheet-scroll">
        <div className="md-editor" key={resetId}>
          <div className="md-editor-source">
            <label>
              {tr("Цель или трекер", "Goal or tracker")}
              <select
                value={goal.id}
                onChange={(e) => {
                  const found = goals.find((g) => g.id === e.currentTarget.value);
                  if (found) changeSource(found);
                }}
              >
                {Array.from(new Set(goals.map(goalGroup))).map((group) => (
                  <optgroup key={group} label={group}>
                    {goals
                      .filter((g) => goalGroup(g) === group)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.icon} {g.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="md-segments md-types">
              {(multi ? (["line", "bar"] as const) : typesFor(goal)).map((type) => (
                <button
                  key={type}
                  aria-pressed={type === c.type}
                  onClick={() => {
                    autoType.current = undefined;
                    update({ type });
                  }}
                >
                  <span>{{ line: "╱╲╱", bar: "▂▆▃", ring: "◯", heatmap: "⠿" }[type]}</span>
                  {typeName(type, category(goal))}
                </button>
              ))}
            </div>
          </div>
          <div ref={sample} className="md-preview">
            <div className="md-sub">
              № {draft.index + 1} · {rangeLabel(data.start, data.end)}
            </div>
            <ChartCard
              key={c.goalId + compare.map((l) => l.goalId).join()}
              chart={c}
              preview
              view={{ ...view, selected: pin, hover, select, preview }}
            />
          </div>
          <div className="md-fields">
            {!multi && (
              <label>
                {tr("Главный показатель", "Main metric")}
                <select
                  value={c.metric}
                  onChange={(e) => update({ metric: e.currentTarget.value as Chart["metric"] })}
                >
                  {metricsFor(goal, c.type).map((metric) => (
                    <option key={metric} value={metric}>
                      {metricName(metric)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {tr("Название", "Title")}
              <input
                type="text"
                maxLength={120}
                value={c.title}
                placeholder={goal.name}
                onChange={(e) => update({ title: e.currentTarget.value })}
              />
            </label>
            <ColorField
              key={goal.id}
              goal={goal}
              color={c.color}
              change={(color) => update({ color })}
            />
            {!multi && (
              <>
                {option(
                  "showDelta",
                  tr("Сравнение с прошлым периодом", "Compare to previous period"),
                  true,
                )}
                {plot &&
                  (goal.type === "counter" || (goal.type === "goal" && line)) &&
                  option("showTarget", tr("Норма на дату", "Target on date"), true)}
                {(plot || (c.type === "heatmap" && comparable(goal))) &&
                  option("showValues", tr("Подписи значений", "Value labels"))}
              </>
            )}
          </div>
        </div>
        <button
          aria-expanded={advanced}
          className="md-row md-title"
          onClick={() => expand(!advanced)}
        >
          {tr("Расширенные настройки", "Advanced settings")}
          <small>
            {tr("Целей", "Goals")} · {compare.length + 1}
            {c.smooth && line ? " · 3 " + tr("дня", "days") : ""}
            {c.showMean && plot ? " · " + metricName("avg") : ""}
          </small>
          {advanced ? "⌃" : "⌄"}
        </button>
        {advanced && (
          <div className="md-fields md-advanced">
            {comparable(goal) && (
              <>
                <strong>
                  {tr("Сравнение целей", "Compare goals")} · {1 + compare.length} / 3
                </strong>
                {compare.map((layer, i) => {
                  const source = extras.find((g) => g.id === layer.goalId);
                  return (
                    <div key={layer.goalId}>
                      <div className="md-row">
                        <select
                          className="md-fill"
                          aria-label={tr("Сравнить с", "Compare with")}
                          value={layer.goalId}
                          onChange={(e) => {
                            const goalId = e.currentTarget.value;
                            update({
                              compare: compare.map((l, j) =>
                                j === i ? { goalId, color: null } : l,
                              ),
                            });
                          }}
                        >
                          {!source && (
                            <option value={layer.goalId}>
                              {tr("Цель недоступна", "Unavailable")}
                            </option>
                          )}
                          {extras
                            .filter((g) => g === source || unused.includes(g))
                            .map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.icon} {g.name}
                              </option>
                            ))}
                        </select>
                        <button
                          aria-label={tr("Убрать цель", "Remove goal")}
                          onClick={() => remove(i)}
                        >
                          ×
                        </button>
                      </div>
                      {source && (
                        <ColorField
                          goal={source}
                          color={layer.color}
                          change={(color) =>
                            update({
                              compare: compare.map((l, j) => (i === j ? { ...l, color } : l)),
                            })
                          }
                        />
                      )}
                    </div>
                  );
                })}
                {compare.length < 2 && unused.length > 0 && (
                  <button onClick={add}>
                    {plot
                      ? tr("+ Добавить цель", "+ Add goal")
                      : tr("+ Добавить цель и перейти к линиям", "+ Add goal and switch to lines")}
                  </button>
                )}
              </>
            )}
            {plot && option("showMean", tr("Среднее за период", "Period average"))}
            {line && option("smooth", tr("Сглаживание за 3 дня", "3-day smoothing"))}
            {line && option("markers", tr("Точки на линиях", "Line markers"), true)}
            {!plot && !comparable(goal) && (
              <small>
                {tr(
                  "Для сравнения нужны числовые показатели.",
                  "Comparison requires numerical values.",
                )}
              </small>
            )}
          </div>
        )}
      </div>
      <footer className="md-row">
        <button
          onClick={() => {
            byGoal.current.clear();
            set(initial);
            autoType.current = undefined;
            reset(resetId + 1);
            select(view.selected);
          }}
        >
          {tr("Сбросить", "Reset")}
        </button>
        <button onClick={close}>{t("common.cancel")}</button>
        <button
          className="md-primary"
          onClick={() => save({ ...c, title: c.title.trim(), updatedAt: new Date().toISOString() })}
        >
          {labels[draft.mode]}
        </button>
      </footer>
    </Sheet>
  );
}
