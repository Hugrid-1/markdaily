import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { DayData, Goal } from "../../types";
import { dayCompletion } from "../../goals/day-completion";
import { clockLabelFromDate } from "../../utils/time";
import { Button } from "../ui/Primitives";
import { ProgressRing } from "../ui/ProgressRing";
import { energyLabel, moodLabel } from "./day-faces";
import { WellbeingIcon } from "./WellbeingIcon";
import { DayFlame } from "./DayFlame";
import { completionStreak } from "../../stats/history";
import { useDjpContext, useAppSnapshot } from "../ui/DjpProvider";
import { t } from "../../i18n";

export interface DaySummaryBodyProps {
  data: DayData;
  goals: Goal[];
  /** goalId → first date the long-term target was reached; the 🏆 badge
   * fires only when that date equals the summary date. */
  achievements?: Record<string, string | null>;
}

export function DaySummaryBody({ data, goals, achievements }: DaySummaryBodyProps): ReactNode {
  // One formula for the whole app: schedule- and skip-aware.
  const completion = dayCompletion(goals, data);
  const completed = completion.completed;
  const planned = completion.planned;
  const ratio = completion.ratio;
  const { store } = useDjpContext();
  const { statsVersion } = useAppSnapshot();
  const [days, setDays] = useState(0);
  useEffect(() => {
    let active = true;
    void store
      .statisticsDays()
      .then((history) => {
        if (active) setDays(completionStreak(history, data.date));
      })
      .catch(() => {
        if (active) setDays(0);
      });
    return () => {
      active = false;
    };
  }, [store, data.date, statsVersion]);

  // Long-term goals whose cumulative target was reached exactly on this
  // date — not on any day with ordinary progress.
  const longTermDone = goals.filter(
    (goal) => goal.type === "goal" && achievements?.[goal.id] === data.date,
  );

  return (
    <div className="djp-day-summary__body">
      {days > 0 && <DayFlame compact days={days} />}
      <div className="djp-day-summary__ring">
        <div className="djp-day-summary__ringwrap">
          <ProgressRing
            size={84}
            segments={56}
            ratio={ratio}
            color="#4cc38a"
            label={
              <span className="djp-ring-value">
                {planned ? Math.round(ratio * 100) + "%" : "—"}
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
          <dd>
            <WellbeingIcon kind="mood" value={data.mood} />
            <span className="djp-sr-only">{moodLabel(data.mood)}</span>
          </dd>
        </div>
        <div className="djp-day-summary__fact">
          <dt>{t("day.summary.energy")}</dt>
          <dd>
            <WellbeingIcon kind="energy" value={data.energy} />
            <span className="djp-sr-only">{energyLabel(data.energy)}</span>
          </dd>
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
        <blockquote className="djp-day-summary__highlight">«{data.highlight}»</blockquote>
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
}: DaySummaryBodyProps & {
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
    closedAt && !Number.isNaN(closedAt.getTime()) ? clockLabelFromDate(closedAt) : "";

  return (
    <section
      ref={innerRef}
      className="djp-day-summary"
      aria-label={t("day.summary.aria")}
      tabIndex={-1}
      data-day-summary=""
    >
      {/* Итог для скринридеров; декоративные частицы aria-hidden. */}
      <span className="djp-sr-only" aria-live="polite">
        {ignite ? t("day.summary.srText", { completed, planned }) : ""}
      </span>

      <header className="djp-day-summary__head">
        <div>
          <div className="djp-day-summary__title">{t("day.summary.title")}</div>
          {closedLabel ? (
            <div className="djp-day-summary__time">
              {t("day.summary.closedAt", { time: closedLabel })}
            </div>
          ) : null}
        </div>
        <Button size="large" onClick={onReopen}>
          {t("streak.reopen")}
        </Button>
      </header>

      <DaySummaryBody data={data} goals={goals} achievements={achievements} />
    </section>
  );
}
