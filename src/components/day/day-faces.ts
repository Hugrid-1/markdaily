// Shared mood/energy faces and labels for the day cover and day summary.

export const MOOD_FACES = ["😞", "😕", "😐", "🙂", "🤩"] as const;
export const ENERGY_FACES = ["🪫", "😧", "🙃", "💡", "⚡"] as const;

const MOOD_LABELS = [
  "Очень плохо",
  "Плохо",
  "Нейтрально",
  "Хорошо",
  "Отлично",
] as const;

export function moodFace(value: number | null): string {
  return value !== null ? (MOOD_FACES[value - 1] ?? "—") : "—";
}

export function moodLabel(value: number | null): string {
  return value !== null ? (MOOD_LABELS[value - 1] ?? "") : "";
}

export function energyFace(value: number | null): string {
  return value !== null ? (ENERGY_FACES[value - 1] ?? "—") : "—";
}
