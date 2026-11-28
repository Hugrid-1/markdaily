// Pure period-over-period delta formatting — covered by unit tests.
// The arrows render from text so they stay crisp in every theme.

export function formatPercentDelta(
  currentPercent: number,
  previousPercent: number | null,
): string {
  if (previousPercent === null) {
    return "";
  }
  const delta = Math.round(currentPercent - previousPercent);
  if (delta === 0) {
    return "±0";
  }
  return delta > 0 ? `▲ +${delta} п.п.` : `▼ −${Math.abs(delta)} п.п.`;
}

export function formatValueDelta(
  current: number,
  previous: number | null,
  format: (value: number) => string,
): string {
  if (previous === null) {
    return "";
  }
  const delta = current - previous;
  const rounded = Math.abs(delta) < 0.05 ? 0 : Math.round(delta * 100) / 100;
  if (rounded === 0) {
    return "±0";
  }
  return rounded > 0
    ? `▲ +${format(rounded)}`
    : `▼ −${format(Math.abs(rounded))}`;
}
