import { forms, t } from "../../i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Notice } from "obsidian";
import { useAppSnapshot, useDjpContext, useNav } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { useSwipe } from "../../hooks/useSwipe";
import { addIsoDays, plural } from "../../utils/date";
import { errorMessage } from "../../utils/errors";
import { cn } from "../../utils/classnames";
import { Button, Skeleton } from "../ui/Primitives";
import { openCalendarModal } from "../ui/CalendarModal";
import { openDjpModal } from "../ui/Modal";
import { openGoalEditor } from "../goals/GoalsEditorModal";
import { dayCompletion } from "../../goals/day-completion";
import type { DaySectionId, EditorMode, EditorSize } from "../../types";
import { TextEditor } from "./TextEditor";
import { PhotoSection } from "../media/PhotoSection";
import { VoiceSection } from "../media/VoiceSection";
import { GoalsSection } from "../goals/GoalsSection";
import { WellbeingSection, WellbeingSummary } from "./WellbeingSection";
import { DaySummary } from "./DaySummary";
import { DayCover } from "./DayCover";
import { DaySection } from "./DaySection";
import { openDayCloseModal } from "./DayCloseModal";
import {
  nextSectionOverride,
  resolveSectionCollapsed,
} from "./section-state";
import type { SectionOverrides } from "./section-state";

export function DayScreen(): ReactNode {
  const { store } = useDjpContext();
  const nav = useNav();
  const snapshot = useAppSnapshot();
  const scrollRef = useRef<HTMLDivElement>(null);
  const day = snapshot.day;
  const date = snapshot.selectedDate;
  const data = day?.data ?? null;

  useEffect(() => {
    if (day?.date !== date) {
      void store.openDay(date).catch((error) => {
        new Notice(errorMessage(error), 8_000);
      });
    }
  }, [date, day?.date, store]);

  // Keep the navigation history entry in sync with day-to-day moves
  // (cover arrows, calendar), so Back returns to the actually shown day.
  useEffect(() => {
    nav.patchCurrentSilently({ screen: "day", selectedDate: date });
  }, [nav, date]);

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
    (body: string, expected: string) => store.saveText(body, expected, date),
    [store, date],
  );

  const closed = data !== null && data.closedAt !== null && day?.status !== "saving";
  const activeGoals = snapshot.goals.filter(
    (goal) => goal.status === "active" && !goal.system,
  );
  // The single day engine: cover ring, section summary, close modal and
  // flame all read the same numbers (schedule + skips aware).
  const completion =
    data !== null
      ? dayCompletion(activeGoals, data)
      : null;
  const goalsCompleted = completion?.completed ?? 0;
  const goalsPlanned = completion?.planned ?? 0;

  // Long-term achievements land in the summary only on the exact date
  // the cumulative target was reached.
  const [achievements, setAchievements] = useState<
    Record<string, string | null>
  >({});
  useEffect(() => {
    let active = true;
    void store
      .longTermCompletionDates()
      .then((dates) => {
        if (active) {
          setAchievements(dates);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [store, snapshot.statsVersion, date]);

  // Collapsed sections: user preferences in the editable day; in the
  // closed day sections auto-collapse unless manually expanded — local
  // overrides only, preferences are never rewritten by the read-only mode.
  const [sectionOverrides, setSectionOverrides] = useState<SectionOverrides>(
    {},
  );

  // The animation lives only in the modal. Restore focus on dismissal.
  const [ignite, setIgnite] = useState(false);
  const summaryRef = useRef<HTMLElement | null>(null);

  // Reset per-day local state when switching dates or opening/closing.
  useEffect(() => {
    setSectionOverrides({});
    setIgnite(false);
  }, [date, closed]);

  // After the celebrate scene: focus moves logically to the summary.
  useEffect(() => {
    if (ignite && summaryRef.current) {
      summaryRef.current.focus({ preventScroll: false });
    }
  }, [ignite, closed]);

  const sectionCollapsed = (id: DaySectionId): boolean =>
    data !== null &&
    resolveSectionCollapsed(
      id,
      closed,
      snapshot.settings.daySections,
      sectionOverrides,
    );

  const toggleSection = useCallback(
    (id: DaySectionId): void => {
      const { overrides, preferenceValue } = nextSectionOverride(
        id,
        closed,
        snapshot.settings.daySections,
        sectionOverrides,
      );
      setSectionOverrides(overrides);

      if (!closed) {
        void store
          .saveUiPreferences({
            daySections: {
              ...snapshot.settings.daySections,
              [id]: preferenceValue,
            },
          })
          .catch((error) => {
            new Notice(errorMessage(error), 6_000);
          });
      }
    },
    [closed, sectionOverrides, snapshot.settings.daySections, store],
  );

  const changeEditorSize = useCallback(
    (size: EditorSize): void => {
      void store.saveUiPreferences({ editorSize: size }).catch((error) => {
        new Notice(errorMessage(error), 6_000);
      });
    },
    [store],
  );

  const changeEditorMode = useCallback(
    (value: EditorMode): void => {
      void store.saveUiPreferences({ editorMode: value }).catch((error) => {
        new Notice(errorMessage(error), 6_000);
      });
    },
    [store],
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

  // The sticky shortcut returns to normal flow when it would cover
  // the last editable section and intercept taps on the scales.
  const [showScales, setShowScales] = useState(false);
  const scalesExpanded = data !== null && !closed && !sectionCollapsed("wellbeing");
  useEffect(() => {
    if (!scalesExpanded) return;
    const panel = scrollRef.current?.querySelector('[data-section="wellbeing"]');
    if (!panel) return;
    const win = panel.ownerDocument.defaultView ?? window;
    const observer = new win.IntersectionObserver(([entry]) => {
      setShowScales(!!entry?.isIntersecting);
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [scalesExpanded]);

  const requestReopen = useCallback((): void => {
    openDjpModal(store, t("day.reopen.title"), (close) => (
      <div className="djp-action-panel">
        <div className="djp-action-panel__hint">
          {t("day.reopen.hint")}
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
          {t("day.reopen.confirm")}
        </Button>
        <Button tone="ghost" onClick={close}>
          {t("common.cancel")}
        </Button>
      </div>
    ));
  }, [date, store]);

  // The close ritual: preview modal first, then the joyful scene — never
  // an immediate silent closeDay.
  const closeDay = useCallback((): void => {
    if (!data) {
      return;
    }

    openDayCloseModal({
      store,
      date,
      data,
      goals: activeGoals,
      onCelebrated: () => setIgnite(true),
    });
  }, [activeGoals, data, date, store]);

  const mediaSummary = data
    ? `${data.photos.length} ${plural(data.photos.length, forms("plural.photo"))} · ${data.audio.length} ${plural(data.audio.length, forms("plural.audio"))}`
    : "";
  const goalsSummary = t("day.summary.ringCaption", { completed: goalsCompleted, planned: goalsPlanned });

  return (
    <div
      className={cn(
        "djp-day-screen",
        // The open day reserves bottom clearance on the action bar itself.
        !closed && "djp-day-screen--open",
      )}
      ref={scrollRef}
      data-day-status={day?.status ?? "loading"}
    >
      <ScreenHeader title={t("day.title")} />

      <DayCover
        date={date}
        today={snapshot.today}
        ready={day?.status === "ready" || day?.status === "saving"}
        mood={data?.mood ?? null}
        energy={data?.energy ?? null}
        photosCount={data?.photos.length ?? 0}
        goalsTotal={goalsPlanned}
        goalsCompleted={goalsCompleted}
        closed={closed}
        closedAt={data?.closedAt ?? null}
        onBackward={handleBackward}
        onForward={handleForward}
        onToday={() => void store.selectDate(snapshot.today)}
        onCalendar={() =>
          openCalendarModal(store, (selected) => void store.selectDate(selected))
        }
      />

      {day?.status === "error" && data === null ? (
        <div className="djp-day-error">
          <div>{day.error ?? t("day.error.load")}</div>
          <Button
            tone="primary"
            size="large"
            onClick={() => void store.openDay(date).catch((error) => {
              new Notice(errorMessage(error), 6_000);
            })}
          >
            {t("common.retry")}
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
          {day?.status === "error" && day.error !== t("day.conflict") && (
            <div className="djp-day-error is-warning" role="alert">{day.error}</div>
          )}
          {closed ? (
            <DaySummary
              data={data}
              goals={activeGoals}
              achievements={achievements}
              onReopen={requestReopen}
              ignite={ignite}
              innerRef={(element) => {
                summaryRef.current = element;
              }}
            />
          ) : null}

          {/* key by date: all per-day editor state (draft, dirty flag,
              autosave timer) resets when another day opens — a stale
              draft must never cross a day boundary. */}
          <TextEditor
            key={data.date}
            store={store}
            date={data.date}
            body={data.body}
            status={day?.status ?? "ready"}
            readOnly={closed}
            editorSize={snapshot.settings.editorSize}
            editorMode={snapshot.settings.editorMode}
            onEditorSizeChange={changeEditorSize}
            onEditorModeChange={changeEditorMode}
            onSave={saveText}
          />

          <DaySection
            id="media"
            title={t("day.section.media")}
            summary={mediaSummary}
            collapsed={sectionCollapsed("media")}
            onToggle={() => toggleSection("media")}
          >
            <PhotoSection data={data} readOnly={closed} />
            <VoiceSection data={data} readOnly={closed} />
          </DaySection>

          <DaySection
            id="goals"
            title={t("day.section.goals")}
            summary={goalsSummary}
            collapsed={sectionCollapsed("goals")}
            onToggle={() => toggleSection("goals")}
            actions={
              closed ? undefined : (
                <Button size="large" onClick={() => openGoalEditor(store)}>
                  {t("day.section.configure")}
                </Button>
              )
            }
          >
            <GoalsSection data={data} readOnly={closed} />
          </DaySection>

          <DaySection
            id="wellbeing"
            title={t("day.section.wellbeing")}
            summary={<WellbeingSummary mood={data.mood} energy={data.energy} />}
            collapsed={sectionCollapsed("wellbeing")}
            onToggle={() => toggleSection("wellbeing")}
          >
            <WellbeingSection
              key={data.date}
              collapsed={sectionCollapsed("wellbeing")}
              reduceMotion={snapshot.settings.reduceMotion}
              mood={data.mood}
              energy={data.energy}
              locked={closed}
              readOnly={closed}
              onSelect={handleWellbeing}
            />
          </DaySection>

          {!closed ? (
            <div className={cn("djp-day-close-bar", scalesExpanded && showScales && "is-inline")}>
              {/* Deliberately NOT accent-toned: the close action stays
                  neutral so the accent setting does not repaint it. */}
              <Button size="large" onClick={closeDay}>
                {t("day.close.button")}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
