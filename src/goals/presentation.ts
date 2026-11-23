import type { Goal } from "../types";
import { scheduleLabel } from "./schedule";

export function goalTypeLabel(goal: Goal): string {
  if (goal.type === "binary") {
    return goal.input === "time" ? "Binary · время" : "Binary · отметка";
  }

  if (goal.type === "counter") {
    return "Counter";
  }

  if (goal.type === "goal") {
    return "Долгосрочная";
  }

  if (goal.format === "time") {
    return "Tracker · время";
  }
  if (goal.format === "money") {
    return "Tracker · деньги";
  }
  if (goal.format === "enum") {
    return "Tracker · список";
  }

  return "Tracker";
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
    parts.push(`цель ${goal.target}`);
  }
  if (goal.type === "tracker" && goal.step !== null) {
    parts.push(`шаг ${goal.step}`);
  }
  if (goal.type === "counter" && goal.step !== null) {
    parts.push(`шаг ${goal.step}`);
  }
  if (goal.type === "goal" && goal.deadline) {
    parts.push(`до ${goal.deadline}`);
  }

  const schedule = scheduleLabel(goal);
  if (schedule && schedule !== "Каждый день") {
    parts.push(schedule);
  }

  return parts.join(" · ");
}
