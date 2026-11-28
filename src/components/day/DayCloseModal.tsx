import { Modal } from "obsidian";
import { useEffect, useReducer, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createElement } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import type { AppStore } from "../../data/store";
import type { DayData, Goal } from "../../types";
import { HIGHLIGHT_MAX_LENGTH } from "../../data/day-schema";
import { dayCompletion } from "../../goals/day-completion";
import { errorMessage } from "../../utils/errors";
import { DjpProvider } from "../ui/DjpProvider";
import { ProgressRing } from "../ui/ProgressRing";
import { Button } from "../ui/Primitives";
import { energyFace, energyLabel, moodFace, moodLabel } from "./day-faces";
import {
  CELEBRATE_AUTO_CLOSE_MS,
  ritualBusy,
  ritualInitial,
  ritualNext,
} from "./close-ritual";
import { t } from "../../i18n";
import { DaySummaryBody } from "./DaySummary";

interface DayCloseFormProps {
  store: AppStore;
  date: string;
  data: DayData;
  goals: Goal[];
  onCelebrated: () => void;
  close: () => void;
}

function DayCloseForm({
  store,
  date,
  data,
  goals,
  onCelebrated,
  close,
}: DayCloseFormProps): ReactNode {
  const [ritual, dispatch] = useReducer(ritualNext, ritualInitial);
  const [draft, setDraft] = useState(data.highlight ?? "");
  const [streakLine, setStreakLine] = useState<string | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const celebrateTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (celebrateTimer.current !== null) {
        window.clearTimeout(celebrateTimer.current);
      }
    },
    [],
  );

  // Same engine as the cover ring and the summary — schedule and skips
  // aware. Skipped goals are shown as their own neutral line.
  const completion = dayCompletion(goals, data);
  const completed = completion.completed;
  const planned = completion.planned;
  const ratio = completion.ratio;
  const uncompleted = completion.plannedGoals.filter(
    (goal) => !completion.completedGoals.some((done) => done.id === goal.id),
  );
  const busy = ritualBusy(ritual);

  // Series line under the celebrate title: prefer the perfect-day streak,
  // fall back to the journaling streak; shown from two days on.
  useEffect(() => {
    if (ritual.phase !== "celebrate") {
      return;
    }
    let active = true;
    void store
      .overallSummary()
      .then((summary) => {
        if (!active) {
          return;
        }
        if (summary.perfectStreak >= 2) {
          setStreakLine(t("ritual.streakPerfect", { n: summary.perfectStreak }));
        } else if (summary.journalStreak >= 2) {
          setStreakLine(t("ritual.streakJournal", { n: summary.journalStreak }));
        } else {
          setStreakLine(null);
        }
      })
      .catch(() => {
        setStreakLine(null);
      });
    return () => {
      active = false;
    };
  }, [ritual.phase, store]);

  const confirm = async (): Promise<void> => {
    if (ritual.phase !== "form") {
      return;
    }

    dispatch({ type: "confirm" });

    try {
      // One day mutation: closedAt + highlight (empty → null clears).
      await store.closeDay(date, { highlight: draftRef.current });
      dispatch({ type: "succeeded" });

      // The scene stays open until «Ок»; auto-dismiss only as a fallback.
      celebrateTimer.current = window.setTimeout(() => {
        dismissCelebrate();
      }, CELEBRATE_AUTO_CLOSE_MS);
    } catch (error) {
      dispatch({ type: "failed", message: errorMessage(error) });
    }
  };

  const dismissCelebrate = (): void => {
    if (celebrateTimer.current !== null) {
      window.clearTimeout(celebrateTimer.current);
      celebrateTimer.current = null;
    }
    onCelebrated();
    close();
  };

  // ── celebrate: the modal turns into the day summary ───────────────────
  if (ritual.phase === "celebrate") {
    const closed = store.getSnapshot().day?.data ?? data;
    const celebrateTitle =
      planned > 0 && completed === planned
        ? t("ritual.celebrate.perfect")
        : planned === 0
          ? t("ritual.celebrate.empty")
          : t("ritual.celebrate.done");

    return (
      <div className="djp-close-ritual is-celebrate">
        <div className="djp-close-ritual__scene" aria-live="polite">
          <div className="djp-close-ritual__scene-title">{celebrateTitle}</div>
          {streakLine ? (
            <div className="djp-close-ritual__scene-streak">{streakLine}</div>
          ) : null}
          <DaySummaryBody data={closed} goals={goals} ignite />
        </div>
        <div className="djp-close-ritual__celebrate-actions">
          <Button
            tone="primary"
            size="large"
            className="djp-close-ritual__ok"
            onClick={dismissCelebrate}
          >
            {t("common.ok")}
          </Button>
          <div className="djp-close-ritual__celebrate-hint">
            {t("ritual.autoClose")}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`djp-close-ritual${ritual.phase === "saving" ? " is-saving" : ""}`}>
      <div className="djp-close-ritual__progress">
        <ProgressRing
          size={64}
          segments={32}
          ratio={ratio}
          color="var(--djp-accent)"
          label={<span className="djp-ring-value">{Math.round(ratio * 100)}</span>}
        />
        <div className="djp-close-ritual__progress-text">
          <strong>
            {t("ritual.progressLine", { completed, planned })}
          </strong>{" "}
          {t("ritual.progressCaption")}
        </div>
      </div>

      {completion.skippedIds.length > 0 ? (
        <div className="djp-close-ritual__skipped">
          {t("ritual.skipped", { count: completion.skippedIds.length })}
        </div>
      ) : null}

      <div className="djp-close-ritual__facts">
        <span>
          {moodFace(data.mood)}{" "}
          {data.mood !== null ? moodLabel(data.mood) : t("ritual.noMood")}
        </span>
        <span>
          {energyFace(data.energy)}{" "}
          {data.energy !== null ? energyLabel(data.energy) : t("ritual.noEnergy")}
        </span>
        <span>
          📷 {data.photos.length} · 🎙 {data.audio.length}
        </span>
      </div>

      {uncompleted.length > 0 ? (
        <div className="djp-close-ritual__todo">
          <div className="djp-close-ritual__todo-title">
            {t("ritual.uncompletedTitle")}
          </div>
          <ul>
            {uncompleted.map((goal) => (
              <li key={goal.id}>
                <span
                  className="djp-close-ritual__todo-icon"
                  style={{ color: goal.color }}
                  aria-hidden="true"
                >
                  {goal.icon}
                </span>
                {goal.name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <label className="djp-close-ritual__highlight">
        <span className="djp-close-ritual__highlight-label">
          {t("ritual.highlight")}{" "}
          <em>{t("ritual.highlightOptional")}</em>
        </span>
        <textarea
          value={draft}
          maxLength={HIGHLIGHT_MAX_LENGTH}
          rows={2}
          placeholder={t("ritual.highlightPlaceholder")}
          aria-label={t("ritual.highlightAria")}
          onChange={(event) => setDraft(event.currentTarget.value)}
        />
        <span className="djp-close-ritual__highlight-count">
          {draft.length} / {HIGHLIGHT_MAX_LENGTH}
        </span>
      </label>

      {ritual.error ? (
        <div className="djp-close-ritual__error" role="alert">
          {t("ritual.failed", { error: ritual.error })}
        </div>
      ) : null}

      <div className="djp-close-ritual__actions">
        <Button tone="ghost" size="large" onClick={close} disabled={busy}>
          {t("common.cancel")}
        </Button>
        <Button
          tone="primary"
          size="large"
          onClick={() => void confirm()}
          disabled={busy}
        >
          {ritual.phase === "saving" ? t("ritual.saving") : t("ritual.confirm")}
        </Button>
      </div>
    </div>
  );
}

class DayCloseRitualModal extends Modal {
  private root: Root | null = null;

  constructor(
    private readonly store: AppStore,
    private readonly date: string,
    private readonly data: DayData,
    private readonly goals: Goal[],
    private readonly onCelebrated: () => void,
  ) {
    super(store.app);
  }

  override onOpen(): void {
    this.modalEl.addClass("djp-close-ritual-modal");
    this.titleEl.setText(t("ritual.title"));

    this.root = createRoot(this.contentEl);
    this.root.render(
      createElement(
        DjpProvider,
        {
          value: { app: this.app, store: this.store, nav: this.store.navigator },
          title: t("ritual.title"),
        },
        createElement(DayCloseForm, {
          store: this.store,
          date: this.date,
          data: this.data,
          goals: this.goals,
          onCelebrated: this.onCelebrated,
          close: () => this.close(),
        }),
      ),
    );
  }

  override onClose(): void {
    void this.store.flushAll();
    this.root?.unmount();
    this.root = null;
    super.onClose();
  }
}

export function openDayCloseModal(options: {
  store: AppStore;
  date: string;
  data: DayData;
  goals: Goal[];
  onCelebrated: () => void;
}): void {
  new DayCloseRitualModal(
    options.store,
    options.date,
    options.data,
    options.goals,
    options.onCelebrated,
  ).open();
}
