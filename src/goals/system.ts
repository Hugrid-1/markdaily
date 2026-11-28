import type { Goal } from "../types";
import { t } from "../i18n";

export const MOOD_GOAL_ID = "djp_mood";
export const ENERGY_GOAL_ID = "djp_energy";

/**
 * Mood and energy are exposed as system tracker goals so the whole stats
 * pipeline works on them for free. They are generated at runtime, never
 * persisted into goals.md, and hidden from goal management UI.
 */
export function systemWellbeingGoals(existing: Goal[]): Goal[] {
  const base: Omit<Goal, "id" | "name" | "icon" | "color" | "order"> = {
    type: "tracker",
    input: "toggle",
    target: null,
    step: 1,
    unit: "",
    note: "",
    status: "active",
    schedule: { kind: "daily" },
    format: "number",
    enumValues: [],
    currency: "",
    deadline: null,
    start: null,
    revisions: [{ from: null, target: null, schedule: { kind: "daily" } }],
    milestones: [],
    system: true,
    createdAt: "1970-01-01T00:00:00.000Z",
    updatedAt: "1970-01-01T00:00:00.000Z",
  };

  const mood: Goal = {
    ...base,
    id: MOOD_GOAL_ID,
    name: t("wellbeing.title"),
    icon: "🙂",
    color: "#e6a23c",
    order: existing.length,
  };

  const energy: Goal = {
    ...base,
    id: ENERGY_GOAL_ID,
    name: t("wellbeing.energyTitle"),
    icon: "⚡",
    color: "#3ab0f0",
    order: existing.length + 1,
  };

  return [mood, energy];
}
