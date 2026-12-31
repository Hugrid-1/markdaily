import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { t } from "../../i18n";
import {
  WELLBEING_LEVELS,
  energyLabel,
  energyLabels,
  moodLabel,
  moodLabels,
  type WellbeingKind,
} from "./day-faces";
import { WellbeingIcon } from "./WellbeingIcon";
import { useWellbeingMotion } from "./useWellbeingMotion";

interface WellbeingSectionProps {
  mood: number | null;
  energy: number | null;
  locked: boolean;
  readOnly?: boolean;
  collapsed: boolean;
  reduceMotion: boolean;
  onSelect: (kind: WellbeingKind, value: number) => void;
}

function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
  const { key, currentTarget: button } = event;
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
  const row = button.parentElement;
  if (!row) return;
  event.preventDefault();
  const next =
    key === "Home"
      ? row.firstElementChild
      : key === "End"
        ? row.lastElementChild
        : key === "ArrowLeft"
          ? button.previousElementSibling
          : button.nextElementSibling;
  (next as HTMLButtonElement | null)?.focus({ preventScroll: true });
}

function count(level: number) {
  return t("goalsPage.outOf", { total: level, target: 5 });
}

export function WellbeingSection({
  mood,
  energy,
  locked,
  readOnly = false,
  collapsed,
  reduceMotion,
  onSelect,
}: WellbeingSectionProps): ReactNode {
  const { section, respond } = useWellbeingMotion(
    !locked && !readOnly && !collapsed && !reduceMotion,
  );
  function hover(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const button = event.currentTarget;
    const rect = button.getBoundingClientRect();
    respond.current?.(button, "hover", {
      x: Math.max(-1, Math.min(1, ((event.clientX - rect.left) * 2) / rect.width - 1)),
      y: Math.max(-0.9, Math.min(0.9, ((event.clientY - rect.top) * 2) / rect.height - 1)),
    });
  }

  return (
    <div ref={section} className="djp-wellbeing">
      {readOnly && mood === null && energy === null && (
        <div className="djp-wellbeing-static">{t("wellbeing.empty")}</div>
      )}
      {(["mood", "energy"] as const).map((kind) => {
        const isMood = kind === "mood";
        const title = t(isMood ? "wellbeing.title" : "wellbeing.energyTitle");
        const labels = isMood ? moodLabels() : energyLabels();
        const value = isMood ? mood : energy;
        const label = value !== null ? labels[value - 1] : "";
        if (readOnly) {
          if (value === null) return null;
          return (
            <div key={kind} className="djp-wellbeing-static">
              <span className="djp-wellbeing-static__title">{title}</span>
              <span className="djp-wellbeing-static__value">
                <WellbeingIcon kind={kind} value={value} />
                {label}
              </span>
            </div>
          );
        }
        return (
          <div key={kind} className="djp-wellbeing-row" data-kind={kind}>
            <div className="djp-wellbeing-row__head">
              <span className="djp-wellbeing-row__title">{title}</span>
              <span className="djp-wellbeing-row__value" aria-live="polite" aria-atomic="true">
                {value === null ? (
                  "—"
                ) : (
                  <>
                    <span className="djp-wellbeing-row__name">{label}</span>
                    <span className="djp-wellbeing-row__count">{count(value)}</span>
                  </>
                )}
              </span>
            </div>
            <div className="djp-wellbeing-scale" role="group" aria-label={title}>
              {WELLBEING_LEVELS.map((level) => {
                const selected = value === level;
                const name = labels[level - 1];
                return (
                  <button
                    key={level}
                    type="button"
                    className="djp-wellbeing-btn"
                    aria-pressed={selected}
                    aria-label={`${title}: ${name}, ${count(level)}`}
                    disabled={locked}
                    onKeyDown={moveFocus}
                    onPointerEnter={hover}
                    onClick={(event) => {
                      onSelect(kind, level);
                      respond.current?.(event.currentTarget, selected ? "reset" : "pick");
                    }}
                  >
                    <WellbeingIcon kind={kind} value={level} live />
                    <span className="djp-wellbeing-btn__label">{name}</span>
                    {selected && (
                      <svg
                        className="djp-wellbeing-btn__check"
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                      >
                        <path
                          d="M4 8.3 7 11 12 5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WellbeingSummary({ mood, energy }: Pick<WellbeingSectionProps, "mood" | "energy">) {
  if (mood === null && energy === null) return <>—</>;
  return (
    <span className="djp-wellbeing-summary">
      {mood !== null && (
        <span role="img" aria-label={`${t("wellbeing.title")}: ${moodLabel(mood)}`}>
          <WellbeingIcon kind="mood" value={mood} />
          <span>{moodLabel(mood)}</span>
        </span>
      )}
      {energy !== null && (
        <span role="img" aria-label={`${t("wellbeing.energyTitle")}: ${energyLabel(energy)}`}>
          <WellbeingIcon kind="energy" value={energy} />
          <span>{energyLabel(energy)}</span>
        </span>
      )}
    </span>
  );
}
