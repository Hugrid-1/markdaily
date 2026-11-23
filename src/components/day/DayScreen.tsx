import { useCallback, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Notice } from "obsidian";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { useSwipe } from "../../hooks/useSwipe";
import {
  addIsoDays,
  formatLongDate,
  relativeDayLabel,
} from "../../utils/date";
import { errorMessage } from "../../utils/errors";
import { Button, SectionTitle, Skeleton } from "../ui/Primitives";
import { openCalendarModal } from "../ui/CalendarModal";
import { openDjpModal } from "../ui/Modal";
import { openGoalEditor } from "../goals/GoalsEditorModal";
import { TextEditor } from "./TextEditor";
import { PhotoSection } from "../media/PhotoSection";
import { VoiceSection } from "../media/VoiceSection";
import { GoalsSection } from "../goals/GoalsSection";
import { WellbeingSection } from "./WellbeingSection";
import { DaySummary } from "./DaySummary";

export function DayScreen(): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const scrollRef = useRef<HTMLDivElement>(null);
  const day = snapshot.day;
  const date = snapshot.selectedDate;
  const data = day?.data ?? null;

  useEffect(() => {
    if (day?.date !== date) {
      void store.openDay(date, true).catch((error) => {
        new Notice(errorMessage(error), 8_000);
      });
    }
  }, [date, day?.date, store]);

  const move = useCallback(
    (amount: number): void => {
      void store.selectDate(addIsoDays(date, amount)).catch((error) => {
        new Notice(errorMessage(error), 6_000);
      });
    },
    [date, store],
  );

  const handleBackward = useCallback(() => move(-1), [move]);
  const handleForward = useCallback(() => move(1), [move]);

  useSwipe(scrollRef, {
    onBackward: handleBackward,
    onForward: handleForward,
    enabled: data !== null && day?.status === "ready",
  });

  const saveText = useCallback(
    async (body: string): Promise<void> => {
      await store.saveText(body);
    },
    [store],
  );

  const closed = data !== null && data.closedAt !== null;
  const activeGoals = snapshot.goals.filter(
    (goal) => goal.status === "active" && !goal.system,
  );

  const handleWellbeing = useCallback(
    (kind: "mood" | "energy", value: number): void => {
      const current = kind === "mood" ? data?.mood ?? null : data?.energy ?? null;
      const next = current === value ? null : value;
      const patch = kind === "mood" ? { mood: next } : { energy: next };

      void store.setWellbeing(date, patch).catch((error) => {
        new Notice(errorMessage(error), 6_000);
      });
    },
    [data?.mood, data?.energy, date, store],
  );

  const requestReopen = useCallback((): void => {
    openDjpModal(store, "Открыть день заново", (close) => (
      <div className="djp-action-panel">
        <div className="djp-action-panel__hint">
          День снова станет редактируемым, сводка исчезнет до следующего
          завершения.
        </div>
        <Button
          tone="primary"
          size="large"
          onClick={() => {
            close();
            void store.reopenDay(date).catch((error) => {
              new Notice(errorMessage(error), 6_000);
            });
          }}
        >
          Открыть
        </Button>
        <Button tone="ghost" onClick={close}>
          Отмена
        </Button>
      </div>
    ));
  }, [date, store]);

  const closeDay = useCallback((): void => {
    void store.closeDay(date).catch((error) => {
      new Notice(errorMessage(error), 8_000);
    });
  }, [date, store]);

  return (
    <div
      className="djp-day-screen"
      ref={scrollRef}
      data-day-status={day?.status ?? "loading"}
    >
      <header className="djp-day-header">
        <div>
          <div className="djp-day-heading">
            {relativeDayLabel(date, snapshot.today)}
          </div>
          <div className="djp-day-date">{formatLongDate(date)}</div>
        </div>

        <div className="djp-day-nav" aria-label="Навигация по дням">
          <Button size="large" onClick={() => move(-1)} aria-label="Вчера">
            ←
          </Button>
          <Button size="large" onClick={() => void store.selectDate(snapshot.today)}>
            Сегодня
          </Button>
          <Button size="large" onClick={() => move(1)} aria-label="Завтра">
            →
          </Button>
          <Button
            size="large"
            onClick={() => openCalendarModal(store, (selected) => void store.selectDate(selected))}
            aria-label="Открыть календарь"
          >
            🗓
          </Button>
        </div>
      </header>

      {day?.status === "error" && data === null ? (
        <div className="djp-day-error">
          <div>{day.error ?? "Не удалось загрузить заметку"}</div>
          <Button
            tone="primary"
            size="large"
            onClick={() => void store.openDay(date, true).catch((error) => {
              new Notice(errorMessage(error), 6_000);
            })}
          >
            Повторить
          </Button>
        </div>
      ) : data === null ? (
        <div className="djp-day-skeleton">
          <Skeleton lines={3} />
          <Skeleton lines={2} />
          <Skeleton lines={4} />
        </div>
      ) : (
        <>
          {closed ? (
            <DaySummary
              data={data}
              goals={activeGoals}
              onReopen={requestReopen}
            />
          ) : null}

          <TextEditor
            store={store}
            date={data.date}
            body={data.body}
            status={day?.status ?? "ready"}
            readOnly={closed}
            onSave={saveText}
          />

          <div className="djp-section">
            <SectionTitle>Медиа</SectionTitle>
            <PhotoSection data={data} />
            <VoiceSection data={data} />
          </div>

          <div className="djp-section">
            <div className="djp-section-heading">
              <SectionTitle>Цели и трекеры</SectionTitle>
              <Button size="large" onClick={() => openGoalEditor(store)}>
                Настроить
              </Button>
            </div>
            <GoalsSection data={data} locked={closed} />
          </div>

          <div className="djp-section">
            <WellbeingSection
              mood={data.mood}
              energy={data.energy}
              locked={closed}
              onSelect={handleWellbeing}
            />
          </div>

          {!closed ? (
            <div className="djp-day-close-bar">
              <Button tone="primary" size="large" onClick={closeDay}>
                ✅ Завершить день
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
