export interface TimeValue {
  hours: number;
  minutes: number;
  totalMinutes: number;
  display: string;
}

const pad = (value: number): string => String(value).padStart(2, "0");

export function parseTime(value: unknown): TimeValue | null {
  if (typeof value !== "string") {
    return null;
  }

  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match?.[1] || !match[2]) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    return null;
  }

  const totalMinutes = hours * 60 + minutes;
  return {
    hours,
    minutes,
    totalMinutes,
    display: `${pad(hours)}:${pad(minutes)}`,
  };
}

export function minutesToTime(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60) % 24;
  const minutes = safeMinutes % 60;
  return `${pad(hours)}:${pad(minutes)}`;
}

export function normalizeTimeString(value: string): string | null {
  return parseTime(value)?.display ?? null;
}
