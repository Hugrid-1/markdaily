import type { ReactNode } from "react";
import { SectionTitle } from "../ui/Primitives";
import { cn } from "../../utils/classnames";
import {
  ENERGY_FACES,
  ENERGY_LABELS,
  MOOD_FACES,
  MOOD_LABELS,
} from "./day-faces";

interface WellbeingSectionProps {
  mood: number | null;
  energy: number | null;
  locked: boolean;
  readOnly?: boolean;
  onSelect: (kind: "mood" | "energy", value: number) => void;
}

interface ScaleRowProps {
  title: string;
  value: number | null;
  faces: readonly string[];
  labels: readonly string[];
  accent: string;
  locked: boolean;
  onSelect: (value: number) => void;
}

function ScaleRow({
  title,
  value,
  faces,
  labels,
  accent,
  locked,
  onSelect,
}: ScaleRowProps): ReactNode {
  const activeLabel = value !== null ? labels[value - 1] ?? "" : "";

  return (
    <div className="djp-wellbeing-row">
      <div className="djp-wellbeing-row__head">
        <span className="djp-wellbeing-row__title">{title}</span>
        <span
          className="djp-wellbeing-row__value"
          style={value !== null ? { color: accent } : undefined}
        >
          {activeLabel}
        </span>
      </div>

      <div className="djp-wellbeing-scale" role="radiogroup" aria-label={title}>
        {faces.map((face, index) => {
          const level = index + 1;
          const selected = value === level;

          return (
            <button
              key={level}
              type="button"
              disabled={locked}
              role="radio"
              aria-checked={selected}
              aria-label={`${title}: ${labels[index]}`}
              className={cn(
                "djp-wellbeing-btn",
                selected ? "is-selected" : "",
                locked ? "is-locked" : "",
              )}
              style={
                selected
                  ? {
                      borderColor: accent,
                      backgroundColor: `${accent}22`,
                    }
                  : undefined
              }
              onClick={() => onSelect(level)}
            >
              {face}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Read-only fact line, e.g. `🙂 Хорошо` — hidden when no value chosen. */
function StaticRow({
  title,
  value,
  faces,
  labels,
  accent,
}: {
  title: string;
  value: number | null;
  faces: readonly string[];
  labels: readonly string[];
  accent: string;
}): ReactNode {
  if (value === null) {
    return null;
  }

  const face = faces[value - 1] ?? "—";
  const label = labels[value - 1] ?? "";

  return (
    <div className="djp-wellbeing-static">
      <span className="djp-wellbeing-static__title">{title}</span>
      <span
        className="djp-wellbeing-static__value"
        style={{ color: accent }}
      >
        {face} {label}
      </span>
    </div>
  );
}

export function WellbeingSection({
  mood,
  energy,
  locked,
  readOnly = false,
  onSelect,
}: WellbeingSectionProps): ReactNode {
  if (readOnly) {
    const hasAny = mood !== null || energy !== null;

    return (
      <div className="djp-wellbeing">
        {hasAny ? (
          <>
            <StaticRow
              title="Настроение"
              value={mood}
              faces={MOOD_FACES}
              labels={MOOD_LABELS}
              accent="#e6a23c"
            />
            <StaticRow
              title="Энергия"
              value={energy}
              faces={ENERGY_FACES}
              labels={ENERGY_LABELS}
              accent="#3ab0f0"
            />
          </>
        ) : (
          <div className="djp-wellbeing-static">Самочувствие не отмечено</div>
        )}
      </div>
    );
  }

  return (
    <div className="djp-wellbeing">
      <SectionTitle>Самочувствие</SectionTitle>
      <ScaleRow
        title="Настроение"
        value={mood}
        faces={MOOD_FACES}
        labels={MOOD_LABELS}
        accent="#e6a23c"
        locked={locked}
        onSelect={(value) => onSelect("mood", value)}
      />
      <ScaleRow
        title="Энергия"
        value={energy}
        faces={ENERGY_FACES}
        labels={ENERGY_LABELS}
        accent="#3ab0f0"
        locked={locked}
        onSelect={(value) => onSelect("energy", value)}
      />
    </div>
  );
}
