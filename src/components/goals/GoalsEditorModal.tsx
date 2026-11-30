import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { AppStore } from "../../data/store";
import type { Goal, GoalMilestone, GoalType, TrackerFormat } from "../../types";
import {
  GOAL_MILESTONES_MAX,
  RU_WEEKDAYS,
  GOALS_HARD_LIMIT,
  GOALS_SOFT_LIMIT,
} from "../../constants";
import { goalTypeIcon, goalTypeLabel } from "../../goals/presentation";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { openDjpModal } from "../ui/Modal";
import { Button, Chip, IconButton } from "../ui/Primitives";
import { errorMessage } from "../../utils/errors";
import { isValidGoalId } from "../../utils/id";
import { todayIso } from "../../utils/date";
import { openGoalsPage } from "./GoalsPage";
import { useSortable } from "../../hooks/useSortable";

import { getLocale, t, type TranslationKey } from "../../i18n";
import { EN_WEEKDAYS } from "../../i18n/en";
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
  /** ISO date the goal starts counting; empty = keep/derive. */
  start: string;
  milestones: GoalMilestone[];
}

const EMOJI_GROUPS: Array<{ labelKey: TranslationKey; emojis: string[] }> = [
  {
    labelKey: "iconGroup.sport",
    emojis: ["💪", "🏃", "🧘", "⚽", "🚴", "🏋️", "🤸", "🏊", "🥊"],
  },
  {
    labelKey: "iconGroup.health",
    emojis: ["💊", "🦷", "🚭", "🩺", "🧴", "💉", "🌡️"],
  },
  {
    labelKey: "iconGroup.food",
    emojis: ["💧", "🥤", "🍎", "🥗", "☕", "😴", "🛏️", "🍫", "🥣"],
  },
  {
    labelKey: "iconGroup.work",
    emojis: ["💼", "💻", "📝", "🧠", "📚", "✏️", "🎓", "📊", "🗂️"],
  },
  {
    labelKey: "iconGroup.home",
    emojis: ["🏠", "🧹", "🛠️", "🌱", "🐶", "🧺", "🪴"],
  },
  {
    labelKey: "iconGroup.creative",
    emojis: ["🎨", "🎸", "✍️", "📷", "📞", "❤️", "🎬", "🧶"],
  },
  {
    labelKey: "iconGroup.rituals",
    emojis: ["⏰", "📵", "🚶", "☀️", "🌙", "🛁"],
  },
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
function weekdayShortLabels(): readonly string[] {
  return getLocale() === "en" ? EN_WEEKDAYS : RU_WEEKDAYS;
}

const TRACKER_FORMATS: Array<[TrackerFormat, string]> = [
  ["number", t("goalEditor.formatNumber")],
  ["time", t("goalEditor.formatTime")],
  ["money", t("goalEditor.formatMoney")],
  ["enum", t("goalEditor.formatEnum")],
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
    start: goal.start ?? "",
    milestones: goal.milestones.map((milestone) => ({ ...milestone })),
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
  start: "",
  milestones: [],
};

function isValidIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function validateForm(
  form: GoalForm,
  original: Goal | null,
): string | null {
  if (!form.name.trim()) {
    return t("goalEditor.nameRequired");
  }

  if (!form.icon.trim()) {
    return t("goalEditor.iconRequired");
  }

  if (!/^#[0-9a-f]{6}$/i.test(form.color)) {
    return t("goalEditor.colorInvalid");
  }

  if (form.type === "counter" || form.type === "goal") {
    const target = Number(form.target.replace(",", "."));
    if (!Number.isFinite(target) || target <= 0) {
      return form.type === "counter"
        ? t("goalEditor.counterTargetRequired")
        : t("goalEditor.volumeRequired");
    }
  }

  if (form.type !== "binary") {
    const step = Number(form.step.replace(",", "."));
    if (!Number.isFinite(step) || step <= 0) {
      return t("goalEditor.stepInvalid");
    }
  }

  if (form.type === "goal") {
    if (!isValidIsoDateString(form.deadline)) {
      return t("goalEditor.deadlineRequired");
    }

    const unchanged =
      original !== null && original.deadline === form.deadline.trim();
    const extendsOverdueDeadline =
      original?.deadline != null &&
      form.deadline.trim() > original.deadline;
    if (
      !unchanged &&
      !extendsOverdueDeadline &&
      form.deadline.trim() < todayIso()
    ) {
      return t("goalEditor.deadlinePast");
    }
  }

  if (form.start) {
    if (!isValidIsoDateString(form.start)) {
      return t("goalEditor.startInvalid");
    }
    if (form.start > todayIso()) {
      return t("goalEditor.startFuture");
    }
  }

  if (form.scheduleKind === "weekdays" && form.scheduleDays.length === 0) {
    return t("goalEditor.weekdaysRequired");
  }

  if (form.scheduleKind === "timesPerWeek") {
    const times = Number(form.scheduleTimes);
    if (!Number.isInteger(times) || times < 1 || times > 7) {
      return t("goalEditor.timesRange");
    }
  }

  if (form.type === "tracker" && form.format === "enum") {
    if (form.enumValues.length < 2) {
      return t("goalEditor.enumMin");
    }
  }

  return null;
}

function GoalEditorForm({
  form,
  original,
  frozen,
  enumUsed,
  onFormChange,
}: {
  form: GoalForm;
  original: Goal | null;
  /** Goal has stored values: type/unit/format/input are frozen. */
  frozen: boolean;
  /** enum value → note count; used values cannot be removed. */
  enumUsed: Record<string, number>;
  onFormChange: (next: GoalForm) => void;
}): ReactNode {
  const update = (patch: Partial<GoalForm>): void =>
    onFormChange({ ...form, ...patch });

  const [enumInput, setEnumInput] = useState("");

  const usedCount = (value: string): number => enumUsed[value] ?? 0;
  const removeEnumValue = (value: string): void => {
    if (usedCount(value) > 0) {
      return;
    }
    update({
      enumValues: form.enumValues.filter((item) => item !== value),
    });
  };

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
        <span>{t("goalEditor.nameLabel")}</span>
        <input
          className="djp-input"
          value={form.name}
          maxLength={120}
          onChange={(event) => update({ name: event.currentTarget.value })}
        />
      </label>

      <label className="djp-field">
        <span>{t("goalEditor.startLabel")}</span>
        <input
          className="djp-input"
          type="date"
          value={form.start}
          max={todayIso()}
          onChange={(event) => update({ start: event.currentTarget.value })}
        />
        <div className="djp-field-hint">
          {t("goalEditor.startHint")}
        </div>
      </label>

      <div className="djp-field">
        <span>{t("goalEditor.typeLabel")}</span>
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
                  ? t("goalType.binaryToggle")
                  : type === "counter"
                    ? t("goalType.counter")
                    : type === "tracker"
                      ? t("goalType.tracker")
                      : t("goalType.longTerm")}
              </strong>
              <small>
                {type === "binary"
                  ? t("goalEditor.typeHintToggle")
                  : type === "counter"
                    ? t("goalEditor.typeHintCounter")
                    : type === "tracker"
                      ? t("goalEditor.typeHintTracker")
                      : t("goalEditor.typeHintLongTerm")}
              </small>
            </button>
          ))}
        </div>
        {original ? (
          <div className="djp-field-hint">
            {t("goalEditor.typeFixed")}
          </div>
        ) : null}
      </div>

      {form.type === "binary" ? (
        <div className="djp-field">
          <span>{t("goalEditor.inputLabel")}</span>
          <div className="djp-toggle-row">
            <Chip
              active={form.input === "toggle"}
              disabled={frozen}
              onClick={() => update({ input: "toggle" })}
            >
              {t("goalEditor.inputToggle")}
            </Chip>
            <Chip
              active={form.input === "time"}
              disabled={frozen}
              onClick={() => update({ input: "time" })}
            >
              {t("goalEditor.inputTime")}
            </Chip>
          </div>
          {frozen ? (
            <div className="djp-field-hint">
              {t("goalEditor.inputFixed")}
            </div>
          ) : null}
        </div>
      ) : null}

      {form.type === "counter" || form.type === "goal" ? (
        <div className="djp-grid-2">
          <label className="djp-field">
            <span>{form.type === "goal" ? t("goalEditor.targetOrGoal") : t("goalEditor.targetGoal")}</span>
            <input
              className="djp-input"
              inputMode="decimal"
              value={form.target}
              onChange={(event) => update({ target: event.currentTarget.value })}
            />
          </label>
          <label className="djp-field">
            <span>{t("goalEditor.stepLabel")}</span>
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
        <>
          <label className="djp-field">
            <span>{t("goalEditor.deadlineLabel")}</span>
            <input
              className="djp-input"
              type="date"
              value={form.deadline}
              onChange={(event) => update({ deadline: event.currentTarget.value })}
            />
          </label>

          <div className="djp-field">
            <span>{t("goalEditor.milestonesLabel")}</span>
            {form.milestones.map((milestone, index) => (
              <div className="djp-enum-input-row" key={index}>
                <input
                  className="djp-input"
                  inputMode="decimal"
                  value={String(milestone.target)}
                  aria-label={t("goalEditor.milestoneVolumeAria", { n: index + 1 })}
                  onChange={(event) => {
                    const target = Number(event.currentTarget.value.replace(",", "."));
                    const milestones = [...form.milestones];
                    milestones[index] = {
                      target: Number.isFinite(target) && target > 0 ? target : 0,
                      label: milestone.label,
                    };
                    update({ milestones });
                  }}
                />
                <input
                  className="djp-input"
                  value={milestone.label}
                  maxLength={80}
                  placeholder={t("goalEditor.milestoneLabelPlaceholder")}
                  aria-label={t("goalEditor.milestoneLabelAria", { n: index + 1 })}
                  onChange={(event) => {
                    const milestones = [...form.milestones];
                    milestones[index] = {
                      ...milestone,
                      label: event.currentTarget.value,
                    };
                    update({ milestones });
                  }}
                />
                <Button
                  onClick={() =>
                    update({
                      milestones: form.milestones.filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    })
                  }
                >
                  ✕
                </Button>
              </div>
            ))}
            {form.milestones.length < GOAL_MILESTONES_MAX ? (
              <Button
                onClick={() =>
                  update({
                    milestones: [
                      ...form.milestones,
                      { target: 0, label: "" },
                    ],
                  })
                }
              >
                {t("goalEditor.addMilestone")}
              </Button>
            ) : null}
            <div className="djp-field-hint">
              {t("goalEditor.milestonesHint")}
            </div>
          </div>
        </>
      ) : null}

      {form.type === "tracker" ? (
        <>
          <div className="djp-field">
            <span>{t("goalEditor.formatLabel")}</span>
            <div className="djp-toggle-row">
              {TRACKER_FORMATS.map(([format, label]) => (
                <Chip
                  key={format}
                  active={form.format === format}
                  disabled={frozen}
                  onClick={() => update({ format })}
                >
                  {label}
                </Chip>
              ))}
            </div>
            {frozen ? (
              <div className="djp-field-hint">
                {t("goalEditor.formatFixed")}
              </div>
            ) : null}
          </div>

          {form.format === "money" ? (
            <label className="djp-field">
              <span>{t("goalEditor.currencyLabel")}</span>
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
              <span>{t("goalEditor.enumLabel")}</span>
              <div className="djp-enum-editor">
                {form.enumValues.map((value) => {
                  const used = usedCount(value);
                  return (
                    <Chip
                      key={value}
                      disabled={frozen && used > 0}
                      title={
                        used > 0
                          ? t("goalEditor.enumInUse", { used })
                          : undefined
                      }
                      onClick={() => removeEnumValue(value)}
                    >
                      {value} ✕
                    </Chip>
                  );
                })}
              </div>
              <div className="djp-enum-input-row">
                <input
                  className="djp-input"
                  value={enumInput}
                  maxLength={24}
                  placeholder={t("goalEditor.enumPlaceholder")}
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
                {t("goalEditor.enumHint")}
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {form.type === "tracker" ? (
        <label className="djp-field">
          <span>{t("goalEditor.stepLabel2")}</span>
          <input
            className="djp-input"
            inputMode="decimal"
            value={form.step}
            onChange={(event) => update({ step: event.currentTarget.value })}
          />
        </label>
      ) : null}

      <label className="djp-field">
        <span>{t("goalEditor.unitLabel")}</span>
        <input
          className="djp-input"
          value={form.unit}
          maxLength={32}
          placeholder={t("goalEditor.unitPlaceholder")}
          readOnly={frozen}
          onChange={(event) => update({ unit: event.currentTarget.value })}
        />
        {frozen ? (
          <div className="djp-field-hint">
            {t("goalEditor.unitFixed")}
          </div>
        ) : null}
      </label>

      <div className="djp-field">
        <span>{t("goalEditor.scheduleLabel")}</span>
        <div className="djp-toggle-row">
          <Chip
            active={form.scheduleKind === "daily"}
            onClick={() => update({ scheduleKind: "daily" })}
          >
            {t("goalEditor.scheduleDaily")}
          </Chip>
          <Chip
            active={form.scheduleKind === "weekdays"}
            onClick={() => update({ scheduleKind: "weekdays" })}
          >
            {t("goalEditor.scheduleWeekdays")}
          </Chip>
          <Chip
            active={form.scheduleKind === "timesPerWeek"}
            onClick={() => update({ scheduleKind: "timesPerWeek" })}
          >
            {t("goalEditor.scheduleTimes")}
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
                {weekdayShortLabels()[index]}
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
            {t("goalEditor.scheduleHint")}
          </div>
        ) : null}
      </div>

      <div className="djp-field">
        <span>{t("goalEditor.iconLabel")}</span>
        {EMOJI_GROUPS.map((group) => (
          <div className="djp-emoji-group" key={group.labelKey}>
            <div className="djp-emoji-group__label">{t(group.labelKey)}</div>
            <div className="djp-emoji-row">
              {group.emojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={t("goalEditor.iconAria", { emoji })}
                  className={"djp-emoji" + (form.icon === emoji ? " is-selected" : "")}
                  onClick={() => update({ icon: emoji })}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="djp-emoji-input-group">
          <div className="djp-emoji-group__label">{t("goalEditor.customIconLabel")}</div>
          <input
            className="djp-input djp-emoji-input"
            aria-label={t("goalEditor.customIconAria")}
            value={form.icon}
            maxLength={8}
            onChange={(event) => update({ icon: event.currentTarget.value })}
          />
        </div>
      </div>

      <div className="djp-field">
        <span>{t("goalEditor.colorLabel")}</span>
        <div className="djp-color-row">
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={t("goalEditor.colorAria", { color })}
              className={"djp-swatch" + (form.color === color ? " is-selected" : "")}
              style={{ backgroundColor: color }}
              onClick={() => update({ color })}
            />
          ))}
          <input
            className="djp-color-input"
            type="color"
            aria-label={t("goalEditor.customColorAria")}
            value={form.color}
            onChange={(event) => update({ color: event.currentTarget.value })}
          />
        </div>
      </div>

      <label className="djp-field">
        <span>{t("goalEditor.noteLabel")}</span>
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

  // Freeze type/unit/format/input when the goal already has stored
  // values; enum usage drives per-value removal guards.
  const [frozen, setFrozen] = useState(false);
  const [enumUsed, setEnumUsed] = useState<Record<string, number>>({});

  const selectedGoal = useMemo(
    () =>
      selectedId
        ? snapshot.goals.find((goal) => goal.id === selectedId) ?? null
        : null,
    [selectedId, snapshot.goals],
  );

  const activeCount = useMemo(
    () =>
      snapshot.goals.filter(
        (goal) => goal.status === "active" && !goal.system,
      ).length,
    [snapshot.goals],
  );

  useEffect(() => {
    const goal = selectedGoal;
    if (mode !== "edit" || !goal) {
      setFrozen(false);
      setEnumUsed({});
      return;
    }

    let active = true;
    void store
      .goalHasValues(goal.id)
      .then((hasValues) => {
        if (active) {
          setFrozen(hasValues);
        }
      })
      .catch(() => {});

    if (goal.type === "tracker" && goal.format === "enum") {
      void store
        .enumValueUsage(goal.id)
        .then((usage) => {
          if (active) {
            setEnumUsed(usage);
          }
        })
        .catch(() => {});
    } else {
      setEnumUsed({});
    }

    return () => {
      active = false;
    };
  }, [selectedGoal, mode, store, snapshot.statsVersion]);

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
      setError(t("goalEditor.editNotFound"));
      return;
    }

    // Hard cap for active goals; soft limit just advises.
    if (mode === "new" && activeCount >= GOALS_HARD_LIMIT) {
      setError(
        t("goalEditor.hardLimit", { limit: GOALS_HARD_LIMIT }),
      );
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
          <IconButton label={t("goalEditor.back")} onClick={() => setMode("list")}>
            ←
          </IconButton>
          <div>
            <div className="djp-editor-sheet__title">
              {mode === "new" ? t("goalEditor.newTitle") : t("goalEditor.editTitle")}
            </div>
            {selectedGoal ? (
              <div className="djp-editor-sheet__id">{selectedGoal.id}</div>
            ) : null}
          </div>
          {mode === "new" && activeCount >= GOALS_SOFT_LIMIT ? (
            <div className="djp-editor-sheet__limit">
              {t("goalEditor.softLimit", { count: activeCount })}
            </div>
          ) : null}
          <Button tone="primary" disabled={busy} onClick={() => void save()}>
            {busy ? t("common.saving") : t("common.save")}
          </Button>
        </div>

        {error ? <div className="djp-editor-error">{error}</div> : null}

        <GoalEditorForm
          form={form}
          original={selectedGoal}
          frozen={frozen}
          enumUsed={enumUsed}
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
          <div className="djp-modal-title">{t("goalEditor.listTitle")}</div>
          <div className="djp-modal-subtitle">
            {t("goalEditor.listSubtitle")}
          </div>
        </div>
        <Button tone="primary" size="large" onClick={startCreate}>
          {t("goalEditor.addShort")}
        </Button>
      </div>

      {visibleGoals.length === 0 ? (
        <div className="djp-goals-empty">
          {t("goalEditor.listEmpty")}
        </div>
      ) : (
        <div className="djp-goals-sortable" ref={sortable.containerRef}>
          {sortable.items.map((goal, index) => {
            const statusLabel =
              goal.status === "archived"
                ? t("goalEditor.statusArchived")
                : goal.status === "done"
                  ? t("goalEditor.statusDone")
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
                  aria-label={t("goalEditor.moveAria", { name: goal.name })}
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
                    style={{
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
                    }}
                  >
                    <span
                      style={{
                        display: "block",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: "100%",
                      }}
                    >
                      {goal.name}
                    </span>
                  </button>

                  <div
                    className="djp-goal-row__meta"
                    style={{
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
                    }}
                  >
                    <span className="djp-goal-row__type-icon" aria-hidden="true">
                      {goalTypeIcon(goal)}
                    </span>
                    <span
                      style={{
                        display: "block",
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {goalTypeLabel(goal)}
                      {statusLabel}
                    </span>
                  </div>
                </div>

                <IconButton
                  label={goal.status === "archived" ? t("goalEditor.listResume") : t("goalEditor.listArchive")}
                  className={goal.status === "archived" ? "djp-icon-button--success" : "djp-icon-button--danger"}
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
          {t("goalEditor.fullPage")}
        </Button>
        <Button tone="ghost" onClick={close}>
          {t("common.done")}
        </Button>
      </div>
    </div>
  );
}

export function openGoalEditor(store: AppStore, goalId?: string): void {
  openDjpModal(store, t("goalEditor.listTitle"), (close) => (
    <GoalsEditorScreen close={close} initialGoalId={goalId} />
  ));
}
