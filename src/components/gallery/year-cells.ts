// Pure year-mosaic cell logic — no Obsidian imports, covered by unit tests.

import type { YearDaySummary } from "../../types";

export type YearCellState = "photo" | "mood" | "entry" | "empty";

/**
 1. Есть разрешённое фото — миниатюра.
 2. Фото нет, настроение выбрано — цвет настроения.
 3. Данные дня есть (текст/цели/закрыт), но нет фото и настроения —
    нейтральный акцент «есть запись».
 4. Дня нет — пустая клетка.
 */
export function yearCellState(summary: YearDaySummary | undefined): YearCellState {
  if (!summary) {
    return "empty";
  }
  if (summary.photoCount > 0 && summary.firstPhoto) {
    return "photo";
  }
  if (summary.mood !== null) {
    return "mood";
  }
  return "entry";
}

/** Obsidian theme colors per mood 1–5 (same palette as the day cover). */
export const MOOD_CELL_COLORS: Record<number, string> = {
  1: "var(--color-red)",
  2: "var(--color-orange)",
  3: "var(--color-yellow)",
  4: "var(--color-green)",
  5: "var(--color-pink)",
};

export function moodCellColor(mood: number | null): string | null {
  return mood !== null ? (MOOD_CELL_COLORS[mood] ?? null) : null;
}

/** Accessible label with the full day context for hover/focus/tap. */
export function yearCellLabel(summary: YearDaySummary | undefined): string {
  if (!summary) {
    return "Нет записи";
  }

  const parts: string[] = [summary.date];

  if (summary.mood !== null) {
    parts.push(`настроение ${summary.mood} из 5`);
  }
  parts.push(
    summary.photoCount > 0
      ? `фото: ${summary.photoCount}`
      : "без фотографий",
  );
  parts.push(
    summary.goalsTotal > 0
      ? `цели: ${summary.goalsCompleted} из ${summary.goalsTotal}`
      : "без активных целей",
  );
  if (summary.highlight) {
    parts.push(`момент: ${summary.highlight}`);
  }

  return parts.join(", ");
}
