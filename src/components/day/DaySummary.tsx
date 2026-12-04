import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { DayData, Goal } from "../../types";
import { dayCompletion } from "../../goals/day-completion";
import { clockLabelFromDate } from "../../utils/time";
import { Button } from "../ui/Primitives";
import { ProgressRing } from "../ui/ProgressRing";
import { energyFace, moodFace } from "./day-faces";
import { DayFlame } from "./DayFlame";
import { flameTier } from "./flame";
import { t } from "../../i18n";

export interface DaySummaryBodyProps {
  data: DayData;
  goals: Goal[];
  /** Ignition right after a successful close: ring cascade + flame. */
  ignite?: boolean;
  /** goalId → first date the long-term target was reached; the 🏆 badge
   * fires only when that date equals the summary date. */
  achievements?: Record<string, string | null>;
}

/**
 * Shared body of the closed-day summary (ring + flame + facts +
 * highlight). Used by DaySummary on the day screen and by the celebrate
 * phase of the closing modal, so the modal visually turns into the
 * summary with the ring staying in place.
 */
export function DaySummaryBody({
  data,
  goals,
  ignite = false,
  achievements,
}: DaySummaryBodyProps): ReactNode {
  // One formula for the whole app: schedule- and skip-aware.
  const completion = dayCompletion(goals, data);
  const completed = completion.completed;
  const planned = completion.planned;
  const ratio = completion.ratio;
  const tier = flameTier(planned, ratio);

  // Long-term goals whose cumulative target was reached exactly on this
  // date — not on any day with ordinary progress.
  const longTermDone = goals.filter(
    (goal) =>
      goal.type === "goal" &&
      achievements?.[goal.id] === data.date,
  );

  // Ring cascade: dots fill from 0 with their built-in staggered delays.
  const [displayedRatio, setDisplayedRatio] = useState(ignite ? 0 : ratio);

  useEffect(() => {
    if (!ignite) {
      setDisplayedRatio(ratio);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setDisplayedRatio(ratio));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [ignite, ratio]);

  return (
    <div
      className={`djp-day-summary__body${ignite ? " is-ignite" : ""}`}
      data-flame-tier={tier}
    >
      <div className="djp-day-summary__ring">
        <div className="djp-day-summary__flameslot" aria-hidden="true">
          <DayFlame total={goals.length} ratio={ratio} ignite={ignite} />
        </div>
        <div className="djp-day-summary__ringwrap">
          <ProgressRing
            size={124}
            segments={56}
            ratio={displayedRatio}
            color="#4cc38a"
            label={
              <span className="djp-ring-value">
                {Math.round(displayedRatio * 100)}%
              </span>
            }
          />
        </div>
        <div className="djp-day-summary__ring-caption">
          {planned > 0
            ? t("day.summary.ringCaption", { completed, planned })
            : t("day.summary.noGoals")}
        </div>
      </div>

      {/* Завершение long-term целей — отдельный акцент цвета цели,
          не смешанный с ежедневным огнём. */}
      {longTermDone.length > 0 ? (
        <div className="djp-day-summary__longterm">
          {longTermDone.map((goal) => (
            <span
              key={goal.id}
              className="djp-day-summary__longterm-badge"
              style={{
                color: goal.color,
                borderColor: goal.color,
              }}
            >
              🏆 {goal.name}
            </span>
          ))}
        </div>
      ) : null}

      <dl className="djp-day-summary__facts">
        <div className="djp-day-summary__fact">
          <dt>{t("day.summary.mood")}</dt>
          <dd>{moodFace(data.mood)}</dd>
        </div>
        <div className="djp-day-summary__fact">
          <dt>{t("day.summary.energy")}</dt>
          <dd>{energyFace(data.energy)}</dd>
        </div>
        <div className="djp-day-summary__fact">
          <dt>{t("day.summary.photo")}</dt>
          <dd>{data.photos.length}</dd>
        </div>
        <div className="djp-day-summary__fact">
          <dt>{t("day.summary.audio")}</dt>
          <dd>{data.audio.length}</dd>
        </div>
      </dl>

      {data.highlight ? (
        <blockquote className="djp-day-summary__highlight">
          «{data.highlight}»
        </blockquote>
      ) : null}
    </div>
  );
}

export function DaySummary({
  data,
  goals,
  onReopen,
  ignite = false,
  innerRef,
  achievements,
}: Omit<DaySummaryBodyProps, "ignite"> & {
  onReopen: () => void;
  ignite?: boolean;
  innerRef?: (element: HTMLElement | null) => void;
}): ReactNode {
  const completion = dayCompletion(goals, data);
  const completed = completion.completed;
  const planned = completion.planned;

  const closedAt = data.closedAt ? new Date(data.closedAt) : null;
  // Wall-clock time in the plugin's time format, not the OS locale format.
  const closedLabel =
    closedAt && !Number.isNaN(closedAt.getTime())
      ? clockLabelFromDate(closedAt)
      : "";

  return (
    <section
      ref={innerRef}
      className={`djp-day-summary${ignite ? " is-ignite" : ""}`}
      aria-label={t("day.summary.aria")}
      tabIndex={-1}
      data-day-summary=""
    >
      {/* Итог для скринридеров; декоративные частицы aria-hidden. */}
      <span className="djp-sr-only" aria-live="polite">
        {ignite
          ? t("day.summary.srText", { completed, planned })
          : ""}
      </span>

      <header className="djp-day-summary__head">
        <div>
          <div className="djp-day-summary__title">{t("day.summary.title")}</div>
          {closedLabel ? (
            <div className="djp-day-summary__time">{t("day.summary.closedAt", { time: closedLabel })}</div>
          ) : null}
        </div>
        <Button size="large" onClick={onReopen}>
          {t("common.edit")}
        </Button>
      </header>

      <DaySummaryBody
        data={data}
        goals={goals}
        ignite={ignite}
        achievements={achievements}
      />
    </section>
  );
}
