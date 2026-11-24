import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Notice } from "obsidian";
import type { Goal, GoalValue } from "../../types";
import {
  formatDuration,
  goalIsCompleted,
  goalValueDisplay,
} from "../../goals/normalize";
import { goalTypeIcon, goalTypeLabel } from "../../goals/presentation";
import { isGoalScheduledOn } from "../../goals/schedule";
import { useDjpContext } from "../ui/DjpProvider";
import { ProgressRing } from "../ui/ProgressRing";
import { useHold } from "../../hooks/useHold";
import { openDjpModal } from "../ui/Modal";
import { TimePickerPanel } from "../ui/TimePickerPanel";
import { Button, Chip } from "../ui/Primitives";
import { errorMessage } from "../../utils/errors";
import { cn } from "../../utils/classnames";
import { isFiniteNumber } from "../../utils/numbers";

interface GoalCardProps {
  goal: Goal;
  value: GoalValue | null | undefined;
  date: string;
  /** Read-only day: static facts, no interactive controls at all. */
  readOnly?: boolean;
}

function DurationPicker({
  initialMinutes,
  close,
  onSave,
}: {
  initialMinutes: number;
  close: () => void;
  onSave: (minutes: number) => Promise<void>;
}): ReactNode {
  const [hours, setHours] = useState(String(Math.floor(initialMinutes / 60)));
  const [minutes, setMinutes] = useState(String(initialMinutes % 60));
  const [busy, setBusy] = useState(false);

  const total =
    (Number(hours.replace(",", ".")) || 0) * 60 +
    (Number(minutes.replace(",", ".")) || 0);

  const save = async (): Promise<void> => {
    setBusy(true);
    try {
      await onSave(Math.max(0, Math.round(total)));
      close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="djp-duration-picker">
      <div className="djp-duration-fields">
        <label className="djp-field">
          <span>Часы</span>
          <input
            className="djp-input"
            inputMode="numeric"
            value={hours}
            onChange={(event) => setHours(event.currentTarget.value)}
          />
        </label>
        <label className="djp-field">
          <span>Минуты</span>
          <input
            className="djp-input"
            inputMode="numeric"
            value={minutes}
            onChange={(event) => setMinutes(event.currentTarget.value)}
          />
        </label>
      </div>

      <div className="djp-toggle-row">
        {[15, 30, 60].map((amount) => (
          <Chip
            key={amount}
            onClick={() => setMinutes(String((Number(minutes) || 0) + amount))}
          >
            +{amount} мин
          </Chip>
        ))}
        <Chip onClick={() => setMinutes("0")}>Сброс</Chip>
      </div>

      <Button
        tone="primary"
        size="large"
        disabled={busy || total <= 0}
        onClick={() => void save()}
      >
        Сохранить ({formatDuration(total)})
      </Button>
      <Button tone="ghost" onClick={close} disabled={busy}>
        Отмена
      </Button>
    </div>
  );
}

export function GoalCard({ goal, value, date, readOnly = false }: GoalCardProps): ReactNode {
  const { store } = useDjpContext();
  const completed = goalIsCompleted(goal, value);
  const display = goalValueDisplay(goal, value);
  const numeric = isFiniteNumber(value) ? value : null;
  const target = goal.target ?? null;
  const ratio =
    target && target > 0 && numeric !== null
      ? Math.min(1, numeric / target)
      : completed
        ? 1
        : 0;

  const safeRun = async (operation: () => Promise<void>): Promise<void> => {
    try {
      await operation();
    } catch (error) {
      new Notice(errorMessage(error), 6_000);
    }
  };

  const plus = useHold({
    onRepeat: () =>
      void safeRun(() => store.incrementGoal(date, goal.id, 1)),
    hapticsEnabled: store.isHapticsEnabled(),
  });

  const minus = useHold({
    onRepeat: () =>
      void safeRun(() => store.incrementGoal(date, goal.id, -1)),
    disabled: numeric === null || numeric <= 0,
    hapticsEnabled: store.isHapticsEnabled(),
  });

  const toggle = (): void => {
    void safeRun(() => store.incrementGoal(date, goal.id, 1));
  };

  const openTimePicker = (): void => {
    openDjpModal(store, `Время · ${goal.name}`, (close) => (
      <TimePickerPanel
        value={typeof value === "string" ? value : ""}
        close={close}
        onSave={async (next) => {
          await store.setBinaryValue(date, goal.id, next);
        }}
        onClear={async () => {
          await store.setBinaryValue(date, goal.id, null);
        }}
      />
    ));
  };

  const isBinary = goal.type === "binary";
  const isEnumTracker = goal.type === "tracker" && goal.format === "enum";
  const isTimeTracker = goal.type === "tracker" && goal.format === "time";
  const isLongTerm = goal.type === "goal";
  const showCounter = goal.type === "counter" || goal.type === "tracker" || isLongTerm;
  const offSchedule = !isGoalScheduledOn(goal, date);

  const openDurationPicker = (): void => {
    openDjpModal(store, `Длительность · ${goal.name}`, (close) => (
      <DurationPicker
        initialMinutes={numeric ?? 0}
        close={close}
        onSave={async (minutes) => {
          await store.setGoalValue(date, goal.id, minutes);
        }}
      />
    ));
  };

  const pickEnumValue = (enumValue: string): void => {
    void safeRun(async () => {
      await store.setGoalValue(
        date,
        goal.id,
        value === enumValue ? null : enumValue,
      );
    });
  };

  return (
    <article
      className={`djp-goal-card${completed ? " is-complete" : ""}${readOnly ? " is-readonly" : ""}${offSchedule ? " is-offschedule" : ""}`}
      style={
        {
          "--goal-color": goal.color,
          "--goal-tint": `${goal.color}22`,
        } as CSSProperties
      }
      data-goal-type={goal.type}
    >
      <div className="djp-goal-icon" aria-hidden="true">
        {goal.icon || "★"}
      </div>

      <div className="djp-goal-main">
        <div className="djp-goal-name">{goal.name}</div>
        <div className="djp-goal-meta">
          <span className="djp-goal-type-icon" aria-hidden="true">
            {goalTypeIcon(goal)}
          </span>
          {goalTypeLabel(goal)}
          {goal.target !== null ? ` · цель ${goal.target}` : ""}
          {goal.step !== null ? ` · шаг ${goal.step}` : ""}
        </div>

        {goal.note ? <div className="djp-goal-note">{goal.note}</div> : null}
        {offSchedule ? (
          <div className="djp-goal-offschedule">не по расписанию</div>
        ) : null}
      </div>

      {goal.type === "counter" ? (
        <ProgressRing
          ratio={ratio}
          color={goal.color}
          label={`${Math.round(ratio * 100)}%`}
        />
      ) : null}

      {readOnly ? (
        <div className="djp-goal-static">
          {isBinary ? (
            <span
              className={cn(
                "djp-goal-static__status",
                completed ? "is-done" : "",
              )}
            >
              {completed
                ? goal.input === "time" && typeof value === "string"
                  ? `выполнено в ${value}`
                  : "выполнено"
                : "не отмечено"}
            </span>
          ) : isEnumTracker ? (
            <span className="djp-goal-static__value">
              {typeof value === "string" && value ? value : "—"}
            </span>
          ) : (
            <span className="djp-goal-static__value">
              <strong>{display}</strong>
              {goal.target !== null ? (
                <span className="djp-goal-static__target">
                  {" "}
                  из {goal.target}
                  {goal.unit ? ` ${goal.unit}` : ""}
                </span>
              ) : null}
            </span>
          )}
        </div>
      ) : (
        <div className="djp-goal-actions">
          {isBinary ? (
            <button
              type="button"
              className={`djp-check${completed ? " is-on" : ""}`}
              aria-pressed={completed}
              aria-label={`${completed ? "Отменить" : "Отметить"}: ${goal.name}`}
              onClick={goal.input === "time" ? openTimePicker : toggle}
            >
              {goal.input === "time" ? display : "✓"}
            </button>
          ) : null}

          {isEnumTracker ? (
            <div className="djp-enum-chips">
              {goal.enumValues.map((enumValue) => (
                <Chip
                  key={enumValue}
                  active={value === enumValue}
                  onClick={() => pickEnumValue(enumValue)}
                >
                  {enumValue}
                </Chip>
              ))}
            </div>
          ) : null}

          {showCounter && !isEnumTracker ? (
            <>
              <button
                type="button"
                className="djp-step"
                aria-label={`Уменьшить ${goal.name}`}
                onPointerDown={minus.onPointerDown}
                onPointerUp={minus.onPointerUp}
                onPointerCancel={minus.onPointerUp}
                onClick={minus.onClick}
              >
                −
              </button>
              {isTimeTracker ? (
                <button
                  type="button"
                  className="djp-goal-value djp-goal-value--button"
                  aria-label={`Изменить длительность: ${goal.name}`}
                  onClick={openDurationPicker}
                >
                  <strong>{display}</strong>
                </button>
              ) : (
                <div className="djp-goal-value">
                  {goal.type === "counter" || isLongTerm ? (
                    <>
                      <strong>{display}</strong>
                      <span className="djp-goal-target">
                        {" "}
                        из {target ?? 0}
                        {goal.unit ? ` ${goal.unit}` : ""}
                      </span>
                    </>
                  ) : (
                    <strong>{display}</strong>
                  )}
                </div>
              )}
              <button
                type="button"
                className="djp-step djp-step--primary"
                aria-label={`Увеличить ${goal.name}`}
                style={
                  { "--goal-color": goal.color } as CSSProperties
                }
                onPointerDown={plus.onPointerDown}
                onPointerUp={plus.onPointerUp}
                onPointerCancel={plus.onPointerUp}
                onClick={plus.onClick}
              >
                +
              </button>
            </>
          ) : null}
        </div>
      )}
    </article>
  );
}
