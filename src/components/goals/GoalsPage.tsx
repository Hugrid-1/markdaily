import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Notice } from "obsidian";
import { GOALS_VIEW_ID } from "../../constants";
import type { AppStore } from "../../data/store";
import type { Goal } from "../../types";
import { goalMetaLine } from "../../goals/presentation";
import { formatAmount, formatDuration } from "../../goals/normalize";
import { useAppSnapshot, useDjpContext, useNav } from "../ui/DjpProvider";
import { ScreenHeader } from "../ui/ScreenHeader";
import { openDjpModal } from "../ui/Modal";
import { Button, Chip, IconButton, SectionTitle } from "../ui/Primitives";
import { errorMessage } from "../../utils/errors";
import {
  formatShortDate,
  isValidIsoDate,
  todayIso,
} from "../../utils/date";
import { openGoalEditor, GoalsEditorScreen } from "./GoalsEditorModal";
import { t } from "../../i18n";
import { useSortable } from "../../hooks/useSortable";

interface ProgressInfo {
  total: number;
  days: number;
  daysLeft: number | null;
  requiredPerDay: number | null;
  recentPace: number | null;
  onTrack: boolean | null;
  overdueDays: number | null;
  projectedFinish: string | null;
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
        <div className="djp-goal-progress__meta">{t("goalsPage.loading")}</div>
      </div>
    );
  }

  const target = goal.target ?? 0;
  const percent = target > 0 ? Math.min(100, (info.total / target) * 100) : 0;

  return (
    <div className="djp-goal-progress">
      <div className="djp-goal-progress__bar" aria-hidden="true">
        <span
          style={{ width: `${Math.max(2, percent)}%`, background: goal.color }}
        />
      </div>

      <div className="djp-goal-progress__meta">
        {info.overdueDays !== null ? (
          <span>
            {t("goalsPage.overdue", { days: info.overdueDays })} ·{" "}
            {t("goalsPage.outOf", { total: paceLabel(goal, info.total), target: paceLabel(goal, target) })}
          </span>
        ) : (
          <span>
            {t("goalsPage.outOf", { total: paceLabel(goal, info.total), target: paceLabel(goal, target) })}
            {info.daysLeft !== null ? ` · ${t("goalsPage.daysLeft", { days: info.daysLeft })}` : ""}
          </span>
        )}
        {info.projectedFinish !== null ? (
          <span>
            {t("goalsPage.projection", { date: formatShortDate(info.projectedFinish) })}
          </span>
        ) : info.requiredPerDay !== null ? (
          <span>
            {t("goalsPage.paceNeeded", { value: paceLabel(goal, info.requiredPerDay) })} ·{" "}
            {t("goalsPage.paceNow", { value: paceLabel(goal, info.recentPace ?? 0) })}
          </span>
        ) : (
          <span>{t("goalsPage.noDeadline")}</span>
        )}
      </div>

      {info.onTrack === true ? (
        <Chip active>{t("goalsPage.onTrack")}</Chip>
      ) : info.onTrack === false ? (
        <Chip>{t("goalsPage.behind")}</Chip>
      ) : null}
    </div>
  );
}

/** Overdue recovery: push the deadline later or close the goal as done. */
function OverdueActions({ goal }: { goal: Goal }): ReactNode {
  const { store } = useDjpContext();

  const openExtendModal = (): void => {
    const fallback = goal.deadline ?? todayIso();
    openDjpModal(store, t("goalsPage.extendTitle", { name: goal.name }), (close) => (
      <DeadlineExtendModal
        goal={goal}
        fallback={fallback}
        close={close}
      />
    ));
  };

  return (
    <div className="djp-goal-overdue-actions">
      <Button size="large" onClick={openExtendModal}>
        {t("goalsPage.extendButton")}
      </Button>
      <Button
        size="large"
        onClick={() => {
          void store
            .setGoalStatus(goal.id, "done")
            .catch((error) => new Notice(errorMessage(error), 8_000));
        }}
      >
        {t("goalsPage.closeGoal")}
      </Button>
    </div>
  );
}

function DeadlineExtendModal({
  goal,
  fallback,
  close,
}: {
  goal: Goal;
  fallback: string;
  close: () => void;
}): ReactNode {
  const { store } = useDjpContext();
  const [deadline, setDeadline] = useState(fallback);
  const [busy, setBusy] = useState(false);

  return (
    <div className="djp-action-panel">
      <div className="djp-action-panel__hint">
        {t("goalsPage.extendHint", { deadline: goal.deadline ?? "—" })}
      </div>
      <label className="djp-field">
        <span>{t("goalsPage.newDeadline")}</span>
        <input
          className="djp-input"
          type="date"
          value={deadline}
          min={goal.deadline ?? undefined}
          onChange={(event) => setDeadline(event.currentTarget.value)}
        />
      </label>
      <Button
        tone="primary"
        size="large"
        disabled={busy || !isValidIsoDate(deadline)}
        onClick={() => {
          setBusy(true);
          void store
            .extendGoalDeadline(goal.id, deadline)
            .then(() => {
              new Notice(t("goalsPage.extendedNotice"), 3_000);
              close();
            })
            .catch((error) => {
              new Notice(errorMessage(error), 8_000);
            })
            .finally(() => setBusy(false));
        }}
      >
        {busy ? t("common.saving") : t("goalsPage.extendButton")}
      </Button>
      <Button tone="ghost" onClick={close} disabled={busy}>
        {t("common.cancel")}
      </Button>
    </div>
  );
}

interface GoalPageRowProps {
  goal: Goal;
  stats: StatsInfo | undefined;
  onOpen: () => void;
  onEdit: () => void;
  onStatus: (status: Goal["status"]) => void;
}

function GoalPageRow({
  goal,
  stats,
  onOpen,
  onEdit,
  onStatus,
}: GoalPageRowProps): ReactNode {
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
          onClick={onOpen}
          aria-label={t("goalsPage.openAria", { name: goal.name })}
        >
          <strong>{goal.name}</strong>
          <small>{goalMetaLine(goal)}</small>
        </button>

        <div className="djp-goal-page-row__actions">
          <IconButton label={t("common.edit")} onClick={onEdit}>
            ✎
          </IconButton>
          {isActive ? (
            <>
              <IconButton
                label={t("goalsPage.markDone")}
                className="djp-icon-button--success"
                onClick={() => onStatus("done")}
              >
                ✓
              </IconButton>
              <IconButton
                label={t("goalsPage.archive")}
                className="djp-icon-button--danger"
                onClick={() => onStatus("archived")}
              >
                🗑
              </IconButton>
            </>
          ) : (
            <IconButton
              label={t("goalsPage.resume")}
              className="djp-icon-button--success"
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
          {t("goalsPage.statsLine", { percent: Math.round(stats.percent30), streak: stats.streak })}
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

  return (
    <>
      <GoalProgressCard goal={goal} info={info ?? undefined} />
      {info?.overdueDays != null ? <OverdueActions goal={goal} /> : null}
    </>
  );
}

export function GoalsPage(): ReactNode {
  const { store } = useDjpContext();
  const nav = useNav();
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
      new Notice(errorMessage(error), 8_000);
    });
  };

  const startEdit = (goal: Goal): void => {
    openGoalEditor(store, goal.id);
  };

  const openDetail = (goal: Goal): void => {
    void nav.push({ screen: "goal-detail", goalId: goal.id });
  };

  const startCreate = (): void => {
    openDjpModal(store, t("goalsPage.newGoalTitle"), (close) => (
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
                onOpen={() => openDetail(goal)}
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
      <ScreenHeader title={t("goalsPage.title")} />
      <header className="djp-goals-page__header">
        <div>
          <div className="djp-screen-title">{t("goalsPage.screenTitle")}</div>
          <div className="djp-screen-subtitle">
            {t("goalsPage.counts", { active: active.length, done: done.length, archived: archived.length })}
          </div>
        </div>
        <Button tone="primary" size="large" onClick={startCreate}>
          {t("goalsPage.newGoalButton")}
        </Button>
      </header>

      {userGoals.length === 0 ? (
        <div className="djp-goals-empty">
          {t("goalsPage.empty")}
        </div>
      ) : (
        <>
          {renderSection(t("goalsPage.sectionActive"), active, true)}
          {renderSection(t("goalsPage.sectionDone"), done)}
          {renderSection(t("goalsPage.sectionArchive"), archived)}
        </>
      )}
    </div>
  );
}
