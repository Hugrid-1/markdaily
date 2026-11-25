import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Notice } from "obsidian";
import type { DayData, Goal } from "../../types";
import { goalIsCompleted } from "../../goals/normalize";
import { errorMessage } from "../../utils/errors";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { GoalCard } from "./GoalCard";
import { Button, EmptyState } from "../ui/Primitives";
import { openGoalEditor } from "./GoalsEditorModal";

interface GoalExtras {
  streaks: Record<string, number>;
  week: Record<string, { done: number; required: number }>;
  totals: Record<string, { total: number; today: number }>;
}

const EMPTY_EXTRAS: GoalExtras = { streaks: {}, week: {}, totals: {} };

export function GoalsSection({
  data,
  readOnly = false,
}: {
  data: DayData;
  readOnly?: boolean;
}): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const goals = snapshot.goals.filter(
    (goal) => goal.status === "active" && !goal.system,
  );

  // One cached store call per statsVersion instead of per-card requests.
  const [extras, setExtras] = useState<GoalExtras>(EMPTY_EXTRAS);
  useEffect(() => {
    let active = true;
    void Promise.all([
      store.goalStreaks(),
      store.timesPerWeekProgress(),
      store.longTermTotals(),
    ])
      .then(([streaks, week, totals]) => {
        if (active) {
          setExtras({ streaks, week, totals });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [store, snapshot.statsVersion, data.date]);

  const toggleSkip = (goalId: string): void => {
    void store.toggleGoalSkip(data.date, goalId).catch((error) => {
      new Notice(errorMessage(error), 6_000);
    });
  };

  if (goals.length === 0) {
    return (
      <EmptyState
        icon="★"
        title="Цели ещё не настроены"
        description={
          readOnly
            ? "В этом дне нет настроенных целей."
            : "Добавьте binary-привычки, счётчики или трекеры, чтобы заполнять день в один касание."
        }
        action={
          readOnly ? undefined : (
            <Button tone="primary" size="large" onClick={() => openGoalEditor(store)}>
              Создать цель
            </Button>
          )
        }
      />
    );
  }

  const skippedSet = new Set(data.skips);
  const isDone = (goal: Goal): boolean =>
    goalIsCompleted(goal, data.goals[goal.id] ?? null);

  // Completed goals sink to the bottom (stable by manual order); in
  // editable days they can be hidden entirely by preference. Read-only
  // days always show everything.
  const ordered = [...goals].sort((left, right) => {
    const leftDone = isDone(left) ? 1 : 0;
    const rightDone = isDone(right) ? 1 : 0;
    if (leftDone !== rightDone) {
      return leftDone - rightDone;
    }
    return left.order - right.order;
  });
  const visible = readOnly
    ? ordered
    : snapshot.settings.hideCompletedGoals
      ? ordered.filter((goal) => !isDone(goal))
      : ordered;

  if (visible.length === 0) {
    return (
      <div className="djp-goal-all-done">
        Все цели на этот день выполнены 🎉
      </div>
    );
  }

  return (
    <div className="djp-goal-stack">
      {visible.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          value={data.goals[goal.id] ?? null}
          date={data.date}
          readOnly={readOnly}
          skipped={skippedSet.has(goal.id)}
          onToggleSkip={() => toggleSkip(goal.id)}
          streak={extras.streaks[goal.id]}
          weekProgress={extras.week[goal.id] ?? null}
          longTerm={extras.totals[goal.id] ?? null}
        />
      ))}
    </div>
  );
}
