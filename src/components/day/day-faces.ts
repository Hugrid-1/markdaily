import { t } from "../../i18n";
// Shared mood/energy faces and labels for the day cover, wellbeing row
// and day summary — one source of truth for all three.

export const MOOD_FACES = ["😞", "😕", "😐", "🙂", "🤩"] as const;
export const ENERGY_FACES = ["🪫", "😧", "🙃", "💡", "⚡"] as const;

const MOOD_KEYS = [
  "mood.1",
  "mood.2",
  "mood.3",
  "mood.4",
  "mood.5",
] as const;

const ENERGY_KEYS = [
  "energy.1",
  "energy.2",
  "energy.3",
  "energy.4",
  "energy.5",
] as const;

export function moodFace(value: number | null): string {
  return value !== null ? (MOOD_FACES[value - 1] ?? "—") : "—";
}

export function moodLabels(): readonly string[] {
  return MOOD_KEYS.map((key) => t(key));
}

export function energyLabels(): readonly string[] {
  return ENERGY_KEYS.map((key) => t(key));
}

export function moodLabel(value: number | null): string {
  if (value === null) {
    return "";
  }
  const key = MOOD_KEYS[value - 1];
  return key ? t(key) : "";
}

export function energyFace(value: number | null): string {
  return value !== null ? (ENERGY_FACES[value - 1] ?? "—") : "—";
}

export function energyLabel(value: number | null): string {
  if (value === null) {
    return "";
  }
  const key = ENERGY_KEYS[value - 1];
  return key ? t(key) : "";
}
