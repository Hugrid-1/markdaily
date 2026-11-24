import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { DayData, Goal } from "../../types";
import { goalIsCompleted } from "../../goals/normalize";
import { Button } from "../ui/Primitives";
import { ProgressRing } from "../ui/ProgressRing";
import { energyFace, moodFace } from "./day-faces";
import { DayFlame } from "./DayFlame";
import { flameTier } from "./flame";

export interface DaySummaryBodyProps {
  data: DayData;
  goals: Goal[];
  /** Ignition right after a successful close: ring cascade + flame. */
  ignite?: boolean;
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
}: DaySummaryBodyProps): ReactNode {
  const completed = goals.filter((goal) =>
    goalIsCompleted(goal, data.goals[goal.id] ?? null),
  ).length;
  const ratio = goals.length > 0 ? completed / goals.length : 0;
  const tier = flameTier(goals.length, ratio);

  // Long-term goals («цель» с накоплением), выполненные в этот день.
  const longTermDone = goals.filter(
    (goal) =>
      goal.type === "goal" &&
      goalIsCompleted(goal, data.goals[goal.id] ?? null),
  );

  // Ring cascade: dots fill from 0 with their built-in staggered delays.
  const [displayedRatio, setDisplayedRatio] = useState(ignite ? 0 : ratio);

  useEffect(() => {
    if (!ignite) {
      setDisplayedRatio(ratio);
      return;
    }
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setDisplayedRatio(ratio));
    });
    return () => cancelAnimationFrame(frame);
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
          выполнено {completed} из {goals.length}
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
              style={
                {
                  color: goal.color,
                  borderColor: goal.color,
                } as CSSProperties
              }
            >
              🏆 {goal.name}
            </span>
          ))}
        </div>
      ) : null}

      <dl className="djp-day-summary__facts">
        <div className="djp-day-summary__fact">
          <dt>Настроение</dt>
          <dd>{moodFace(data.mood)}</dd>
        </div>
        <div className="djp-day-summary__fact">
          <dt>Энергия</dt>
          <dd>{energyFace(data.energy)}</dd>
        </div>
        <div className="djp-day-summary__fact">
          <dt>Фото</dt>
          <dd>{data.photos.length}</dd>
        </div>
        <div className="djp-day-summary__fact">
          <dt>Аудио</dt>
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

interface DaySummaryProps {
  data: DayData;
  goals: Goal[];
  onReopen: () => void;
  /** True right after the closing ritual: ignition scene + live region. */
  ignite?: boolean;
  /** Focus target after the celebrate scene. */
  innerRef?: (element: HTMLElement | null) => void;
}

export function DaySummary({
  data,
  goals,
  onReopen,
  ignite = false,
  innerRef,
}: DaySummaryProps): ReactNode {
  const completed = goals.filter((goal) =>
    goalIsCompleted(goal, data.goals[goal.id] ?? null),
  ).length;

  const closedAt = data.closedAt ? new Date(data.closedAt) : null;
  const closedLabel =
    closedAt && !Number.isNaN(closedAt.getTime())
      ? closedAt.toLocaleTimeString("ru-RU", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

  return (
    <section
      ref={innerRef}
      className={`djp-day-summary${ignite ? " is-ignite" : ""}`}
      aria-label="Сводка завершённого дня"
      tabIndex={-1}
      data-day-summary=""
    >
      {/* Итог для скринридеров; декоративные частицы aria-hidden. */}
      <span className="sr-only" aria-live="polite">
        {ignite
          ? `День завершён. Выполнено ${completed} из ${goals.length}.`
          : ""}
      </span>

      <header className="djp-day-summary__head">
        <div>
          <div className="djp-day-summary__title">День завершён</div>
          {closedLabel ? (
            <div className="djp-day-summary__time">закрыт в {closedLabel}</div>
          ) : null}
        </div>
        <Button size="large" onClick={onReopen}>
          Изменить
        </Button>
      </header>

      <DaySummaryBody data={data} goals={goals} ignite={ignite} />
    </section>
  );
}
