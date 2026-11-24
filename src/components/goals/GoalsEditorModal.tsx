import { useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { AppStore } from "../../data/store";
import type { Goal, GoalType, TrackerFormat } from "../../types";
import { goalTypeIcon, goalTypeLabel } from "../../goals/presentation";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { openDjpModal } from "../ui/Modal";
import { Button, Chip, IconButton } from "../ui/Primitives";
import { errorMessage } from "../../utils/errors";
import { isValidGoalId } from "../../utils/id";
import { todayIso } from "../../utils/date";
import { openGoalsPage } from "./GoalsPage";
import { useSortable } from "../../hooks/useSortable";

interface GoalForm {
  name: string;
  type: GoalType;
  input: "toggle" | "time";
  target: string;
  step: string;
  unit: string;
  icon: string;
  color: string;
  note: string;
  scheduleKind: "daily" | "weekdays" | "timesPerWeek";
  scheduleDays: number[];
  scheduleTimes: string;
  format: TrackerFormat;
  enumValues: string[];
  currency: string;
  deadline: string;
}

const EMOJIS = [
  "💪",
  "⏰",
  "🥤",
  "📚",
  "🧘",
  "🚭",
  "😴",
  "🏃",
  "🥗",
  "🧠",
  "💻",
  "🌿",
];

const COLORS = [
  "#8b7cf6",
  "#4cc38a",
  "#3ab0f0",
  "#e6a23c",
  "#e05c5c",
  "#d068b8",
  "#5bbfa0",
  "#7f8ea8",
];

const WEEKDAY_CHIPS = [1, 2, 3, 4, 5, 6, 7];
const WEEKDAY_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

const TRACKER_FORMATS: Array<[TrackerFormat, string]> = [
  ["number", "Число"],
  ["time", "Время"],
  ["money", "Деньги"],
  ["enum", "Список"],
];

function goalToForm(goal: Goal): GoalForm {
  return {
    name: goal.name,
    type: goal.type,
    input: goal.input,
    target: goal.target === null ? "" : String(goal.target),
    step: goal.step === null ? "" : String(goal.step),
    unit: goal.unit,
    icon: goal.icon,
    color: goal.color,
    note: goal.note,
    scheduleKind: goal.schedule.kind,
    scheduleDays:
      goal.schedule.kind === "weekdays" ? [...goal.schedule.days] : [1, 2, 3, 4, 5],
    scheduleTimes:
      goal.schedule.kind === "timesPerWeek" ? String(goal.schedule.times) : "3",
    format: goal.format,
    enumValues: [...goal.enumValues],
    currency: goal.currency,
    deadline: goal.deadline ?? "",
  };
}

const emptyForm: GoalForm = {
  name: "",
  type: "counter",
  input: "toggle",
  target: "1",
  step: "1",
  unit: "",
  icon: "💪",
  color: COLORS[0] ?? "#8b7cf6",
  note: "",
  scheduleKind: "daily",
  scheduleDays: [1, 2, 3, 4, 5],
  scheduleTimes: "3",
  format: "number",
  enumValues: [],
  currency: "",
  deadline: "",
};

function isValidIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function validateForm(
  form: GoalForm,
  original: Goal | null,
): string | null {
  if (!form.name.trim()) {
    return "Укажите название цели";
  }

  if (!form.icon.trim()) {
    return "Выберите иконку";
  }

  if (!/^#[0-9a-f]{6}$/i.test(form.color)) {
    return "Цвет должен быть в формате #RRGGBB";
  }

  if (form.type === "counter" || form.type === "goal") {
    const target = Number(form.target.replace(",", "."));
    if (!Number.isFinite(target) || target <= 0) {
      return form.type === "counter"
        ? "Для счётчика укажите положительную цель"
        : "Укажите положительный объём";
    }
  }

  if (form.type !== "binary") {
    const step = Number(form.step.replace(",", "."));
    if (!Number.isFinite(step) || step <= 0) {
      return "Шаг должен быть положительным числом";
    }
  }

  if (form.type === "goal") {
    if (!isValidIsoDateString(form.deadline)) {
      return "Укажите дату дедлайна";
    }

    const unchanged =
      original !== null && original.deadline === form.deadline.trim();
    if (!unchanged && form.deadline.trim() < todayIso()) {
      return "Дедлайн не может быть в прошлом";
    }
  }

  if (form.scheduleKind === "weekdays" && form.scheduleDays.length === 0) {
    return "Выберите хотя бы один день недели";
  }

  if (form.scheduleKind === "timesPerWeek") {
    const times = Number(form.scheduleTimes);
    if (!Number.isInteger(times) || times < 1 || times > 7) {
      return "Количество раз в неделю — от 1 до 7";
    }
  }

  if (form.type === "tracker" && form.format === "enum") {
    if (form.enumValues.length < 2) {
      return "Добавьте минимум два значения списка";
    }
  }

  return null;
}

function GoalEditorForm({
  form,
  original,
  onFormChange,
}: {
  form: GoalForm;
  original: Goal | null;
  onFormChange: (next: GoalForm) => void;
}): ReactNode {
  const update = (patch: Partial<GoalForm>): void =>
    onFormChange({ ...form, ...patch });

  const [enumInput, setEnumInput] = useState("");

  const addEnumValue = (): void => {
    const value = enumInput.trim().slice(0, 24);
    if (!value || form.enumValues.includes(value) || form.enumValues.length >= 8) {
      return;
    }
    update({ enumValues: [...form.enumValues, value] });
    setEnumInput("");
  };

  return (
    <div className="djp-goal-editor">
      <label className="djp-field">
        <span>Название</span>
        <input
          className="djp-input"
          value={form.name}
          maxLength={120}
          onChange={(event) => update({ name: event.currentTarget.value })}
        />
      </label>

      <div className="djp-field">
        <span>Тип</span>
        <div className="djp-type-grid">
          {(["binary", "counter", "tracker", "goal"] as const).map((type) => (
            <button
              key={type}
              type="button"
              disabled={original !== null && original.type !== type}
              className={
                "djp-type-option" +
                (form.type === type ? " is-selected" : "")
              }
              onClick={() => update({ type })}
            >
              <span aria-hidden="true">
                {type === "binary"
                  ? "✓"
                  : type === "counter"
                    ? "＋"
                    : type === "tracker"
                      ? "◷"
                      : "⏳"}
              </span>
              <strong>
                {type === "binary"
                  ? "Binary"
                  : type === "counter"
                    ? "Counter"
                    : type === "tracker"
                      ? "Tracker"
                      : "Долгосрочная"}
              </strong>
              <small>
                {type === "binary"
                  ? "да / нет"
                  : type === "counter"
                    ? "число и цель"
                    : type === "tracker"
                      ? "учёт без цели"
                      : "объём к дате"}
              </small>
            </button>
          ))}
        </div>
        {original ? (
          <div className="djp-field-hint">
            Тип зафиксирован, чтобы история оставалась корректной.
          </div>
        ) : null}
      </div>

      {form.type === "binary" ? (
        <div className="djp-field">
          <span>Ввод</span>
          <div className="djp-toggle-row">
            <Chip active={form.input === "toggle"} onClick={() => update({ input: "toggle" })}>
              Отметка
            </Chip>
            <Chip active={form.input === "time"} onClick={() => update({ input: "time" })}>
              Время
            </Chip>
          </div>
        </div>
      ) : null}

      {form.type === "counter" || form.type === "goal" ? (
        <div className="djp-grid-2">
          <label className="djp-field">
            <span>{form.type === "goal" ? "Объём" : "Цель"}</span>
            <input
              className="djp-input"
              inputMode="decimal"
              value={form.target}
              onChange={(event) => update({ target: event.currentTarget.value })}
            />
          </label>
          <label className="djp-field">
            <span>Шаг</span>
            <input
              className="djp-input"
              inputMode="decimal"
              value={form.step}
              onChange={(event) => update({ step: event.currentTarget.value })}
            />
          </label>
        </div>
      ) : null}

      {form.type === "goal" ? (
        <label className="djp-field">
          <span>Дедлайн</span>
          <input
            className="djp-input"
            type="date"
            value={form.deadline}
            onChange={(event) => update({ deadline: event.currentTarget.value })}
          />
        </label>
      ) : null}

      {form.type === "tracker" ? (
        <>
          <div className="djp-field">
            <span>Формат данных</span>
            <div className="djp-toggle-row">
              {TRACKER_FORMATS.map(([format, label]) => (
                <Chip
                  key={format}
                  active={form.format === format}
                  onClick={() => update({ format })}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </div>

          {form.format === "money" ? (
            <label className="djp-field">
              <span>Валюта</span>
              <input
                className="djp-input"
                value={form.currency}
                maxLength={8}
                placeholder="₽, $, €"
                onChange={(event) => update({ currency: event.currentTarget.value })}
              />
            </label>
          ) : null}

          {form.format === "enum" ? (
            <div className="djp-field">
              <span>Значения списка</span>
              <div className="djp-enum-editor">
                {form.enumValues.map((value) => (
                  <Chip
                    key={value}
                    onClick={() =>
                      update({
                        enumValues: form.enumValues.filter((item) => item !== value),
                      })
                    }
                  >
                    {value} ✕
                  </Chip>
                ))}
              </div>
              <div className="djp-enum-input-row">
                <input
                  className="djp-input"
                  value={enumInput}
                  maxLength={24}
                  placeholder="Добавьте значение"
                  onChange={(event) => setEnumInput(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addEnumValue();
                    }
                  }}
                />
                <Button onClick={addEnumValue}>＋</Button>
              </div>
              <div className="djp-field-hint">
                Тап по значению удаляет его. Минимум два значения.
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {form.type === "tracker" ? (
        <label className="djp-field">
          <span>Шаг</span>
          <input
            className="djp-input"
            inputMode="decimal"
            value={form.step}
            onChange={(event) => update({ step: event.currentTarget.value })}
          />
        </label>
      ) : null}

      <label className="djp-field">
        <span>Единица измерения</span>
        <input
          className="djp-input"
          value={form.unit}
          maxLength={32}
          placeholder="раз, минут, стаканов"
          onChange={(event) => update({ unit: event.currentTarget.value })}
        />
      </label>

      <div className="djp-field">
        <span>Расписание</span>
        <div className="djp-toggle-row">
          <Chip
            active={form.scheduleKind === "daily"}
            onClick={() => update({ scheduleKind: "daily" })}
          >
            Каждый день
          </Chip>
          <Chip
            active={form.scheduleKind === "weekdays"}
            onClick={() => update({ scheduleKind: "weekdays" })}
          >
            Дни недели
          </Chip>
          <Chip
            active={form.scheduleKind === "timesPerWeek"}
            onClick={() => update({ scheduleKind: "timesPerWeek" })}
          >
            N раз в неделю
          </Chip>
        </div>

        {form.scheduleKind === "weekdays" ? (
          <div className="djp-toggle-row djp-weekday-row">
            {WEEKDAY_CHIPS.map((day, index) => (
              <Chip
                key={day}
                active={form.scheduleDays.includes(day)}
                onClick={() =>
                  update({
                    scheduleDays: form.scheduleDays.includes(day)
                      ? form.scheduleDays.filter((item) => item !== day)
                      : [...form.scheduleDays, day],
                  })
                }
              >
                {WEEKDAY_SHORT[index]}
              </Chip>
            ))}
          </div>
        ) : null}

        {form.scheduleKind === "timesPerWeek" ? (
          <div className="djp-toggle-row">
            {WEEKDAY_CHIPS.map((times) => (
              <Chip
                key={times}
                active={Number(form.scheduleTimes) === times}
                onClick={() => update({ scheduleTimes: String(times) })}
              >
                {times}
              </Chip>
            ))}
          </div>
        ) : null}

        {form.scheduleKind !== "daily" ? (
          <div className="djp-field-hint">
            Незапланированные дни не портят процент выполнения и стрик.
          </div>
        ) : null}
      </div>

      <div className="djp-field">
        <span>Иконка</span>
        <div className="djp-emoji-row">
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Иконка ${emoji}`}
              className={"djp-emoji" + (form.icon === emoji ? " is-selected" : "")}
              onClick={() => update({ icon: emoji })}
            >
              {emoji}
            </button>
          ))}
          <input
            className="djp-input djp-emoji-input"
            aria-label="Своя иконка"
            value={form.icon}
            maxLength={8}
            onChange={(event) => update({ icon: event.currentTarget.value })}
          />
        </div>
      </div>

      <div className="djp-field">
        <span>Цвет</span>
        <div className="djp-color-row">
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Цвет ${color}`}
              className={"djp-swatch" + (form.color === color ? " is-selected" : "")}
              style={{ backgroundColor: color }}
              onClick={() => update({ color })}
            />
          ))}
          <input
            className="djp-color-input"
            type="color"
            aria-label="Произвольный цвет"
            value={form.color}
            onChange={(event) => update({ color: event.currentTarget.value })}
          />
        </div>
      </div>

      <label className="djp-field">
        <span>Заметка</span>
        <textarea
          className="djp-textarea"
          value={form.note}
          rows={2}
          maxLength={1000}
          onChange={(event) => update({ note: event.currentTarget.value })}
        />
      </label>
    </div>
  );
}

export function GoalsEditorScreen({
  close,
  initialGoalId,
  startNew,
}: {
  close: () => void;
  initialGoalId?: string;
  startNew?: boolean;
}): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const [mode, setMode] = useState<"list" | "edit" | "new">(
    startNew ? "new" : initialGoalId ? "edit" : "list",
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    initialGoalId ?? null,
  );
  const [form, setForm] = useState<GoalForm>(() => {
    const goal = initialGoalId
      ? snapshot.goals.find((item) => item.id === initialGoalId) ?? null
      : null;
    return goal ? goalToForm(goal) : emptyForm;
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedGoal = useMemo(
    () =>
      selectedId
        ? snapshot.goals.find((goal) => goal.id === selectedId) ?? null
        : null,
    [selectedId, snapshot.goals],
  );

  const visibleGoals = useMemo(
    () => [...snapshot.goals].sort((left, right) => left.order - right.order),
    [snapshot.goals],
  );

  const reorder = async (from: number, to: number): Promise<void> => {
    const next = [...visibleGoals];
    const [moved] = next.splice(from, 1);
    if (!moved) {
      return;
    }
    next.splice(to, 0, moved);
    await store.reorderGoals(next.map((goal) => goal.id));
  };

  const sortable = useSortable(
    visibleGoals,
    visibleGoals.map((goal) => goal.id).join(","),
    reorder,
    mode === "list",
  );

  const startEdit = (goal: Goal): void => {
    setSelectedId(goal.id);
    setForm(goalToForm(goal));
    setError(null);
    setMode("edit");
  };

  const startCreate = (): void => {
    setSelectedId(null);
    setForm(emptyForm);
    setError(null);
    setMode("new");
  };

  const save = async (): Promise<void> => {
    const validation = validateForm(form, selectedGoal);
    if (validation) {
      setError(validation);
      return;
    }

    if (mode === "edit" && (!selectedGoal || !isValidGoalId(selectedGoal.id))) {
      setError("Цель для редактирования не найдена");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      if (mode === "new") {
        const created = await store.createGoal({
          ...form,
        });
        setSelectedId(created.id);
      } else if (selectedGoal) {
        await store.updateGoal(selectedGoal.id, { ...form });
      }

      setMode("list");
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setBusy(false);
    }
  };

  if (mode !== "list") {
    return (
      <div className="djp-editor-sheet">
        <div className="djp-editor-sheet__header">
          <IconButton label="Назад" onClick={() => setMode("list")}>
            ←
          </IconButton>
          <div>
            <div className="djp-editor-sheet__title">
              {mode === "new" ? "Новая цель" : "Редактирование цели"}
            </div>
            {selectedGoal ? (
              <div className="djp-editor-sheet__id">{selectedGoal.id}</div>
            ) : null}
          </div>
          <Button tone="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Сохранение…" : "Сохранить"}
          </Button>
        </div>

        {error ? <div className="djp-editor-error">{error}</div> : null}

        <GoalEditorForm
          form={form}
          original={selectedGoal}
          onFormChange={(next) => {
            setForm(next);
            setError(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="djp-goals-list">
      <div className="djp-goals-list__header">
        <div>
          <div className="djp-modal-title">Цели и трекеры</div>
          <div className="djp-modal-subtitle">
            Порядок, статусы и настройки истории
          </div>
        </div>
        <Button tone="primary" size="large" onClick={startCreate}>
          ＋ Новая
        </Button>
      </div>

      {visibleGoals.length === 0 ? (
        <div className="djp-goals-empty">
          Добавьте первую цель — она сразу появится на экране дня.
        </div>
      ) : (
        <div className="djp-goals-sortable" ref={sortable.containerRef}>
          {sortable.items.map((goal, index) => {
            const statusLabel =
              goal.status === "archived"
                ? " · архив"
                : goal.status === "done"
                  ? " · готово"
                  : "";

            return (
              <div
                key={goal.id}
                data-sort-index={index}
                className={`djp-goal-row${sortable.draggingIndex === index ? " is-dragging" : ""}${goal.status !== "active" ? " is-archived" : ""}`}
                style={
                  { "--goal-color": goal.color } as CSSProperties
                }
              >
                <span
                  className="djp-goal-drag"
                  aria-label={`Переместить ${goal.name}`}
                  onPointerDown={(event) => sortable.beginDrag(event, index)}
                >
                  ⠿
                </span>

                <span className="djp-goal-row__icon" aria-hidden="true">
                  {goal.icon}
                </span>

                <div className="djp-goal-row__content">
                  <button
                    type="button"
                    className="djp-goal-row__name-button"
                    onClick={() => startEdit(goal)}
                    style={
                      {
                        display: "block",
                        width: "100%",
                        padding: "2px 0",
                        border: 0,
                        background: "transparent",
                        color: "var(--text-normal)",
                        fontFamily: "inherit",
                        fontSize: 15,
                        fontWeight: 700,
                        lineHeight: 1.3,
                        textAlign: "left",
                        cursor: "pointer",
                        minWidth: 0,
                      } as CSSProperties
                    }
                  >
                    <span
                      style={
                        {
                          display: "block",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          maxWidth: "100%",
                        } as CSSProperties
                      }
                    >
                      {goal.name}
                    </span>
                  </button>

                  <div
                    className="djp-goal-row__meta"
                    style={
                      {
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        width: "100%",
                        marginTop: 3,
                        minWidth: 0,
                        color: "var(--text-muted)",
                        fontFamily: "inherit",
                        fontSize: 12,
                        lineHeight: 1.3,
                        textAlign: "left",
                        overflow: "hidden",
                      } as CSSProperties
                    }
                  >
                    <span className="djp-goal-row__type-icon" aria-hidden="true">
                      {goalTypeIcon(goal)}
                    </span>
                    <span
                      style={
                        {
                          display: "block",
                          minWidth: 0,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        } as CSSProperties
                      }
                    >
                      {goalTypeLabel(goal)}
                      {statusLabel}
                    </span>
                  </div>
                </div>

                <IconButton
                  label={goal.status === "archived" ? "Возобновить" : "Убрать в архив"}
                  className={goal.status === "archived" ? "" : "djp-icon-button--danger"}
                  onClick={() =>
                    void store.setGoalStatus(
                      goal.id,
                      goal.status === "archived" ? "active" : "archived",
                    )
                  }
                >
                  {goal.status === "archived" ? "↺" : "🗑"}
                </IconButton>
              </div>
            );
          })}
        </div>
      )}

      <div className="djp-goals-footer">
        <Button
          onClick={() => {
            close();
            openGoalsPage(store);
          }}
        >
          Полная страница целей →
        </Button>
        <Button tone="ghost" onClick={close}>
          Готово
        </Button>
      </div>
    </div>
  );
}

export function openGoalEditor(store: AppStore, goalId?: string): void {
  openDjpModal(store, "Цели и трекеры", (close) => (
    <GoalsEditorScreen close={close} initialGoalId={goalId} />
  ));
}
