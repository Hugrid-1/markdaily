import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { formatPercentDelta } from "../../stats/delta";
import type { PeriodDigest } from "../../stats/digest";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { Chip, Skeleton } from "../ui/Primitives";
import { cn } from "../../utils/classnames";

const WINDOWS: Array<{ days: number; label: string }> = [
  { days: 7, label: "Неделя" },
  { days: 30, label: "Месяц" },
  { days: 90, label: "90 дней" },
  { days: 365, label: "Год" },
];

function scale(value: number): string {
  return `${Math.round(value * 10) / 10}/5`;
}

export function PeriodDigestCard(): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const [days, setDays] = useState(30);
  const [digest, setDigest] = useState<PeriodDigest | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void store
      .periodDigest(days)
      .then((result) => {
        if (active) {
          setDigest(result);
          setLoading(false);
        }
      })
      .catch((error) => {
        console.error(error);
        if (active) {
          setDigest(null);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [days, store, snapshot.statsVersion]);

  const delta =
    digest?.previousCompletionPercent != null
      ? formatPercentDelta(
          digest.completionPercent,
          digest.previousCompletionPercent,
        )
      : "";

  return (
    <section className="djp-digest-card" aria-label="Итог периода">
      <header className="djp-digest-card__head">
        <div className="djp-digest-card__title">Итог периода</div>
        <div
          className="djp-digest-card__windows"
          role="group"
          aria-label="Длина периода"
        >
          {WINDOWS.map((window) => (
            <Chip
              key={window.days}
              active={days === window.days}
              onClick={() => setDays(window.days)}
            >
              {window.label}
            </Chip>
          ))}
        </div>
      </header>

      {loading && digest === null ? (
        <Skeleton lines={3} />
      ) : digest === null ? (
        <div className="djp-digest-card__empty">
          Не удалось посчитать итог периода
        </div>
      ) : (
        <>
          <div className="djp-digest-card__main">
            <strong>{Math.round(digest.completionPercent)}%</strong>
            <div>
              <div>выполнение целей за период</div>
              {delta ? (
                <em
                  className={cn(
                    "djp-metric-delta",
                    delta.startsWith("▲") && "is-up",
                    delta.startsWith("▼") && "is-down",
                  )}
                >
                  {delta} к прошлому периоду
                </em>
              ) : null}
            </div>
          </div>

          <ul className="djp-digest-card__facts">
            <li>🔥 идеальных дней — {digest.perfectDays}</li>
            <li>📝 дней с записями — {digest.journalDays}</li>
            {digest.averageMood !== null ? (
              <li>😊 настроение — {scale(digest.averageMood)}</li>
            ) : null}
            {digest.averageEnergy !== null ? (
              <li>⚡ энергия — {scale(digest.averageEnergy)}</li>
            ) : null}
          </ul>

          {digest.topGoals.length > 0 ? (
            <div className="djp-digest-card__row">
              <span className="djp-digest-card__row-label">Лучшие</span>
              {digest.topGoals.map((goal) => (
                <span
                  key={goal.goalId}
                  className="djp-digest-chip"
                  style={{ color: goal.color, borderColor: goal.color }}
                >
                  {goal.icon} {goal.name} · {Math.round(goal.percent)}%
                </span>
              ))}
            </div>
          ) : null}

          {digest.slippingGoals.length > 0 ? (
            <div className="djp-digest-card__row">
              <span className="djp-digest-card__row-label">Просели</span>
              {digest.slippingGoals.map((goal) => (
                <span
                  key={goal.goalId}
                  className="djp-digest-chip is-down"
                  style={{ color: goal.color, borderColor: goal.color }}
                >
                  {goal.icon} {goal.name} · ▼−
                  {Math.round((goal.previousPercent ?? 0) - goal.percent)} п.п.
                </span>
              ))}
            </div>
          ) : null}

          {digest.streaks.length > 0 ? (
            <div className="djp-digest-card__row">
              <span className="djp-digest-card__row-label">Серии</span>
              {digest.streaks.map((goal) => (
                <span
                  key={goal.goalId}
                  className="djp-digest-chip"
                  style={{ color: goal.color, borderColor: goal.color }}
                >
                  {goal.icon} {goal.name} · 🔥 {goal.percent} дн.
                </span>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
