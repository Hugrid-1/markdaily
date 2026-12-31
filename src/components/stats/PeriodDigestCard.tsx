import type { Goal } from "../../types";
import type { Overview } from "../../stats/overview";
import { ProgressRing } from "../ui/ProgressRing";
import { tr } from "./shared";

export const goalGroup = (goal: Goal) =>
  goal.system
    ? tr("Самочувствие", "Wellbeing")
    : goal.type === "goal"
      ? tr("Долгосрочные цели", "Long-term goals")
      : goal.type === "tracker"
        ? tr("Трекеры", "Trackers")
        : tr("Привычки", "Habits");

export function PeriodDigestCard({
  data,
  collapsed,
  toggle,
  open,
}: {
  data: Overview;
  collapsed: boolean;
  toggle: () => void;
  open: (goal: Goal) => void;
}) {
  const prev = data.previous?.percent;
  const delta = prev != null && data.percent !== null ? data.percent - prev : null;
  const active = data.goals.filter((g) => g.status === "active");
  return (
    <section className="md-panel md-digest">
      <button aria-expanded={!collapsed} onClick={toggle} className="md-row md-title">
        <b className="md-fill">{tr("Сводка по целям", "Goal summary")}</b>
        <small>
          {data.completed} / {data.planned}
        </small>
        <b>{data.percent === null ? "—" : data.percent + "%"}</b>
        {collapsed ? "⌄" : "⌃"}
      </button>
      {!collapsed && (
        <div className="md-digest-body">
          <div className="md-summary">
            <ProgressRing
              ratio={(data.percent ?? 0) / 100}
              size={106}
              segments={48}
              color="var(--djp-accent)"
              label={data.percent === null ? "—" : data.percent + "%"}
            />
            <div>
              <b>
                {tr("Идеальных дней", "Perfect days")} · {data.perfect}
              </b>
              {delta !== null && (
                <div className="md-sub">
                  {delta > 0 ? "+" : ""}
                  {delta}
                  {tr(" п. п. к прошлому периоду", " pp vs previous period")}
                </div>
              )}
            </div>
          </div>
          {Array.from(new Set(active.map(goalGroup))).map((group) => (
            <div key={group} className="md-group">
              <strong>{group}</strong>
              {active
                .filter((g) => goalGroup(g) === group)
                .map((g) => {
                  const s = data.series.get(g.id);
                  if (!s) return null;
                  const long = g.type === "goal";
                  const percent = g.system ? (s.metrics.avg ?? 0) * 20 : (s.metrics.percent ?? 0);
                  return (
                    <button
                      key={g.id}
                      className="md-goal-line"
                      data-goal={g.id}
                      onClick={() => open(g)}
                    >
                      <span>
                        {g.icon} {g.name}
                      </span>
                      <span className="md-meter">
                        <i
                          style={{
                            backgroundColor: g.color,
                            width: Math.min(100, Math.max(0, percent)) + "%",
                          }}
                        />
                      </span>
                      <b>
                        {long
                          ? "+" +
                            (s.metrics.sum ?? 0) +
                            " · " +
                            s.label("progress") +
                            " / " +
                            (g.target ?? "—")
                          : g.system
                            ? s.label("avg")
                            : s.label("days")}
                      </b>{" "}
                      ›
                    </button>
                  );
                })}
            </div>
          ))}
          {data.correlation.correlation !== null && (
            <div className="md-sub">
              {tr("Настроение и выполнение плана", "Mood and goal completion")} ·{" "}
              {data.correlation.label} · n = {data.correlation.points}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
