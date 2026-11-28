import { intlLocale } from "../i18n";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function decimalPlaces(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  const text = String(value);
  const comma = text.indexOf(",");
  const dot = text.indexOf(".");
  const separator = Math.max(comma, dot);

  if (separator < 0) {
    return 0;
  }

  const exponentMatch = /e-([0-9]+)$/i.exec(text);
  if (exponentMatch?.[1]) {
    const exponent = Number(exponentMatch[1]);
    const fractionalDigits = text.length - separator - 1;
    return Math.max(exponent, fractionalDigits);
  }

  return text.length - separator - 1;
}

export function roundToStep(value: number, step: number): number {
  const digits = Math.max(0, decimalPlaces(step));
  const rounded = Number(value.toFixed(digits));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function safeNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, value);
  }

  if (typeof value === "string") {
    const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(parsed) ? Math.max(0, parsed) : null;
  }

  return null;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return "0";
  }

  const fractionDigits = Math.abs(value % 1) > 0.000001 ? 2 : 0;
  try {
    return new Intl.NumberFormat(intlLocale(), {
      maximumFractionDigits: fractionDigits,
    }).format(value);
  } catch {
    return value.toFixed(fractionDigits);
  }
}

export function formatPercent(value: number): string {
  return `${Math.round(clamp(value, 0, 100))}%`;
}

export function hexColor(value: unknown, fallback = "#8b7cf6"): string {
  if (typeof value !== "string") {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(normalized)) {
    return `#${normalized.slice(1).split("").map((char) => char + char).join("")}`;
  }
  if (/^#[0-9a-f]{6}$/.test(normalized)) {
    return normalized;
  }

  return fallback;
}
