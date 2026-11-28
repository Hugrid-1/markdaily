import type { Goal } from "../types";
import { scheduleLabel } from "./schedule";
import { t } from "../i18n";

export function goalTypeLabel(goal: Goal): string {
  if (goal.type === "binary") {
    return goal.input === "time" ? t("goalType.binaryTime") : t("goalType.binaryToggle");
  }

  if (goal.type === "counter") {
    return t("goalType.counter");
  }

  if (goal.type === "goal") {
    return t("goalType.longTerm");
  }

  if (goal.format === "time") {
    return t("goalType.trackerTime");
  }
  if (goal.format === "money") {
    return t("goalType.trackerMoney");
  }
  if (goal.format === "enum") {
    return t("goalType.trackerEnum");
  }

  return t("goalType.tracker");
}

export function goalTypeIcon(goal: Goal): string {
  if (goal.type === "binary") {
    return goal.input === "time" ? "⏱" : "✓";
  }

  if (goal.type === "goal") {
    return "⏳";
  }

  return goal.type === "counter" ? "＋" : "◷";
}

export function goalMetaLine(goal: Goal): string {
  const parts: string[] = [goalTypeLabel(goal)];

  if (goal.type === "counter" && goal.target !== null) {
    parts.push(t("goalMeta.target", { target: goal.target }));
  }
  if (goal.type === "tracker" && goal.step !== null) {
    parts.push(t("goalMeta.step", { step: goal.step }));
  }
  if (goal.type === "counter" && goal.step !== null) {
    parts.push(t("goalMeta.step", { step: goal.step }));
  }
  if (goal.type === "goal" && goal.deadline) {
    parts.push(t("goalMeta.until", { date: goal.deadline }));
  }

  const schedule = scheduleLabel(goal);
  if (schedule && schedule !== t("goalEditor.scheduleDaily")) {
    parts.push(schedule);
  }

  return parts.join(" · ");
}
