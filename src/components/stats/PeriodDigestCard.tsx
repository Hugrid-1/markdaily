import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { formatPercentDelta } from "../../stats/delta";
import type { PeriodDigest } from "../../stats/digest";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { Chip, Skeleton } from "../ui/Primitives";
import { cn } from "../../utils/classnames";

import { t } from "../../i18n";
function windows(): Array<{ days: number; label: string }> {
  return [
    { days: 7, label: t("digest.week") },
    { days: 30, label: t("digest.month") },
    { days: 90, label: t("digest.days90") },
    { days: 365, label: t("digest.year") },
  ];
}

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
    <section className="djp-digest-card" aria-label={t("digest.aria")}>
      <header className="djp-digest-card__head">
        <div className="djp-digest-card__title">{t("digest.title")}</div>
        <div
          className="djp-digest-card__windows"
          role="group"
          aria-label={t("digest.lengthAria")}
        >
          {windows().map((window) => (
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
          {t("digest.failed")}
        </div>
      ) : (
        <>
          <div className="djp-digest-card__main">
            <strong>{Math.round(digest.completionPercent)}%</strong>
            <div>
              <div>{t("digest.completionCaption")}</div>
              {delta ? (
                <em
                  className={cn(
                    "djp-metric-delta",
                    delta.startsWith("▲") && "is-up",
                    delta.startsWith("▼") && "is-down",
                  )}
                >
                  {t("digest.vsPrevious", { delta })}
                </em>
              ) : null}
            </div>
          </div>

          <ul className="djp-digest-card__facts">
            <li>{t("digest.perfectDays", { count: digest.perfectDays })}</li>
            <li>{t("digest.journalDays", { count: digest.journalDays })}</li>
            {digest.averageMood !== null ? (
              <li>{t("digest.mood", { value: scale(digest.averageMood) })}</li>
            ) : null}
            {digest.averageEnergy !== null ? (
              <li>{t("digest.energy", { value: scale(digest.averageEnergy) })}</li>
            ) : null}
          </ul>

          {digest.topGoals.length > 0 ? (
            <div className="djp-digest-card__row">
              <span className="djp-digest-card__row-label">{t("digest.topLabel")}</span>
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
              <span className="djp-digest-card__row-label">{t("digest.slippingLabel")}</span>
              {digest.slippingGoals.map((goal) => (
                <span
                  key={goal.goalId}
                  className="djp-digest-chip is-down"
                  style={{ color: goal.color, borderColor: goal.color }}
                >
                  {goal.icon} {goal.name} ·{" "}
                  {t("digest.slippingChip", { value: Math.round((goal.previousPercent ?? 0) - goal.percent) })}
                </span>
              ))}
            </div>
          ) : null}

          {digest.streaks.length > 0 ? (
            <div className="djp-digest-card__row">
              <span className="djp-digest-card__row-label">{t("digest.streaksLabel")}</span>
              {digest.streaks.map((goal) => (
                <span
                  key={goal.goalId}
                  className="djp-digest-chip"
                  style={{ color: goal.color, borderColor: goal.color }}
                >
                  {goal.icon} {goal.name} · {t("digest.streakChip", { count: goal.percent })}
                </span>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
