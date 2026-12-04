// Pure geometry and state transitions of the clock-dial time picker. The
// component only renders what these functions return, so the picker's
// behaviour is unit-tested without a DOM.

import type { TimeFormat } from "../types";
import { clockTime, parseTime } from "./time";

export type DialStep = "hours" | "minutes";
export type ClockMode = "dial" | "input";

export interface ClockState {
  /** 0–23, null until picked. */
  hour: number | null;
  /** 0–59, null until picked. */
  minute: number | null;
  /** Half of the day the dial shows: 0 = 00–11 / AM, 1 = 12–23 / PM. */
  half: 0 | 1;
  step: DialStep;
  mode: ClockMode;
}

export interface DialPoint {
  x: number;
  y: number;
}

/** Dial size the geometry is tuned for (px). */
export const DIAL_SIZE = 288;
/** Touch target of one dial label (px) — the plugin's 44 px minimum. */
export const DIAL_BUTTON = 44;
/** How long a picked hour stays visible before the dial moves on to minutes. */
export const DIAL_STEP_DELAY_MS = 180;
/** Gap between the rim and the ring of label centres, at `DIAL_SIZE`. */
const RING_MARGIN = 34;
/** Ring of label centres as a share of the dial size. */
const RING = (DIAL_SIZE / 2 - RING_MARGIN) / DIAL_SIZE;
/** Points closer to the centre than this share of the size are the pivot. */
const DEAD_ZONE = 0.14;

const pad = (value: number): string => String(value).padStart(2, "0");

export function clockStateFromValue(value: unknown): ClockState {
  const parsed = parseTime(value);
  return {
    hour: parsed ? parsed.hours : null,
    minute: parsed ? parsed.minutes : null,
    half: parsed && parsed.hours >= 12 ? 1 : 0,
    step: "hours",
    mode: "dial",
  };
}

/** Labels of the 12 dial positions, clockwise from 12 o'clock. */
export function dialLabels(
  step: DialStep,
  format: TimeFormat,
  half: 0 | 1,
): string[] {
  return Array.from({ length: 12 }, (_, index) => {
    if (step === "minutes") {
      return pad(index * 5);
    }
    if (format === "24h") {
      return pad(half * 12 + index);
    }
    return index === 0 ? "12" : pad(index);
  });
}

/** Clock hour behind a dial position. 12 o'clock is hour 0 / 12 of the
    chosen half — the same arithmetic for both formats, because 12 AM is
    hour 0 and 12 PM is hour 12. */
export function hourFromDial(index: number, half: 0 | 1): number {
  return half * 12 + (((index % 12) + 12) % 12);
}

/** Inverse of `hourFromDial`: dial position of an hour inside its half. */
export function dialIndexForHour(hour: number, half: 0 | 1): number {
  return hour - half * 12;
}

/** Dial position of minutes, or null when they are not on a 5-minute mark. */
export function dialIndexForMinute(minute: number): number | null {
  return minute % 5 === 0 ? minute / 5 : null;
}

/** Hours as typed and shown on the tablo: 0–23 or 1–12. */
export function displayHour(hour: number, format: TimeFormat): number {
  if (format === "24h") {
    return hour;
  }
  return hour % 12 === 0 ? 12 : hour % 12;
}

export function dialRadius(size: number): number {
  return size * RING;
}

/** Centre of dial position `index` inside a `size` × `size` dial. */
export function dialLabelPosition(index: number, size: number): DialPoint {
  const angle = (index / 12) * Math.PI * 2;
  return {
    x: size / 2 + dialRadius(size) * Math.sin(angle),
    y: size / 2 - dialRadius(size) * Math.cos(angle),
  };
}

/** Index of the label nearest to a point inside a `size` × `size` dial;
 * null in the central pivot zone. */
export function dialIndexAtPoint(
  x: number,
  y: number,
  size: number,
): number | null {
  const dx = x - size / 2;
  const dy = y - size / 2;
  if (Math.hypot(dx, dy) < size * DEAD_ZONE) {
    return null;
  }

  // 0° at 12 o'clock, clockwise.
  const degrees = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return Math.round(((degrees + 360) % 360) / 30) % 12;
}

/** Value of picking dial position `index` on the active step. The step is
 * left alone so the caller can show the picked label before moving on. */
export function withDialValue(state: ClockState, index: number): ClockState {
  if (state.step === "hours") {
    // A freshly picked hour means :00 until minutes are chosen.
    return {
      ...state,
      hour: hourFromDial(index, state.half),
      minute: state.minute ?? 0,
    };
  }

  return { ...state, minute: (((index % 12) + 12) % 12) * 5 };
}

/** Complete result of a pick: the value, and the step the dial settles on —
 * picking an hour moves the dial to minutes. */
export function applyDialSelection(state: ClockState, index: number): ClockState {
  const next = withDialValue(state, index);
  return next.step === "hours" ? { ...next, step: "minutes" } : next;
}

/** AM/PM — or 00–11 / 12–23 — toggle: a picked hour moves to the other half. */
export function toggleHalf(state: ClockState): ClockState {
  return {
    ...state,
    half: state.half === 0 ? 1 : 0,
    hour: state.hour === null ? null : (state.hour + 12) % 24,
  };
}

/** «Сейчас»: the device wall-clock time. */
export function applyNow(state: ClockState, now: Date): ClockState {
  const hour = now.getHours();
  return {
    ...state,
    hour,
    minute: now.getMinutes(),
    half: hour >= 12 ? 1 : 0,
  };
}

/** Tablo text in the display format. */
export function clockParts(
  state: Pick<ClockState, "hour" | "minute">,
  format: TimeFormat,
): { hours: string; minutes: string; period: string } {
  const { hour, minute } = state;
  // 12-hour times carry no leading zero («7:30 PM»), 24-hour ones do.
  const shownHour =
    hour === null ? "--" : format === "12h" ? String(displayHour(hour, format)) : pad(hour);
  return {
    hours: shownHour,
    minutes: minute === null ? "--" : pad(minute),
    period:
      format === "12h" && hour !== null ? (hour < 12 ? "AM" : "PM") : "",
  };
}

/** Text of a field in the input mode. */
export function clockFieldText(
  value: number | null,
  field: DialStep,
  format: TimeFormat,
): string {
  if (value === null) {
    return "";
  }
  if (field === "hours" && format === "12h") {
    return String(displayHour(value, format));
  }
  return pad(value);
}

/** Typed field → number, or null when empty or out of range: hours 00–23 in
 * `24h` and 1–12 in `12h`, minutes 00–59. */
export function parseClockField(
  raw: string,
  field: DialStep,
  format: TimeFormat,
): number | null {
  const text = raw.trim();
  if (!/^\d{1,2}$/.test(text)) {
    return null;
  }

  const value = Number(text);
  if (field === "minutes") {
    return value <= 59 ? value : null;
  }
  if (format === "12h") {
    return value >= 1 && value <= 12 ? value : null;
  }
  return value <= 23 ? value : null;
}

/** Input-mode hours as a full clock hour: 0–23 is taken as typed in `24h`;
 * 1–12 in `12h` resolves against the chosen half (12 = the half's 0 / 12). */
export function hourFromField(
  value: number,
  format: TimeFormat,
  half: 0 | 1,
): number {
  return format === "24h" ? value : hourFromDial(value % 12, half);
}

/** Result of typing into an input-mode field; null clears the field. */
export function applyClockField(
  state: ClockState,
  field: DialStep,
  value: number | null,
  format: TimeFormat,
): ClockState {
  if (field === "minutes") {
    return { ...state, minute: value };
  }
  if (value === null) {
    return { ...state, hour: null };
  }

  // Same rule as a dial pick: a fresh hour means :00 until minutes are set.
  const hour = hourFromField(value, format, state.half);
  return {
    ...state,
    hour,
    half: hour >= 12 ? 1 : 0,
    minute: state.minute ?? 0,
  };
}

/** Rotation of the dial hand in degrees, 0 at 12 o'clock; null without a value. */
export function dialAngle(state: ClockState): number | null {
  if (state.step === "hours") {
    return state.hour === null
      ? null
      : dialIndexForHour(state.hour, state.half) * 30;
  }
  return state.minute === null ? null : state.minute * 6;
}

/** The angle to draw for a target, as the turn of at most 180° from the angle
    drawn so far. 330° → 30° is then a short step forward to 390°, not a
    sweep back through the whole dial; 0° → 210° goes back to −150°. */
export function nearestRotation(drawn: number, angle: number): number {
  let target = angle;
  while (target - drawn > 180) {
    target -= 360;
  }
  while (drawn - target > 180) {
    target += 360;
  }
  return target;
}

/** Canonical `HH:MM` to save, or null while the time is incomplete. */
export function clockValue(
  hour: number | null,
  minute: number | null,
): string | null {
  return hour === null || minute === null ? null : clockTime(hour, minute);
}
