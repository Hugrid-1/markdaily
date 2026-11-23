import type { CSSProperties, ReactNode } from "react";
import type { DayCardData, Goal, GoalValues } from "../../types";
import { useDjpContext } from "../ui/DjpProvider";
import { vaultResourceUrl } from "../../data/resource";
import { goalIsCompleted } from "../../goals/normalize";
import { formatShortDate } from "../../utils/date";
import { cn } from "../../utils/classnames";

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return Math.abs(hash);
}

function placeholderGradient(date: string): string {
  const hue = hashString(date) % 360;
  const saturation = 42 + (hashString(date) % 18);
  return `linear-gradient(145deg, hsl(${hue} ${saturation}% 30%), hsl(${(hue + 48) % 360} ${saturation - 8}% 20%))`;
}

interface DayCardProps {
  card: DayCardData;
  goals: Goal[];
  animationIndex: number;
  onOpen: (date: string) => void;
}

export function DayCard({
  card,
  goals,
  animationIndex,
  onOpen,
}: DayCardProps): ReactNode {
  const { app } = useDjpContext();
  const photos = card.photos;
  const values: GoalValues = card.values;
  const indicators = goals.filter((goal) => values[goal.id] !== undefined).slice(0, 7);

  const renderThumbMedia = (): ReactNode => {
    const first = photos[0];

    if (!first) {
      return (
        <div
          className="djp-gallery-thumb"
          style={
            { background: placeholderGradient(card.date) } as CSSProperties
          }
        >
          <span className="djp-gallery-date">
            {Number(card.date.slice(-2))}
          </span>
        </div>
      );
    }

    if (photos.length === 1) {
      const url = vaultResourceUrl(app, first);

      return (
        <div className="djp-gallery-thumb">
          {url ? (
            <img src={url} alt="" loading="lazy" decoding="async" />
          ) : null}
        </div>
      );
    }

    return (
      <div
        className="djp-gallery-mosaic"
        aria-label={`Все фото за ${formatShortDate(card.date)}`}
      >
        {photos.map((link) => {
          const url = vaultResourceUrl(app, link);
          if (!url) {
            return null;
          }

          return (
            <div key={link} className="djp-gallery-mosaic__cell">
              <img
                src={url}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <button
      type="button"
      className={cn("djp-gallery-card", card.closed ? "is-closed" : "")}
      aria-label={`Открыть ${card.date}`}
      onClick={() => onOpen(card.date)}
      style={
        {
          "--gallery-delay": `${Math.min(animationIndex, 24) * 25}ms`,
        } as CSSProperties
      }
    >
      <div className="djp-gallery-frame">
        {renderThumbMedia()}

        {photos.length > 0 ? (
          <span className="djp-gallery-daybadge">
            {formatShortDate(card.date)}
          </span>
        ) : null}

        {photos.length > 1 ? (
          <span className="djp-gallery-count">📷 {photos.length}</span>
        ) : null}

        {card.closed ? (
          <span className="djp-gallery-closed" aria-hidden="true">
            ✅
          </span>
        ) : null}
      </div>

      <div className="djp-gallery-meta">
        <div className="djp-gallery-text">
          {card.excerpt || "Пустая запись"}
        </div>

        <div className="djp-gallery-indicators" aria-hidden="true">
          {indicators.map((goal) => {
            const completed = goalIsCompleted(goal, values[goal.id] ?? null);

            return (
              <span
                key={goal.id}
                className={cn(
                  "djp-gallery-dot",
                  completed ? "is-complete" : "is-muted",
                )}
                style={
                  {
                    color: completed ? goal.color : undefined,
                    "--dot-color": goal.color,
                  } as CSSProperties
                }
                title={`${goal.name}: ${completed ? "выполнено" : "не выполнено"}`}
              >
                {goal.icon}
              </span>
            );
          })}
        </div>
      </div>
    </button>
  );
}
