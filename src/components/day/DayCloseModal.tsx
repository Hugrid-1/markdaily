import { Modal } from "obsidian";
import { useReducer, useRef, useState } from "react";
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
import { energyLabel, moodLabel } from "./day-faces";
import { WellbeingIcon } from "./WellbeingIcon";
import { ritualBusy, ritualInitial, ritualNext } from "./close-ritual";
import { t } from "../../i18n";
import { DayFlame } from "./DayFlame";
import { completionStreak } from "../../stats/history";
import { formatLongDate, addIsoDays } from "../../utils/date";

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
  const [days, setDays] = useState(1);
  const [done, setDone] = useState(false);
  const saving = useRef(false);
  const draftRef = useRef(draft);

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

  const confirm = async (): Promise<void> => {
    if (saving.current || ritual.phase !== "form") return;
    saving.current = true;
    dispatch({ type: "confirm" });
    try {
      const history = await store.statisticsDays();
      await store.closeDay(date, { highlight: draftRef.current });
      setDays(1 + completionStreak(history, addIsoDays(date, -1)));
      dispatch({ type: "succeeded" });
      onCelebrated();
    } catch (error) {
      saving.current = false;
      dispatch({ type: "failed", message: errorMessage(error) });
    }
  };

  if (ritual.phase === "celebrate") {
    const highlight = draftRef.current.trim();
    return (
      <section className="djp-receipt" aria-live="polite">
        <h2>{t("streak.closed")}</h2>
        <DayFlame days={days} animate={!done} onEnd={() => setDone(true)} />
        <div className="djp-finish-facts">
          <div>
            <ProgressRing
              size={62}
              segments={32}
              ratio={ratio}
              color="var(--djp-accent)"
              label={planned ? Math.round(ratio * 100) + "%" : "—"}
            />
            <small>
              {planned
                ? t("day.summary.ringCaption", { completed, planned })
                : t("day.summary.noGoals")}
            </small>
          </div>
          <div>
            <WellbeingIcon kind="mood" value={data.mood} /> {data.mood}
            <small>{t("day.summary.mood")}</small>
          </div>
          <div>
            <WellbeingIcon kind="energy" value={data.energy} /> {data.energy}
            <small>{t("day.summary.energy")}</small>
          </div>
        </div>
        {highlight && <blockquote>«{highlight}»</blockquote>}
        <Button tone="primary" size="large" onClick={done ? close : () => setDone(true)}>
          {done ? t("streak.done") : t("streak.skip")}
        </Button>
      </section>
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
          <strong>{t("ritual.progressLine", { completed, planned })}</strong>{" "}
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
          {data.mood !== null ? (
            <><WellbeingIcon kind="mood" value={data.mood} /> {moodLabel(data.mood)}</>
          ) : t("ritual.noMood")}
        </span>
        <span>
          {data.energy !== null ? (
            <><WellbeingIcon kind="energy" value={data.energy} /> {energyLabel(data.energy)}</>
          ) : t("ritual.noEnergy")}
        </span>
        <span>
          📷 {data.photos.length} · 🎙 {data.audio.length}
        </span>
      </div>

      {uncompleted.length > 0 ? (
        <div className="djp-close-ritual__todo">
          <div className="djp-close-ritual__todo-title">{t("ritual.uncompletedTitle")}</div>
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
          {t("ritual.highlight")} <em>{t("ritual.highlightOptional")}</em>
        </span>
        <textarea
          value={draft}
          maxLength={HIGHLIGHT_MAX_LENGTH}
          rows={2}
          placeholder={t("ritual.highlightPlaceholder")}
          aria-label={t("ritual.highlightAria")}
          disabled={busy}
          onChange={(event) => {
            draftRef.current = event.currentTarget.value;
            setDraft(draftRef.current);
          }}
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
        <Button tone="primary" size="large" onClick={() => void confirm()} disabled={busy}>
          {ritual.phase === "saving"
            ? t("ritual.saving")
            : ritual.error
              ? t("streak.retry")
              : t("ritual.confirm")}
        </Button>
      </div>
    </div>
  );
}

class DayCloseRitualModal extends Modal {
  private root: Root | null = null;
  private celebrated = false;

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
    this.titleEl.setText(formatLongDate(this.date));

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
          onCelebrated: () => {
            this.celebrated = true;
          },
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
    if (this.celebrated) this.onCelebrated();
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
