import type { ReactNode } from "react";
import {
  formatMediumDate,
  formatDateHeading,
  plural,
  relativeDayLabel,
  yearOf,
} from "../../utils/date";
import { forms, intlLocale, t } from "../../i18n";
import { IconButton } from "../ui/Primitives";
import { ProgressRing } from "../ui/ProgressRing";
import { energyLabel, moodLabel } from "./day-faces";
import { WellbeingIcon } from "./WellbeingIcon";

interface DayCoverProps {
  date: string;
  today: string;
  /** false while the day is loading or failed — compact cover without stats */
  ready: boolean;
  mood: number | null;
  energy: number | null;
  photosCount: number;
  goalsTotal: number;
  goalsCompleted: number;
  closed: boolean;
  closedAt: string | null;
  onBackward: () => void;
  onForward: () => void;
  onToday: () => void;
  onCalendar: () => void;
}

function closedTimeLabel(closedAt: string | null): string {
  if (!closedAt) {
    return "";
  }
  const parsed = new Date(closedAt);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toLocaleTimeString(intlLocale(), {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DayCover({
  date,
  today,
  ready,
  mood,
  energy,
  photosCount,
  goalsTotal,
  goalsCompleted,
  closed,
  closedAt,
  onBackward,
  onForward,
  onToday,
  onCalendar,
}: DayCoverProps): ReactNode {
  const heading = formatDateHeading(date);
  const rel = relativeDayLabel(date, today);
  const showYear = yearOf(date) !== yearOf(today);
  const ratio = goalsTotal > 0 ? goalsCompleted / goalsTotal : 0;
  const closedLabel = closedTimeLabel(closedAt);

  return (
    <section
      className={`djp-day-cover${closed ? " djp-day-cover--closed" : ""}`}
      data-mood={ready && mood !== null ? mood : "none"}
      aria-label={t("day.cover.aria")}
    >
      <div className="djp-day-cover__top">
        <div className="djp-day-cover__weekday">{heading.weekday}</div>
        <div className="djp-day-cover__nav" aria-label={t("day.cover.navAria")}>
          <IconButton label={t("day.cover.prev")} onClick={onBackward}>
            ←
          </IconButton>
          <IconButton label={t("day.cover.today")} onClick={onToday}>
            •
          </IconButton>
          <IconButton label={t("day.cover.next")} onClick={onForward}>
            →
          </IconButton>
          <IconButton label={t("day.cover.calendar")} onClick={onCalendar}>
            🗓
          </IconButton>
        </div>
      </div>

      <div className="djp-day-cover__main">
        <div className="djp-day-cover__title">
          <span className="djp-day-cover__day">
            {formatMediumDate(date)}
            {showYear ? (
              <span className="djp-day-cover__year"> · {yearOf(date)}</span>
            ) : null}
          </span>
          <span className="djp-day-cover__rel">{rel}</span>
        </div>

        {ready && !closed && goalsTotal > 0 ? (
          <div className="djp-day-cover__ringbox">
            <ProgressRing
              size={56}
              segments={48}
              ratio={ratio}
              color="var(--djp-accent)"
              label={
                <span className="djp-day-cover__ring-value">
                  {Math.round(ratio * 100)}
                </span>
              }
            />
            <div className="djp-day-cover__ring-caption">
              {t("day.summary.ringCaption", { completed: goalsCompleted, planned: goalsTotal })}
              <span className="djp-day-cover__ring-sub">
                {plural(goalsTotal, forms("plural.goalGenitive"))}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {ready ? (
        <div className="djp-day-cover__stats">
          {closed ? (
            <span className="djp-day-cover__closed">
              {t("day.cover.closed")}{closedLabel ? ` · ${closedLabel}` : ""}
            </span>
          ) : null}
          {mood !== null ? (
            <span className="djp-day-cover__fact">
              <WellbeingIcon kind="mood" value={mood} /> {moodLabel(mood)}
            </span>
          ) : null}
          {energy !== null ? (
            <span className="djp-day-cover__fact">
              <WellbeingIcon kind="energy" value={energy} /> {energyLabel(energy)}
            </span>
          ) : null}
          {photosCount > 0 ? (
            <span className="djp-day-cover__fact">📷 {photosCount} {plural(photosCount, forms("plural.photo"))}</span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
