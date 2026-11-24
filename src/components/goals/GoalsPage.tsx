import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { GOALS_VIEW_ID } from "../../constants";
import type { AppStore } from "../../data/store";
import type { Goal } from "../../types";
import { goalMetaLine } from "../../goals/presentation";
import { formatAmount, formatDuration } from "../../goals/normalize";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { openDjpModal } from "../ui/Modal";
import { Button, Chip, IconButton, SectionTitle } from "../ui/Primitives";
import { openGoalEditor, GoalsEditorScreen } from "./GoalsEditorModal";
import { useSortable } from "../../hooks/useSortable";

interface ProgressInfo {
  total: number;
  days: number;
  daysLeft: number | null;
  requiredPerDay: number | null;
  recentPace: number | null;
  onTrack: boolean | null;
}

interface StatsInfo {
  percent30: number;
  streak: number;
}

export function openGoalsPage(store: AppStore): void {
  const { workspace } = store.app;
  const existing = workspace.getLeavesOfType(GOALS_VIEW_ID)[0];
  const leaf = existing ?? workspace.getLeaf(true);

  void leaf
    .setViewState({ type: GOALS_VIEW_ID, active: true })
    .then(() => workspace.revealLeaf(leaf))
    .catch((error) => console.error(error));
}

function paceLabel(goal: Goal, value: number): string {
  if (goal.format === "time") {
    return formatDuration(value);
  }
  if (goal.format === "money") {
    return formatAmount(value);
  }
  return `${Math.round(value * 100) / 100}${goal.unit ? ` ${goal.unit}` : ""}`;
}

function GoalProgressCard({
  goal,
  info,
}: {
  goal: Goal;
  info: ProgressInfo | undefined;
}): ReactNode {
  if (!info) {
    return (
      <div className="djp-goal-progress">
        <div className="djp-goal-progress__meta">Считаю прогресс…</div>
      </div>
    );
  }

  const target = goal.target ?? 0;
  const percent = target > 0 ? Math.min(100, (info.total / target) * 100) : 0;

  return (
    <div className="djp-goal-progress">
      <div className="djp-goal-progress__bar" aria-hidden="true">
        <span
          style={
            { width: `${Math.max(2, percent)}%`, background: goal.color } as CSSProperties
          }
        />
      </div>

      <div className="djp-goal-progress__meta">
        <span>
          {paceLabel(goal, info.total)} из {paceLabel(goal, target)}
          {info.daysLeft !== null ? ` · осталось ${info.daysLeft} дн.` : ""}
        </span>
        <span>
          {info.requiredPerDay !== null
            ? `нужен темп ${paceLabel(goal, info.requiredPerDay)}/день · сейчас ${paceLabel(goal, info.recentPace ?? 0)}/день`
            : "дедлайн не задан"}
        </span>
      </div>

      {info.onTrack === true ? (
        <Chip active>в сроке</Chip>
      ) : info.onTrack === false ? (
        <Chip>отстаёте</Chip>
      ) : null}
    </div>
  );
}

interface GoalPageRowProps {
  goal: Goal;
  stats: StatsInfo | undefined;
  onEdit: () => void;
  onStatus: (status: Goal["status"]) => void;
}

function GoalPageRow({ goal, stats, onEdit, onStatus }: GoalPageRowProps): ReactNode {
  const isActive = goal.status === "active";

  return (
    <div
      className={`djp-goal-page-row${goal.status !== "active" ? " is-inactive" : ""}`}
      style={{ "--goal-color": goal.color, "--goal-tint": `${goal.color}22` } as CSSProperties}
    >
      <div className="djp-goal-page-row__head">
        <span className="djp-goal-page-row__icon" aria-hidden="true">
          {goal.icon}
        </span>

        <button
          type="button"
          className="djp-goal-page-row__name"
          onClick={onEdit}
        >
          <strong>{goal.name}</strong>
          <small>{goalMetaLine(goal)}</small>
        </button>

        <div className="djp-goal-page-row__actions">
          <IconButton label="Изменить" onClick={onEdit}>
            ✎
          </IconButton>
          {isActive ? (
            <>
              <IconButton
                label="Закрыть как выполненную"
                onClick={() => onStatus("done")}
              >
                ✓
              </IconButton>
              <IconButton
                label="Убрать в архив"
                className="djp-icon-button--danger"
                onClick={() => onStatus("archived")}
              >
                🗑
              </IconButton>
            </>
          ) : (
            <IconButton
              label="Возобновить"
              onClick={() => onStatus("active")}
            >
              ↺
            </IconButton>
          )}
        </div>
      </div>

      {isActive && goal.type === "goal" ? (
        <GoalPageProgress goal={goal} />
      ) : null}

      {isActive && goal.type !== "goal" && stats ? (
        <div className="djp-goal-page-row__stats">
          {Math.round(stats.percent30)}% за 30 дней · стрик {stats.streak}
        </div>
      ) : null}
    </div>
  );
}

// Keyed by goal id so each progress card loads its own data.
function GoalPageProgress({ goal }: { goal: Goal }): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const [info, setInfo] = useState<ProgressInfo | null>(null);

  useEffect(() => {
    let active = true;

    void store
      .goalProgress(goal.id)
      .then((result) => {
        if (active) {
          setInfo(result);
        }
      })
      .catch(() => {
        if (active) {
          setInfo(null);
        }
      });

    return () => {
      active = false;
    };
  }, [goal.id, goal.updatedAt, store, snapshot.statsVersion]);

  return <GoalProgressCard goal={goal} info={info ?? undefined} />;
}

export function GoalsPage(): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();

  const userGoals = useMemo(
    () => snapshot.goals.filter((goal) => !goal.system),
    [snapshot.goals],
  );

  const active = useMemo(
    () => userGoals.filter((goal) => goal.status === "active"),
    [userGoals],
  );
  const done = useMemo(
    () => userGoals.filter((goal) => goal.status === "done"),
    [userGoals],
  );
  const archived = useMemo(
    () => userGoals.filter((goal) => goal.status === "archived"),
    [userGoals],
  );

  const [stats, setStats] = useState<Record<string, StatsInfo>>({});

  useEffect(() => {
    let cancelled = false;

    const load = async (): Promise<void> => {
      const next: Record<string, StatsInfo> = {};

      for (const goal of active) {
        try {
          next[goal.id] = await store.goalStats(goal.id);
        } catch {
          // Statistics stay absent for goals without any entries yet.
        }
      }

      if (!cancelled) {
        setStats(next);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [active, store, snapshot.statsVersion]);

  const reorder = async (from: number, to: number): Promise<void> => {
    const next = [...active];
    const [moved] = next.splice(from, 1);
    if (!moved) {
      return;
    }
    next.splice(to, 0, moved);
    await store.reorderGoals(next.map((goal) => goal.id));
  };

  const sortable = useSortable(
    active,
    active.map((goal) => goal.id).join(","),
    reorder,
  );

  const setStatus = (goal: Goal, status: Goal["status"]): void => {
    void store.setGoalStatus(goal.id, status).catch((error) => {
      console.error(error);
    });
  };

  const startEdit = (goal: Goal): void => {
    openGoalEditor(store, goal.id);
  };

  const startCreate = (): void => {
    openDjpModal(store, "Новая цель", (close) => (
      <GoalsEditorScreen close={close} startNew />
    ));
  };

  const renderSection = (
    title: string,
    goals: Goal[],
    sortableRef?: boolean,
  ): ReactNode => {
    if (goals.length === 0) {
      return null;
    }

    return (
      <section className="djp-goals-page__section">
        <SectionTitle>{title}</SectionTitle>

        <div
          className="djp-goals-page__list"
          ref={sortableRef ? sortable.containerRef : undefined}
        >
          {(sortableRef ? sortable.items : goals).map((goal, index) => (
            <div
              key={goal.id}
              {...(sortableRef ? { "data-sort-index": index } : {})}
            >
              <GoalPageRow
                goal={goal}
                stats={stats[goal.id]}
                onEdit={() => startEdit(goal)}
                onStatus={(status) => setStatus(goal, status)}
              />
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="djp-goals-page">
      <ScreenHeader title="Цели" />
      <header className="djp-goals-page__header">
        <div>
          <div className="djp-screen-title">Цели и трекеры</div>
          <div className="djp-screen-subtitle">
            {active.length} активных · {done.length} завершённых ·{" "}
            {archived.length} в архиве
          </div>
        </div>
        <Button tone="primary" size="large" onClick={startCreate}>
          ＋ Новая цель
        </Button>
      </header>

      {userGoals.length === 0 ? (
        <div className="djp-goals-empty">
          Здесь будут ваши цели. Создайте первую — она появится на экране дня.
        </div>
      ) : (
        <>
          {renderSection("Активные", active, true)}
          {renderSection("Завершённые", done)}
          {renderSection("Архив", archived)}
        </>
      )}
    </div>
  );
}
