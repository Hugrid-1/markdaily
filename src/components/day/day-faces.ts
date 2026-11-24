// Shared mood/energy faces and labels for the day cover, wellbeing row
// and day summary — one source of truth for all three.

export const MOOD_FACES = ["😞", "😕", "😐", "🙂", "🤩"] as const;
export const ENERGY_FACES = ["🪫", "😧", "🙃", "💡", "⚡"] as const;

export const MOOD_LABELS = [
  "Плохо",
  "Так себе",
  "Нормально",
  "Хорошо",
  "Отлично",
] as const;

export const ENERGY_LABELS = [
  "Разбит",
  "Устал",
  "Норм",
  "Бодр",
  "Заряжен",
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

export function energyLabel(value: number | null): string {
  return value !== null ? (ENERGY_LABELS[value - 1] ?? "") : "";
}
