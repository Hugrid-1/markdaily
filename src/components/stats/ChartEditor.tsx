import { useMemo, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import type {
  Chart,
  ChartAggregation,
  ChartPeriod,
  ChartType,
} from "../../types";
import type { AppStore } from "../../data/store";
import type { ChartDraft } from "../../data/store";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { Button, Chip, IconButton, SectionTitle } from "../ui/Primitives";
import { openDjpModal } from "../ui/Modal";
import { errorMessage } from "../../utils/errors";
import { hexColor } from "../../utils/numbers";

interface ChartForm {
  title: string;
  goalId: string;
  type: ChartType;
  period: ChartPeriod;
  periodDays: number;
  aggregation: ChartAggregation;
  useGoalColor: boolean;
  color: string;
}

function chartToForm(chart: Chart | null, defaultGoalId: string): ChartForm {
  return {
    title: chart?.title ?? "",
    goalId: chart?.goalId ?? defaultGoalId,
    type: chart?.type ?? "line",
    period: chart?.period ?? "custom",
    periodDays: chart?.periodDays ?? 30,
    aggregation: chart?.aggregation ?? "avg",
    useGoalColor: !chart?.color,
    color: hexColor(chart?.color ?? "#8b7cf6"),
  };
}

function draftFromForm(form: ChartForm): ChartDraft {
  return {
    goalId: form.goalId,
    title: form.title.trim().slice(0, 120),
    type: form.type,
    period: form.period,
    periodDays: form.periodDays,
    aggregation: form.aggregation,
    color: form.useGoalColor ? "" : form.color,
  };
}

function validateChartForm(
  form: ChartForm,
  goalType: "binary" | "counter" | "tracker" | "goal" | null,
  goalInput: "toggle" | "time",
): string | null {
  if (!form.goalId) {
    return "Выберите цель или трекер";
  }

  if (
    goalType === "binary" &&
    goalInput === "time" &&
    form.aggregation === "sum"
  ) {
    return "Сумма времени не имеет смысла — используйте среднее или максимум";
  }

  return null;
}

function readInputValue(
  event: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
): string {
  return event.target.value;
}

export function ChartEditorScreen({
  chart,
  close,
}: {
  chart: Chart | null;
  close: () => void;
}): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const goals = snapshot.goals;
  const defaultGoalId =
    goals.find((goal) => goal.status === "active")?.id ?? "";
  const [form, setForm] = useState<ChartForm>(() =>
    chartToForm(chart, defaultGoalId),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedGoal = useMemo(
    () => goals.find((goal) => goal.id === form.goalId) ?? null,
    [form.goalId, goals],
  );

  const validationError = validateChartForm(
    form,
    selectedGoal?.type ?? null,
    selectedGoal?.input ?? "toggle",
  );

  const save = async (): Promise<void> => {
    if (validationError) {
      setError(validationError);
      return;
    }

    setBusy(true);
    try {
      if (chart) {
        await store.updateChart(chart.id, draftFromForm(form));
      } else {
        await store.createChart(draftFromForm(form));
      }

      close();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setBusy(false);
    }
  };

  if (goals.length === 0) {
    return (
      <div className="djp-chart-editor">
        <SectionTitle>Нет целей</SectionTitle>
        <div className="djp-editor-hint">
          Сначала создайте цель или трекер — графики строятся по их значениям.
        </div>
        <Button tone="ghost" onClick={close}>
          Закрыть
        </Button>
      </div>
    );
  }

  return (
    <div className="djp-chart-editor">
      <div className="djp-editor-header">
        <IconButton label="Закрыть" onClick={close}>
          ✕
        </IconButton>
        <div className="djp-editor-title">
          {chart ? "Редактировать график" : "Новый график"}
        </div>
        <Button
          tone="primary"
          disabled={busy || validationError !== null}
          onClick={() => void save()}
        >
          {busy ? "Сохранение…" : "Сохранить"}
        </Button>
      </div>

      {error ? <div className="djp-editor-error">{error}</div> : null}

      <label className="djp-field">
        <span>Название</span>
        <input
          className="djp-input"
          value={form.title}
          maxLength={120}
          placeholder="Например, динамика разминки"
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              title: readInputValue(event),
            }))
          }
        />
      </label>

      <label className="djp-field">
        <span>Цель или трекер</span>
        <select
          className="djp-input"
          value={form.goalId}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              goalId: readInputValue(event),
            }))
          }
        >
          {goals.map((goal) => (
            <option key={goal.id} value={goal.id}>
              {goal.icon} {goal.name}
              {goal.system ? " · система" : goal.status === "archived" ? " · архив" : ""}
            </option>
          ))}
        </select>
      </label>

      <div className="djp-field">
        <span>Визуализация</span>
        <div className="djp-chip-grid">
          {(
            [
              ["heatmap", "Тепловая карта"],
              ["line", "Линия"],
              ["bar", "Столбцы"],
              ["ring", "Кольцо"],
            ] as const
          ).map(([type, label]) => (
            <Chip
              key={type}
              active={form.type === type}
              onClick={() =>
                setForm((current) => ({ ...current, type }))
              }
            >
              {label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="djp-field">
        <span>Период</span>
        <div className="djp-chip-grid">
          {(
            [
              ["custom", 7, "7 дней"],
              ["custom", 14, "14 дней"],
              ["custom", 30, "30 дней"],
              ["custom", 90, "90 дней"],
              ["custom", 365, "365 дней"],
              ["all", 365, "Всё время"],
            ] as const
          ).map(([period, days, label]) => (
            <Chip
              key={`${period}-${days}`}
              active={
                period === "all"
                  ? form.period === "all"
                  : form.period === "custom" &&
                    (form.periodDays || 30) === days
              }
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  period,
                  periodDays: days,
                }))
              }
            >
              {label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="djp-field">
        <span>Агрегация</span>
        <div className="djp-chip-grid">
          {(
            [
              ["sum", "Сумма"],
              ["avg", "Среднее"],
              ["max", "Максимум"],
              ["streak", "Подряд"],
            ] as const
          ).map(([aggregation, label]) => {
            const disabled =
              selectedGoal?.type === "binary" &&
              selectedGoal.input === "time" &&
              aggregation === "sum";

            return (
              <Chip
                key={aggregation}
                active={form.aggregation === aggregation && !disabled}
                disabled={disabled}
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    aggregation,
                  }))
                }
              >
                {label}
              </Chip>
            );
          })}
        </div>
        {validationError ? (
          <div className="djp-field-hint">{validationError}</div>
        ) : null}
      </div>

      <div className="djp-color-field">
        <label className="djp-checkbox">
          <input
            type="checkbox"
            checked={form.useGoalColor}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                useGoalColor: event.currentTarget.checked,
              }))
            }
          />
          <span>Цвет цели</span>
        </label>

        {!form.useGoalColor ? (
          <input
            className="djp-color-input"
            type="color"
            aria-label="Цвет графика"
            value={form.color}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                color: readInputValue(event),
              }))
            }
          />
        ) : null}
      </div>
    </div>
  );
}

export function openChartEditor(store: AppStore, chart: Chart | null): void {
  openDjpModal(store, "График", (close) => (
    <ChartEditorScreen chart={chart} close={close} />
  ));
}
