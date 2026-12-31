export const levels: readonly number[];
export function grade(days: number): number;
export function seconds(days: number): number;
export function drawStreak(
  canvas: HTMLCanvasElement,
  days: number,
  progress: number,
  idleSeconds: number,
  dark: boolean,
  compact: boolean,
): number;
