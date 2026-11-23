import type { ReactNode } from "react";
import type { DayData, Goal } from "../../types";
import { goalIsCompleted } from "../../goals/normalize";
import { Button } from "../ui/Primitives";
import { ProgressRing } from "../ui/ProgressRing";

const MOOD_FACES = ["😞", "😕", "😐", "🙂", "🤩"] as const;
const ENERGY_FACES = ["🪫", "😧", "🙃", "💡", "⚡"] as const;

interface DaySummaryProps {
  data: DayData;
  goals: Goal[];
  onReopen: () => void;
}

export function DaySummary({
  data,
  goals,
  onReopen,
}: DaySummaryProps): ReactNode {
  const completed = goals.filter((goal) =>
    goalIsCompleted(goal, data.goals[goal.id] ?? null),
  ).length;
  const ratio = goals.length > 0 ? completed / goals.length : 0;

  const closedAt = data.closedAt ? new Date(data.closedAt) : null;
  const closedLabel =
    closedAt && !Number.isNaN(closedAt.getTime())
      ? closedAt.toLocaleTimeString("ru-RU", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

  return (
    <section className="djp-day-summary" aria-label="Сводка завершённого дня">
      <header className="djp-day-summary__head">
        <div>
          <div className="djp-day-summary__title">День завершён</div>
          {closedLabel ? (
            <div className="djp-day-summary__time">закрыт в {closedLabel}</div>
          ) : null}
        </div>
        <Button size="large" onClick={onReopen}>
          Изменить
        </Button>
      </header>

      <div className="djp-day-summary__body">
        <div className="djp-day-summary__ring">
          <ProgressRing
            size={124}
            segments={56}
            ratio={ratio}
            color="#4cc38a"
            label={<span className="djp-ring-value">{Math.round(ratio * 100)}%</span>}
          />
          <div className="djp-day-summary__ring-caption">
            выполнено {completed} из {goals.length}
          </div>
        </div>

        <dl className="djp-day-summary__facts">
          <div className="djp-day-summary__fact">
            <dt>Настроение</dt>
            <dd>
              {data.mood !== null ? MOOD_FACES[data.mood - 1] : "—"}
            </dd>
          </div>
          <div className="djp-day-summary__fact">
            <dt>Энергия</dt>
            <dd>
              {data.energy !== null ? ENERGY_FACES[data.energy - 1] : "—"}
            </dd>
          </div>
          <div className="djp-day-summary__fact">
            <dt>Фото</dt>
            <dd>{data.photos.length}</dd>
          </div>
          <div className="djp-day-summary__fact">
            <dt>Аудио</dt>
            <dd>{data.audio.length}</dd>
          </div>
        </dl>
      </div>

      <div className="djp-day-summary__hint">
        Запись открыта только для просмотра. Кнопка «Изменить» снова откроет
        день.
      </div>
    </section>
  );
}
