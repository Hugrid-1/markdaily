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
import { isTimeOfDayGoal } from "../../goals/normalize";

import { t } from "../../i18n";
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
    return t("chartEditor.noGoal");
  }

  if (
    goalType === "binary" &&
    goalInput === "time" &&
    form.aggregation === "sum"
  ) {
    return t("chartEditor.sumWarning");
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
        <SectionTitle>{t("chartEditor.noGoalsTitle")}</SectionTitle>
        <div className="djp-editor-hint">
          {t("chartEditor.noGoalsHint")}
        </div>
        <Button tone="ghost" onClick={close}>
          {t("chartEditor.close")}
        </Button>
      </div>
    );
  }

  return (
    <div className="djp-chart-editor">
      <div className="djp-editor-header">
        <IconButton label={t("chartEditor.closeAria")} onClick={close}>
          ✕
        </IconButton>
        <div className="djp-editor-title">
          {chart ? t("chartEditor.editTitle") : t("chartEditor.newTitle")}
        </div>
        <Button
          tone="primary"
          disabled={busy || validationError !== null}
          onClick={() => void save()}
        >
          {busy ? t("common.saving") : t("common.save")}
        </Button>
      </div>

      {error ? <div className="djp-editor-error">{error}</div> : null}

      <label className="djp-field">
        <span>{t("chartEditor.nameLabel")}</span>
        <input
          className="djp-input"
          value={form.title}
          maxLength={120}
          placeholder={t("chartEditor.namePlaceholder")}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              title: readInputValue(event),
            }))
          }
        />
      </label>

      <label className="djp-field">
        <span>{t("chartEditor.goalLabel")}</span>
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
              {goal.system ? t("chartEditor.systemMark") : goal.status === "archived" ? t("chartEditor.archivedMark") : ""}
            </option>
          ))}
        </select>
      </label>

      <div className="djp-field">
        <span>{t("chartEditor.visualLabel")}</span>
        <div className="djp-chip-grid">
          {(
            [
              ["heatmap", t("chartEditor.visualHeatmap")],
              ["line", t("chartEditor.visualLine")],
              ["bar", t("chartEditor.visualBar")],
              ["ring", t("chartEditor.visualRing")],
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
        <span>{t("chartEditor.periodLabel")}</span>
        <div className="djp-chip-grid">
          {(
            [
              ["custom", 7, t("chartEditor.period7")],
              ["custom", 14, t("chartEditor.period14")],
              ["custom", 30, t("chartEditor.period30")],
              ["custom", 90, t("chartEditor.period90")],
              ["custom", 365, t("chartEditor.period365")],
              ["all", 365, t("chartEditor.periodAll")],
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
        <span>{t("chartEditor.aggregationLabel")}</span>
        <div className="djp-chip-grid">
          {(
            [
              ["sum", t("chartEditor.aggregation.sum")],
              ["avg", t("chartEditor.aggregation.avg")],
              ["max", t("chartEditor.aggregation.max")],
              ["streak", t("chartEditor.aggregation.streak")],
            ] as const
          ).map(([aggregation, label]) => {
            const disabled =
              selectedGoal !== null &&
              isTimeOfDayGoal(selectedGoal) &&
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
          <span>{t("chartEditor.goalColorLabel")}</span>
        </label>

        {!form.useGoalColor ? (
          <input
            className="djp-color-input"
            type="color"
            aria-label={t("chartEditor.colorAria")}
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
  openDjpModal(store, t("chartEditor.openTitle"), (close) => (
    <ChartEditorScreen chart={chart} close={close} />
  ));
}
