import type { ReactNode } from "react";
import type { DayData } from "../../types";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { GoalCard } from "./GoalCard";
import { Button, EmptyState } from "../ui/Primitives";
import { openGoalEditor } from "./GoalsEditorModal";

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

  return (
    <div className="djp-goal-stack">
      {goals.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          value={data.goals[goal.id] ?? null}
          date={data.date}
          readOnly={readOnly}
        />
      ))}
    </div>
  );
}
