import { useEffect, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import { Notice } from "obsidian";
import type { TimeFormat } from "../../types";
import {
  DIAL_STEP_DELAY_MS,
  applyClockField,
  applyDialSelection,
  applyNow,
  clockFieldText,
  clockParts,
  clockStateFromValue,
  clockValue,
  dialAngle,
  dialIndexAtPoint,
  dialIndexForHour,
  dialIndexForMinute,
  dialLabelPosition,
  dialLabels,
  nearestRotation,
  parseClockField,
  toggleHalf,
  withDialValue,
  type ClockState,
  type DialStep,
} from "../../utils/clock-dial";
import { useAppSnapshot, useDjpContext } from "./DjpProvider";
import { Button, Chip, IconButton } from "./Primitives";
import { errorMessage } from "../../utils/errors";
import { cn } from "../../utils/classnames";
import { t } from "../../i18n";

/** Half-of-day toggle: AM/PM in 12-hour form, the two 12-hour halves in 24-hour form. */
const HALF_LABELS: Record<TimeFormat, [string, string]> = {
  "24h": ["00–11", "12–23"],
  "12h": ["AM", "PM"],
};

/**
 * Clock-dial picker for the time check-off («Отметка · время»). All value
 * changes go through the pure transitions in utils/clock-dial; this
 * component only renders their results and routes pointer/keyboard input.
 */
export function ClockPickerPanel({
  value,
  onSave,
  onClear,
  close,
}: {
  /** Current stored value (`HH:MM`), empty when the goal has none. */
  value: string;
  onSave: (value: string) => Promise<void>;
  onClear: () => Promise<void>;
  close: () => void;
}): ReactNode {
  const { store } = useDjpContext();
  const format = useAppSnapshot().settings.timeFormat;
  const [state, setState] = useState<ClockState>(() =>
    clockStateFromValue(value),
  );
  const [hourText, setHourText] = useState(() =>
    clockFieldText(state.hour, "hours", format),
  );
  const [minuteText, setMinuteText] = useState(() =>
    clockFieldText(state.minute, "minutes", format),
  );
  const [busy, setBusy] = useState(false);

  const dialRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hoursInputRef = useRef<HTMLInputElement>(null);
  const minutesInputRef = useRef<HTMLInputElement>(null);
  const dragging = useRef(false);
  const lastPreview = useRef<number | null>(null);
  const settleTimer = useRef<number | null>(null);
  // Rotation the hand is drawn at; kept continuous so 330° → 0° is a short
  // step forward, not a sweep back round the dial.
  const drawnRotation = useRef(0);

  const clearSettle = (): void => {
    if (settleTimer.current !== null) {
      window.clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
  };

  useEffect(() => clearSettle, []);

  // After a keyboard pick moved the ring on to minutes, focus follows the
  // selected minute instead of staying on a label that now means 5·index.
  const focusAfterStep = useRef<number | null>(null);
  useEffect(() => {
    const index = focusAfterStep.current;
    focusAfterStep.current = null;
    if (index !== null) {
      labelRefs.current[index]?.focus();
    }
  }, [state.step]);

  const haptic = (): void => {
    if (store.isHapticsEnabled() && typeof navigator.vibrate === "function") {
      navigator.vibrate(8);
    }
  };

  /** Value under a pressed pointer (or an arrow key): shown at once, the
   * step stays so the highlighted label is still readable. */
  const preview = (index: number): void => {
    if (lastPreview.current === index) {
      return;
    }
    lastPreview.current = index;
    haptic();
    setState((current) => withDialValue(current, index));
  };

  /** The value is final: after a short pause an hour pick moves the dial on
   * to minutes. */
  const commit = (index: number): void => {
    clearSettle();
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      setState((current) => applyDialSelection(current, index));
    }, DIAL_STEP_DELAY_MS);
  };

  const indexFromEvent = (
    event: ReactPointerEvent<HTMLDivElement>,
  ): number | null => {
    const element = dialRef.current;
    if (!element) {
      return null;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    // The dial is a square: positions are computed in percent of its box.
    return dialIndexAtPoint(
      ((event.clientX - rect.left) / rect.width) * 100,
      ((event.clientY - rect.top) / rect.height) * 100,
      100,
    );
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (busy || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }
    clearSettle();
    dragging.current = true;
    lastPreview.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    const index = indexFromEvent(event);
    if (index !== null) {
      preview(index);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) {
      return;
    }
    const index = indexFromEvent(event);
    if (index !== null) {
      preview(index);
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) {
      return;
    }
    dragging.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    // Released over the pivot: keep whatever was last highlighted.
    const index = indexFromEvent(event) ?? lastPreview.current;
    if (index !== null) {
      commit(index);
    }
  };

  const onPointerCancel = (): void => {
    dragging.current = false;
  };

  const onLabelKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ): void => {
    if (busy) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      lastPreview.current = null;
      preview(index);
      if (state.step === "hours") {
        // The ring is about to change under the focused label: focus will
        // follow to the minute that is selected now.
        focusAfterStep.current = dialIndexForMinute(state.minute ?? 0);
      }
      commit(index);
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      // Arrows browse the ring one step at a time. Enter confirms, as a tap
      // does, and only then does an hour move the ring on to minutes —
      // otherwise one arrow press would end the browsing of hours.
      event.preventDefault();
      const next = (index + (event.key === "ArrowRight" ? 1 : 11)) % 12;
      lastPreview.current = null;
      preview(next);
      labelRefs.current[next]?.focus();
    }
  };

  const switchStep = (step: DialStep): void => {
    clearSettle();
    setState((current) => ({ ...current, step }));
  };

  const onToggleHalf = (): void => {
    clearSettle();
    haptic();
    setState(toggleHalf);
  };

  const onToggleMode = (): void => {
    clearSettle();
    const mode = state.mode === "dial" ? "input" : "dial";
    if (mode === "input") {
      // The fields start from what the dial shows.
      setHourText(clockFieldText(state.hour, "hours", format));
      setMinuteText(clockFieldText(state.minute, "minutes", format));
    }
    setState({ ...state, mode });
  };

  // The hours field is focused once the input mode is on screen.
  useEffect(() => {
    if (state.mode === "input") {
      hoursInputRef.current?.focus();
      hoursInputRef.current?.select();
    }
  }, [state.mode]);

  const onNow = (): void => {
    clearSettle();
    haptic();
    setState((current) => applyNow(current, new Date()));
  };

  const typeHours = (raw: string): void => {
    setHourText(raw);
    setState((current) =>
      applyClockField(
        current,
        "hours",
        parseClockField(raw, "hours", format),
        format,
      ),
    );
  };

  const typeMinutes = (raw: string): void => {
    setMinuteText(raw);
    setState((current) =>
      applyClockField(
        current,
        "minutes",
        parseClockField(raw, "minutes", format),
        format,
      ),
    );
  };

  const ready = clockValue(state.hour, state.minute);

  const save = async (): Promise<void> => {
    if (ready === null) {
      return;
    }
    setBusy(true);
    try {
      await onSave(ready);
      close();
    } catch (saveError) {
      new Notice(errorMessage(saveError), 8_000);
    } finally {
      setBusy(false);
    }
  };

  const clear = async (): Promise<void> => {
    setBusy(true);
    try {
      await onClear();
      close();
    } catch (clearError) {
      new Notice(errorMessage(clearError), 8_000);
    } finally {
      setBusy(false);
    }
  };

  const labels = dialLabels(state.step, format, state.half);
  const parts = clockParts(state, format);
  const selectedIndex =
    state.step === "hours"
      ? state.hour === null
        ? null
        : dialIndexForHour(state.hour, state.half)
      : state.minute === null
        ? null
        : dialIndexForMinute(state.minute);
  const halfLabels = HALF_LABELS[format];
  const stepCaption = t(
    state.step === "hours" ? "goalCard.hours" : "goalCard.minutes",
  );

  const angle = dialAngle(state);
  if (angle !== null) {
    drawnRotation.current = nearestRotation(drawnRotation.current, angle);
  }

  return (
    <div className="djp-clock">
      <div className="djp-clock__top">
        <div
          className="djp-clock__halves"
          role="group"
          aria-label={t("timePicker.partOfDay")}
        >
          {halfLabels.map((label, index) => {
            const half = index === 0 ? 0 : 1;
            return (
              <Chip
                key={label}
                active={state.half === half}
                disabled={busy}
                onClick={onToggleHalf}
              >
                {label}
              </Chip>
            );
          })}
        </div>
        <IconButton
          label={
            state.mode === "dial"
              ? t("timePicker.inputMode")
              : t("timePicker.dialMode")
          }
          disabled={busy}
          onClick={onToggleMode}
        >
          {state.mode === "dial" ? "⌨" : "🕒"}
        </IconButton>
      </div>

      <div
        className="djp-clock__tablo"
        aria-live={state.mode === "dial" ? "polite" : undefined}
      >
        {state.mode === "dial" ? (
          <>
            <button
              type="button"
              className={cn(
                "djp-clock__part",
                state.step === "hours" && "is-active",
              )}
              aria-label={t("goalCard.hours")}
              disabled={busy}
              onClick={() => switchStep("hours")}
            >
              <span className="djp-clock__digits">{parts.hours}</span>
              <span className="djp-clock__caption" aria-hidden="true">
                {t("goalCard.hours")}
              </span>
            </button>
            <span className="djp-clock__colon" aria-hidden="true">
              :
            </span>
            <button
              type="button"
              className={cn(
                "djp-clock__part",
                state.step === "minutes" && "is-active",
              )}
              aria-label={t("goalCard.minutes")}
              disabled={busy}
              onClick={() => switchStep("minutes")}
            >
              <span className="djp-clock__digits">{parts.minutes}</span>
              <span className="djp-clock__caption" aria-hidden="true">
                {t("goalCard.minutes")}
              </span>
            </button>
          </>
        ) : (
          <>
            <label className="djp-clock__part djp-clock__part--field">
              <input
                ref={hoursInputRef}
                className="djp-clock__input"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                value={hourText}
                aria-label={t("goalCard.hours")}
                aria-invalid={hourText !== "" && state.hour === null}
                disabled={busy}
                onChange={(event) => typeHours(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    minutesInputRef.current?.focus();
                    minutesInputRef.current?.select();
                  }
                }}
              />
              <span className="djp-clock__caption">{t("goalCard.hours")}</span>
            </label>
            <span className="djp-clock__colon" aria-hidden="true">
              :
            </span>
            <label className="djp-clock__part djp-clock__part--field">
              <input
                ref={minutesInputRef}
                className="djp-clock__input"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                value={minuteText}
                aria-label={t("goalCard.minutes")}
                aria-invalid={minuteText !== "" && state.minute === null}
                disabled={busy}
                onChange={(event) => typeMinutes(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void save();
                  }
                }}
              />
              <span className="djp-clock__caption">{t("goalCard.minutes")}</span>
            </label>
          </>
        )}
        {parts.period ? (
          <span className="djp-clock__period">{parts.period}</span>
        ) : null}
      </div>

      {state.mode === "dial" ? (
        <div
          ref={dialRef}
          className="djp-clock__dial"
          role="group"
          aria-label={t("timePicker.dialAria", { step: stepCaption })}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <div
            className={cn("djp-clock__hand", angle !== null && "is-visible")}
            aria-hidden="true"
            style={
              angle === null
                ? undefined
                : {
                    transform: `translateY(-100%) rotate(${drawnRotation.current}deg)`,
                  }
            }
          />
          <div className="djp-clock__pin" aria-hidden="true" />
          {labels.map((label, index) => {
            const { x, y } = dialLabelPosition(index, 100);
            return (
              <button
                key={index}
                ref={(element) => {
                  labelRefs.current[index] = element;
                }}
                type="button"
                className={cn(
                  "djp-clock__label",
                  selectedIndex === index && "is-selected",
                )}
                style={{ left: `${x}%`, top: `${y}%` }}
                aria-pressed={selectedIndex === index}
                disabled={busy}
                // Pointer input is handled on the dial; a bare click (screen
                // readers, automation) still selects, and repeats nothing
                // after a real tap because preview skips the same index.
                onClick={() => {
                  preview(index);
                  commit(index);
                }}
                onKeyDown={(event) => onLabelKeyDown(event, index)}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* «Очистить» sits beside «Сейчас», not between «Отмена» and «Готово»:
          three buttons do not fit one row in every language at 360 px. */}
      <div className="djp-clock__helpers">
        <Chip disabled={busy} onClick={onNow}>
          {t("timePicker.now")}
        </Chip>
        {value ? (
          <Chip
            className="djp-chip--danger"
            disabled={busy}
            onClick={() => void clear()}
          >
            {t("common.clear")}
          </Chip>
        ) : null}
      </div>

      <div className="djp-clock__actions">
        <Button tone="ghost" size="large" disabled={busy} onClick={close}>
          {t("common.cancel")}
        </Button>
        <Button
          tone="primary"
          size="large"
          disabled={busy || ready === null}
          onClick={() => void save()}
        >
          {t("common.done")}
        </Button>
      </div>
    </div>
  );
}
