import { useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Notice } from "obsidian";
import { scheduleLabel } from "../../goals/schedule";
import { errorMessage } from "../../utils/errors";
import { formatShortDate } from "../../utils/date";
import { formatPercentDelta } from "../../stats/delta";
import { useAppSnapshot, useDjpContext, useNav } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { openDjpModal } from "../ui/Modal";
import { Button, Chip, EmptyState, IconButton, SectionTitle, Skeleton, StatusPill } from "../ui/Primitives";
import { Heatmap, BarChart } from "../stats/ChartVisualizations";
import { clockSummary } from "../../stats/calculate";
import type { CalendarDay, ChartBucket, DailyPoint } from "../../stats/calculate";
import { isTimeOfDayGoal } from "../../goals/normalize";
import { formatClock } from "../../utils/time";
import { openGoalEditor } from "./GoalsEditorModal";
import type { Goal } from "../../types";

import { t, type TranslationKey } from "../../i18n";
interface GoalHistory {
  points: DailyPoint[];
  calendar: CalendarDay[];
  calendarTruncated: boolean;
  monthly: ChartBucket[];
  currentStreak: number;
  longestStreak: number;
  percent30: number;
  percentPeriod: number;
  percentPreviousPeriod: number | null;
  total: number;
  days: number;
  values: Array<{ date: string; display: string }>;
}

/** Quick periods for the detail history, mirroring the stats toolbar. */
// labelKey resolves at render time so the locale switch is honored
// (module-level t() would freeze the import-time locale).
const DETAIL_PERIODS: Array<{ days: number | null; labelKey: TranslationKey }> = [
  { days: 7, labelKey: "goalDetail.periodDays" },
  { days: 14, labelKey: "goalDetail.period14" },
  { days: 30, labelKey: "goalDetail.period30" },
  { days: 60, labelKey: "goalDetail.period60" },
  { days: null, labelKey: "goalDetail.periodAll" },
];

/** The «итог» pill. Times of day do not add up: the time check-off shows
    the mean over its recorded days instead of «всего 0 · дней 0». */
function totalLine(goal: Goal, history: GoalHistory): string {
  if (isTimeOfDayGoal(goal)) {
    const clock = clockSummary(history.points);
    return clock
      ? t("goalDetail.clockLine", {
          time: formatClock(clock.average),
          days: clock.days,
        })
      : "—";
  }
  return t("goalDetail.totalLine", {
    total: Math.round(history.total * 100) / 100,
    days: history.days,
  });
}

function MilestonesProgress({
  goal,
  total,
}: {
  goal: Goal;
  total: number;
}): ReactNode {
  if (goal.milestones.length === 0) {
    return null;
  }

  return (
    <div className="djp-goal-detail__milestones">
      {goal.milestones.map((milestone) => {
        const reached = total >= milestone.target;
        const remaining = Math.max(0, milestone.target - total);

        return (
          <div
            key={`${milestone.target}-${milestone.label}`}
            className={
              "djp-goal-detail__milestone" +
              (reached ? " is-reached" : "")
            }
          >
            <span className="djp-goal-detail__milestone-mark" aria-hidden="true">
              {reached ? "✓" : "○"}
            </span>
            <span className="djp-goal-detail__milestone-label">
              {milestone.label || t("goalDetail.milestoneDefault", { target: milestone.target })}
            </span>
            <span className="djp-goal-detail__milestone-value">
              {reached
                ? t("goalDetail.milestoneReached")
                : t("goalDetail.milestoneLeft", { value: Math.round(remaining * 100) / 100 })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function GoalDetailPage(): ReactNode {
  const nav = useNav();
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();

  // Reactive history read: the goal-detail leaf can be REUSED by a later
  // navigation without a remount (Obsidian setViewState of the same type),
  // and can also be restored by the workspace after a reload with an
  // empty history. Reading currentEntry() once per render went stale and
  // left the page stuck on «Цель не найдена».
  const navSnapshot = useSyncExternalStore(
    nav.subscribe,
    nav.getSnapshot,
    nav.getSnapshot,
  );
  const goalId =
    navSnapshot.entries[navSnapshot.entries.length - 1]?.goalId ?? null;
  const goal =
    goalId !== null
      ? snapshot.goals.find((item) => item.id === goalId && !item.system) ??
        null
      : null;

  const [history, setHistory] = useState<GoalHistory | null>(null);
  const [progress, setProgress] = useState<{
    overdueDays: number | null;
    projectedFinish: string | null;
    onTrack: boolean | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [periodDays, setPeriodDays] = useState<number | null>(30);

  useEffect(() => {
    if (!goal || goalId === null) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    void Promise.all([
      store.goalHistory(goal.id, periodDays),
      store.goalProgress(goal.id),
    ])
      .then(([historyResult, progressResult]) => {
        if (!active) {
          return;
        }
        setHistory(historyResult);
        setProgress({
          overdueDays: progressResult.overdueDays,
          projectedFinish: progressResult.projectedFinish,
          onTrack: progressResult.onTrack,
        });
        setLoading(false);
      })
      .catch((error) => {
        console.error(error);
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [goal?.id, goal?.updatedAt, store, snapshot.statsVersion, periodDays]);

  const confirmDelete = (currentGoal: Goal): void => {
    openDjpModal(store, t("goalDetail.deleteTitle"), (close) => (
      <div className="djp-action-panel">
        <div className="djp-action-panel__hint">
          {t("goalDetail.deleteHint")}
        </div>
        <div className="djp-confirm__actions">
          <Button tone="ghost" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button
            tone="danger"
            onClick={() => {
              void store
                .deleteGoal(currentGoal.id)
                .then(() => {
                  new Notice(t("goalDetail.deletedNotice"), 6_000);
                  close();
                  void nav.back();
                })
                .catch((error) => {
                  new Notice(errorMessage(error), 8_000);
                });
            }}
          >
            {t("goalDetail.deleteConfirm")}
          </Button>
        </div>
      </div>
    ));
  };

  if (goal === null) {
    return (
      <div className="djp-goal-detail">
        <ScreenHeader title={t("goalDetail.title")} />
        <EmptyState
          icon="★"
          title={t("goalDetail.notFound")}
          description={t("goalDetail.notFoundHint")}
          action={
            <Button onClick={() => void nav.home()}>{t("common.home")}</Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="djp-goal-detail">
      <ScreenHeader title={t("goalDetail.title")} />

      <header className="djp-goal-detail__header">
        <span
          className="djp-goal-detail__icon"
          style={{ background: `${goal.color}22`, color: goal.color }}
          aria-hidden="true"
        >
          {goal.icon}
        </span>
        <div className="djp-goal-detail__headmain">
          <div className="djp-goal-detail__name">{goal.name}</div>
          <div className="djp-goal-detail__meta">
            {goalMeta(goal)} · {scheduleLabel(goal)}
          </div>
        </div>
        <div className="djp-goal-detail__actions">
          <IconButton label={t("common.edit")} onClick={() => openGoalEditor(store, goal.id)}>
            ✎
          </IconButton>
          {goal.status === "active" ? (
            <>
              {goal.type === "goal" ? (
                <IconButton
                  label={t("goalDetail.markDone")}
                  onClick={() => {
                    void store
                      .setGoalStatus(goal.id, "done")
                      .catch((error) => new Notice(errorMessage(error), 8_000));
                  }}
                >
                  ✓
                </IconButton>
              ) : null}
              <IconButton
                label={t("goalDetail.archive")}
                className="djp-icon-button--danger"
                onClick={() => {
                  void store
                    .setGoalStatus(goal.id, "archived")
                    .catch((error) => new Notice(errorMessage(error), 8_000));
                }}
              >
                🗑
              </IconButton>
            </>
          ) : (
            <IconButton
              label={t("goalDetail.resume")}
              onClick={() => {
                void store
                  .setGoalStatus(goal.id, "active")
                  .catch((error) => new Notice(errorMessage(error), 8_000));
              }}
            >
              ↺
            </IconButton>
          )}
          <IconButton
            label={t("goalDetail.deleteForever")}
            className="djp-icon-button--danger"
            onClick={() => confirmDelete(goal)}
          >
            ✕
          </IconButton>
        </div>
      </header>

      {loading ? (
        <Skeleton lines={5} />
      ) : (
        <>
      <div className="djp-stats-period-toolbar" aria-label={t("goalDetail.historyAria")}>
        {DETAIL_PERIODS.map((period) => (
          <Chip
            key={period.days ?? "all"}
            active={periodDays === period.days}
            onClick={() => setPeriodDays(period.days)}
          >
            {t(period.labelKey)}
          </Chip>
        ))}
      </div>

      <div className="djp-goal-detail__chips">
        <StatusPill>
          {history
            ? `${t("goalDetail.percentPeriod", { percent: Math.round(history.percentPeriod) })}${
                history.percentPreviousPeriod !== null
                  ? ` · ${formatPercentDelta(
                      history.percentPeriod,
                      history.percentPreviousPeriod,
                    )}`
                  : ""
              }`
            : "—"}
        </StatusPill>
        <StatusPill>
          {history ? t("goalDetail.streak", { streak: history.currentStreak }) : "—"}
        </StatusPill>
        <StatusPill>
          {history ? t("goalDetail.bestStreak", { streak: history.longestStreak }) : "—"}
        </StatusPill>
        <StatusPill>{history ? totalLine(goal, history) : "—"}</StatusPill>
        {progress?.overdueDays != null ? (
          <StatusPill tone="danger">
            {t("goalDetail.overdue", { days: progress.overdueDays })}
          </StatusPill>
        ) : null}
        {progress?.projectedFinish != null ? (
          <StatusPill tone="success">
            {t("goalDetail.projection", { date: formatShortDate(progress.projectedFinish) })}
          </StatusPill>
        ) : null}
      </div>

          {history && history.points.length > 0 ? (
            <>
              <SectionTitle>{t("goalDetail.heatmapTitle")}</SectionTitle>
              <Heatmap
                calendar={history.calendar}
                goal={goal}
                color={goal.color}
                today={snapshot.today}
                truncated={history.calendarTruncated}
              />

              {history.monthly.length > 0 ? (
                <>
                  <SectionTitle>{t("goalDetail.monthlyTitle")}</SectionTitle>
                  <div className="djp-goal-detail__monthly">
                    <BarChart
                      buckets={history.monthly}
                      color={goal.color}
                      target={null}
                      timeOfDay={isTimeOfDayGoal(goal)}
                    />
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <EmptyState
              icon="📈"
              title={t("goalDetail.noValuesTitle")}
              description={t("goalDetail.noValuesHint")}
            />
          )}

          {goal.milestones.length > 0 ? (
            <>
              <SectionTitle>{t("goalDetail.milestonesTitle")}</SectionTitle>
              <MilestonesProgress goal={goal} total={history?.total ?? 0} />
            </>
          ) : null}

          {goal.revisions.length > 1 ? (
            <>
              <SectionTitle>{t("goalDetail.revisionsTitle")}</SectionTitle>
              <ul className="djp-goal-detail__revisions">
                {goal.revisions.map((revision, index) => (
                  <li key={revision.from ?? "base"}>
                    {revision.from === null
                      ? t("goalDetail.revisionFromStart")
                      : t("goalDetail.revisionFrom", { date: formatShortDate(revision.from) })}
                    {": "}
                    {revision.target !== null
                      ? `${revision.target}${goal.unit ? ` ${goal.unit}` : ""}`
                      : t("goalDetail.revisionNone")}
                    {" · "}
                    {scheduleLabel({ ...goal, schedule: revision.schedule })}
                    {index === goal.revisions.length - 1 ? t("goalDetail.revisionCurrent") : ""}
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {history && history.values.length > 0 ? (
            <>
              <SectionTitle>{t("goalDetail.lastValues")}</SectionTitle>
              <ul className="djp-goal-detail__values">
                {history.values.map((entry) => (
                  <li key={entry.date}>
                    <span className="djp-goal-detail__value-date">
                      {formatShortDate(entry.date)}
                    </span>
                    <span>{entry.display}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

function goalMeta(goal: Goal): string {
  if (goal.type === "binary") {
    return goal.input === "time" ? t("goalDetail.kindTimeHabit") : t("goalDetail.kindHabit");
  }
  if (goal.type === "counter") {
    return t("goalDetail.kindCounter", { target: goal.target !== null ? t("goalDetail.kindCounterTarget", { target: goal.target }) : "" });
  }
  if (goal.type === "goal") {
    return t("goalDetail.kindLongTerm", { target: goal.target ?? 0, until: goal.deadline ? t("goalDetail.kindUntil", { date: goal.deadline }) : "" });
  }
  return t("goalDetail.kindTracker");
}
