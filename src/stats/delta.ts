import { t } from "../i18n";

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
    return t("delta.noChange");
  }
  const unit = t("delta.percentPoints");
  return delta > 0
    ? t("delta.upPoints", { value: delta, unit })
    : t("delta.downPoints", { value: Math.abs(delta), unit });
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
    return t("delta.noChange");
  }
  return rounded > 0
    ? t("delta.upValue", { value: format(rounded) })
    : t("delta.downValue", { value: format(Math.abs(rounded)) });
}
