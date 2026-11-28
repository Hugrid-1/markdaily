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
import type { CalendarDay, ChartBucket, DailyPoint } from "../../stats/calculate";
import { openGoalEditor } from "./GoalsEditorModal";
import type { Goal } from "../../types";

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
const DETAIL_PERIODS: Array<{ days: number | null; label: string }> = [
  { days: 7, label: "7 дней" },
  { days: 14, label: "14 дней" },
  { days: 30, label: "30 дней" },
  { days: 60, label: "60 дней" },
  { days: null, label: "Всё время" },
];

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
              {milestone.label || `Объём ${milestone.target}`}
            </span>
            <span className="djp-goal-detail__milestone-value">
              {reached
                ? "достигнута"
                : `осталось ${Math.round(remaining * 100) / 100}`}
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
    openDjpModal(store, "Удалить цель?", (close) => (
      <div className="djp-action-panel">
        <div className="djp-action-panel__hint">
          Цель исчезнет из конфигурации и интерфейса. Значения в заметках дней
          останутся как обычный текст frontmatter. Графики, привязанные к
          цели, будут удалены вместе с ней.
        </div>
        <div className="djp-confirm__actions">
          <Button tone="ghost" onClick={close}>
            Отмена
          </Button>
          <Button
            tone="danger"
            onClick={() => {
              void store
                .deleteGoal(currentGoal.id)
                .then(() => {
                  new Notice("Цель удалена; значения в заметках сохранены", 6_000);
                  close();
                  void nav.back();
                })
                .catch((error) => {
                  new Notice(errorMessage(error), 8_000);
                });
            }}
          >
            Удалить навсегда
          </Button>
        </div>
      </div>
    ));
  };

  if (goal === null) {
    return (
      <div className="djp-goal-detail">
        <ScreenHeader title="Цель" />
        <EmptyState
          icon="★"
          title="Цель не найдена"
          description="Возможно, она была удалена или переименована."
          action={
            <Button onClick={() => void nav.home()}>На главную</Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="djp-goal-detail">
      <ScreenHeader title="Цель" />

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
          <IconButton label="Изменить" onClick={() => openGoalEditor(store, goal.id)}>
            ✎
          </IconButton>
          {goal.status === "active" ? (
            <>
              {goal.type === "goal" ? (
                <IconButton
                  label="Закрыть как выполненную"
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
                label="Убрать в архив"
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
              label="Возобновить"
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
            label="Удалить навсегда"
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
      <div className="djp-stats-period-toolbar" aria-label="Период истории цели">
        {DETAIL_PERIODS.map((period) => (
          <Chip
            key={period.days ?? "all"}
            active={periodDays === period.days}
            onClick={() => setPeriodDays(period.days)}
          >
            {period.label}
          </Chip>
        ))}
      </div>

      <div className="djp-goal-detail__chips">
        <StatusPill>
          {history
            ? `${Math.round(history.percentPeriod)}% за период${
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
          {history ? `стрик ${history.currentStreak}` : "—"}
        </StatusPill>
        <StatusPill>
          {history ? `лучшая серия ${history.longestStreak}` : "—"}
        </StatusPill>
        <StatusPill>
          {history
            ? `всего ${Math.round(history.total * 100) / 100} · дней ${history.days}`
            : "—"}
        </StatusPill>
        {progress?.overdueDays != null ? (
          <StatusPill tone="danger">
            просрочено на {progress.overdueDays} дн.
          </StatusPill>
        ) : null}
        {progress?.projectedFinish != null ? (
          <StatusPill tone="success">
            прогноз: {formatShortDate(progress.projectedFinish)}
          </StatusPill>
        ) : null}
      </div>

          {history && history.points.length > 0 ? (
            <>
              <SectionTitle>Тепловая карта</SectionTitle>
              <Heatmap
                calendar={history.calendar}
                goal={goal}
                color={goal.color}
                today={snapshot.today}
                truncated={history.calendarTruncated}
              />

              {history.monthly.length > 0 ? (
                <>
                  <SectionTitle>По месяцам</SectionTitle>
                  <div className="djp-goal-detail__monthly">
                    <BarChart
                      buckets={history.monthly}
                      color={goal.color}
                      target={null}
                    />
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <EmptyState
              icon="📈"
              title="Пока нет значений"
              description="Заполните цель в дне — здесь появится история."
            />
          )}

          {goal.milestones.length > 0 ? (
            <>
              <SectionTitle>Вехи</SectionTitle>
              <MilestonesProgress goal={goal} total={history?.total ?? 0} />
            </>
          ) : null}

          {goal.revisions.length > 1 ? (
            <>
              <SectionTitle>История нормативов</SectionTitle>
              <ul className="djp-goal-detail__revisions">
                {goal.revisions.map((revision, index) => (
                  <li key={revision.from ?? "base"}>
                    {revision.from === null
                      ? "С начала"
                      : `С ${formatShortDate(revision.from)}`}
                    {": "}
                    {revision.target !== null
                      ? `${revision.target}${goal.unit ? ` ${goal.unit}` : ""}`
                      : "без норматива"}
                    {" · "}
                    {scheduleLabel({ ...goal, schedule: revision.schedule })}
                    {index === goal.revisions.length - 1 ? " (текущая)" : ""}
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {history && history.values.length > 0 ? (
            <>
              <SectionTitle>Последние значения</SectionTitle>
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
    return goal.input === "time" ? "привычка-время" : "привычка";
  }
  if (goal.type === "counter") {
    return `счётчик${goal.target !== null ? ` · цель ${goal.target}` : ""}`;
  }
  if (goal.type === "goal") {
    return `долгосрочная · объём ${goal.target ?? 0}${goal.deadline ? ` · до ${goal.deadline}` : ""}`;
  }
  return "трекер";
}
