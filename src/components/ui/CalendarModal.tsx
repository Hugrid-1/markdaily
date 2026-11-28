import { useState } from "react";
import type { ReactNode } from "react";
import type { AppStore } from "../../data/store";
import { useAppSnapshot } from "../ui/DjpProvider";
import { IconButton } from "../ui/Primitives";
import { openDjpModal } from "./Modal";
import {
  formatLongDate,
  monthCalendarMatrix,
  monthOf,
  shiftIsoMonths,
  yearOf,
} from "../../utils/date";
import { RU_WEEKDAYS } from "../../constants";
import { t } from "../../i18n";

function CalendarPanel({
  onSelect,
}: {
  onSelect: (date: string) => void;
}): ReactNode {
  const snapshot = useAppSnapshot();
  const [visibleDate, setVisibleDate] = useState(snapshot.selectedDate);
  const [year, month] = [yearOf(visibleDate), monthOf(visibleDate)];
  const cells = monthCalendarMatrix(year, month);

  return (
    <div className="djp-calendar">
      <div className="djp-calendar__nav">
        <IconButton
          label={t("calendar.prevMonth")}
          onClick={() => setVisibleDate(shiftIsoMonths(visibleDate, -1))}
        >
          ←
        </IconButton>
        <div className="djp-calendar__title">
          {formatLongDate(`${year}-${String(month).padStart(2, "0")}-01`)}
        </div>
        <IconButton
          label={t("calendar.nextMonth")}
          onClick={() => setVisibleDate(shiftIsoMonths(visibleDate, 1))}
        >
          →
        </IconButton>
      </div>

      <div className="djp-calendar__weekdays" aria-hidden="true">
        {RU_WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <div className="djp-calendar__grid" role="grid">
        {cells.map((cell) => {
          const isSelected = cell.iso === snapshot.selectedDate;
          const isToday = cell.iso === snapshot.today;

          return (
            <button
              key={cell.iso}
              type="button"
              role="gridcell"
              aria-current={isToday ? "date" : undefined}
              className={[
                "djp-calendar__day",
                cell.inMonth ? "" : "is-adjacent",
                isSelected ? "is-selected" : "",
                isToday ? "is-today" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => {
                onSelect(cell.iso);
                setVisibleDate(cell.iso);
              }}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

    </div>
  );
}

export function openCalendarModal(
  store: AppStore,
  onSelect: (date: string) => void,
): void {
  openDjpModal(store, t("calendar.title"), (close) => (
    <CalendarPanel
      onSelect={(date) => {
        onSelect(date);
        close();
      }}
    />
  ));
}
