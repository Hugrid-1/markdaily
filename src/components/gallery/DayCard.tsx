import { useMemo } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { DayCardData, Goal, GoalValues } from "../../types";
import { useDjpContext } from "../ui/DjpProvider";
import { vaultResourceUrl } from "../../data/resource";
import { goalIsCompleted } from "../../goals/normalize";
import { formatShortDate } from "../../utils/date";
import { cn } from "../../utils/classnames";
import { mosaicLayout } from "./mosaic";

import { t } from "../../i18n";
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
  const values: GoalValues = card.values;
  const indicators = goals.filter((goal) => values[goal.id] !== undefined).slice(0, 7);

  // Resolve once per card render: unresolvable links are skipped and the
  // hero-mosaic layout is rebuilt from what is actually displayable.
  const layout = useMemo(
    () =>
      mosaicLayout(card.photos, (link) => vaultResourceUrl(app, link)),
    [app, card.photos],
  );

  const renderThumbMedia = (): ReactNode => {
    if (layout.mode === "empty") {
      return (
        <div
          className="djp-gallery-thumb"
          style={{ background: placeholderGradient(card.date) }}
        >
          <span className="djp-gallery-date">
            {Number(card.date.slice(-2))}
          </span>
        </div>
      );
    }

    if (layout.mode === "single") {
      const url = layout.hero ? vaultResourceUrl(app, layout.hero) : null;

      return (
        <div className="djp-gallery-thumb">
          {url ? (
            <img src={url} alt="" loading="lazy" decoding="async" />
          ) : null}
        </div>
      );
    }

    // duo / trio / quad: hero on the left (⅔ width, full height) plus a
    // right column of tiles. Flex layout guarantees no empty tracks for
    // any tile count.
    return (
      <div
        className={cn(
          "djp-hero-mosaic",
          `djp-hero-mosaic--${layout.tiles.length}`,
        )}
        aria-label={t("gallery.allPhotosAria", { date: formatShortDate(card.date) })}
      >
        <div className="djp-hero-mosaic__hero">
          {layout.hero ? (
            <img
              src={vaultResourceUrl(app, layout.hero) ?? undefined}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : null}
        </div>

        <div className="djp-hero-mosaic__column">
          {layout.tiles.map((link, index) => {
            const url = vaultResourceUrl(app, link);
            const isLast = index === layout.tiles.length - 1;
            const showExtra = isLast && layout.extra > 0;

            return (
              <div key={link} className="djp-hero-mosaic__cell">
                {url ? (
                  <img src={url} alt="" loading="lazy" decoding="async" />
                ) : null}

                {showExtra ? (
                  <span className="djp-hero-mosaic__more">+{layout.extra}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <button
      type="button"
      className={cn("djp-gallery-card", card.closed ? "is-closed" : "")}
      aria-label={t("gallery.openCardAria", { date: card.date })}
      onClick={() => onOpen(card.date)}
      style={
        {
          "--gallery-delay": `${Math.min(animationIndex, 24) * 25}ms`,
        } as CSSProperties
      }
    >
      <div className="djp-gallery-frame">
        {renderThumbMedia()}

        {card.photos.length > 0 ? (
          <span className="djp-gallery-daybadge">
            {formatShortDate(card.date)}
          </span>
        ) : null}

        {card.photos.length > 1 ? (
          <span className="djp-gallery-count">📷 {card.photos.length}</span>
        ) : null}

        {card.closed ? (
          <span className="djp-gallery-closed" aria-hidden="true">
            ✅
          </span>
        ) : null}
      </div>

      <div className="djp-gallery-meta">
        <div className="djp-gallery-text">
          {card.excerpt || t("gallery.emptyEntry")}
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
                title={t("gallery.goalTitle", { name: goal.name, status: completed ? t("gallery.goalDone") : t("gallery.goalNotDone") })}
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
