import { afterEach, describe, expect, it } from "vitest";
import {
  applyClockField,
  applyDialSelection,
  applyNow,
  clockFieldText,
  clockParts,
  clockStateFromValue,
  clockValue,
  dialAngle,
  dialIndexAtPoint,
  dialIndexForHour,
  dialIndexForMinute,
  dialLabelPosition,
  dialLabels,
  displayHour,
  hourFromDial,
  nearestRotation,
  parseClockField,
  toggleHalf,
  withDialValue,
} from "../src/utils/clock-dial";
import {
  clockLabelFromDate,
  formatClock,
  formatClockValue,
  getTimeFormat,
  normalizeTimeString,
  parseTime,
  setTimeFormat,
} from "../src/utils/time";

// The format is a module-level singleton: never let one test leak into another.
afterEach(() => {
  setTimeFormat("24h");
});

describe("time format singleton", () => {
  it("defaults to 24-hour and follows setTimeFormat", () => {
    expect(getTimeFormat()).toBe("24h");
    setTimeFormat("12h");
    expect(getTimeFormat()).toBe("12h");
  });
});

describe("formatClock", () => {
  it("shows HH:MM in 24-hour format", () => {
    expect(formatClock(7 * 60 + 5)).toBe("07:05");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(23 * 60 + 59)).toBe("23:59");
  });

  it("shows h:MM AM/PM in 12-hour format", () => {
    setTimeFormat("12h");
    expect(formatClock(19 * 60 + 30)).toBe("7:30 PM");
    expect(formatClock(7 * 60 + 5)).toBe("7:05 AM");
    expect(formatClock(12 * 60)).toBe("12:00 PM");
    expect(formatClock(15)).toBe("12:15 AM");
    // Same notation in either UI locale: AM/PM are not translated.
    expect(formatClock(23 * 60 + 59)).toBe("11:59 PM");
  });

  it("rounds fractional minutes (averages) and never goes negative", () => {
    expect(formatClock(437.6)).toBe("07:18");
    expect(formatClock(-5)).toBe("00:00");
  });
});

describe("formatClockValue", () => {
  it("formats a stored value", () => {
    expect(formatClockValue("7:30")).toBe("07:30");
    setTimeFormat("12h");
    expect(formatClockValue("07:30")).toBe("7:30 AM");
  });

  it("returns an invalid stored value untouched", () => {
    expect(formatClockValue("25:99")).toBe("25:99");
  });
});

describe("clockLabelFromDate", () => {
  it("uses local wall-clock time", () => {
    const closed = new Date(2026, 11, 3, 21, 37);
    expect(clockLabelFromDate(closed)).toBe("21:37");
    setTimeFormat("12h");
    expect(clockLabelFromDate(closed)).toBe("9:37 PM");
  });
});

describe("parseTime", () => {
  it("accepts H(H):MM inside the day and returns the canonical form", () => {
    expect(parseTime("7:05")?.display).toBe("07:05");
    expect(parseTime(" 07:30 ")?.totalMinutes).toBe(450);
    expect(parseTime("00:00")?.totalMinutes).toBe(0);
    expect(normalizeTimeString("7:00")).toBe("07:00");
  });

  it("rejects anything outside 00:00–23:59", () => {
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("25:99")).toBeNull();
    expect(parseTime("12:60")).toBeNull();
    expect(parseTime("7:5")).toBeNull();
    expect(parseTime(730)).toBeNull();
    expect(parseTime(null)).toBeNull();
    expect(normalizeTimeString("7:5")).toBeNull();
  });
});

describe("clock dial: labels and hours", () => {
  it("labels the hours ring per format and half, minutes in 5-minute steps", () => {
    expect(dialLabels("hours", "24h", 0)).toEqual([
      "00", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11",
    ]);
    expect(dialLabels("hours", "24h", 1)).toEqual([
      "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23",
    ]);
    expect(dialLabels("hours", "12h", 0)).toEqual([
      "12", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11",
    ]);
    expect(dialLabels("hours", "12h", 1)).toEqual(dialLabels("hours", "12h", 0));
    expect(dialLabels("minutes", "24h", 1)).toEqual([
      "00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55",
    ]);
  });

  it("maps dial positions to clock hours in both formats", () => {
    expect(hourFromDial(11, 1)).toBe(23);
    expect(hourFromDial(0, 0)).toBe(0); // 12 AM / 00
    expect(hourFromDial(0, 1)).toBe(12); // 12 PM / 12
    expect(hourFromDial(5, 1)).toBe(17); // 5 PM
    expect(hourFromDial(5, 0)).toBe(5); // 5 AM
    expect(hourFromDial(13, 0)).toBe(1); // out-of-range index wraps
    expect(dialIndexForHour(19, 1)).toBe(7);
    expect(dialIndexForHour(0, 0)).toBe(0);
  });

  it("maps minutes to dial marks only when they sit on the 5-minute grid", () => {
    expect(dialIndexForMinute(30)).toBe(6);
    expect(dialIndexForMinute(0)).toBe(0);
    expect(dialIndexForMinute(37)).toBeNull();
  });

  it("shows hours on the tablo as typed: 0–23 or 1–12", () => {
    expect(displayHour(0, "24h")).toBe(0);
    expect(displayHour(19, "24h")).toBe(19);
    expect(displayHour(0, "12h")).toBe(12);
    expect(displayHour(12, "12h")).toBe(12);
    expect(displayHour(19, "12h")).toBe(7);
  });
});

describe("clock dial: state", () => {
  const empty = clockStateFromValue("");

  it("starts empty on the hours step, or from the stored value", () => {
    expect(empty).toEqual({
      hour: null,
      minute: null,
      half: 0,
      step: "hours",
      mode: "dial",
    });
    expect(clockStateFromValue("19:30")).toEqual({
      hour: 19,
      minute: 30,
      half: 1,
      step: "hours",
      mode: "dial",
    });
    // An invalid stored value is not a time: start empty rather than broken.
    expect(clockStateFromValue("25:99")).toEqual(empty);
    expect(clockStateFromValue(null)).toEqual(empty);
  });

  it("picking an hour sets :00 and settles on minutes", () => {
    const shown = withDialValue(empty, 7);
    expect(shown).toMatchObject({ hour: 7, minute: 0, step: "hours" });

    const settled = applyDialSelection(empty, 7);
    expect(settled).toMatchObject({ hour: 7, minute: 0, step: "minutes" });
  });

  it("picking another hour keeps the chosen minutes", () => {
    const rePicked = applyDialSelection(clockStateFromValue("07:30"), 8);
    expect(rePicked).toMatchObject({ hour: 8, minute: 30 });
  });

  it("picking minutes does not move the step", () => {
    const onMinutes = { ...applyDialSelection(empty, 7), step: "minutes" as const };
    expect(applyDialSelection(onMinutes, 6)).toMatchObject({
      hour: 7,
      minute: 30,
      step: "minutes",
    });
  });

  it("toggling the half moves a picked hour by 12 and leaves empty state alone", () => {
    expect(toggleHalf(applyDialSelection(empty, 7))).toMatchObject({
      hour: 19,
      half: 1,
    });
    expect(toggleHalf(clockStateFromValue("19:00"))).toMatchObject({
      hour: 7,
      half: 0,
    });
    expect(toggleHalf(empty)).toMatchObject({ hour: null, half: 1 });
  });

  it("«Сейчас» takes the device wall-clock time and its half", () => {
    expect(applyNow(empty, new Date(2026, 11, 4, 14, 23))).toMatchObject({
      hour: 14,
      minute: 23,
      half: 1,
    });
    expect(applyNow(empty, new Date(2026, 11, 4, 0, 5))).toMatchObject({
      hour: 0,
      minute: 5,
      half: 0,
    });
  });

  it("tablo parts follow the display format", () => {
    const state = clockStateFromValue("07:05");
    expect(clockParts(state, "24h")).toEqual({ hours: "07", minutes: "05", period: "" });
    expect(clockParts(clockStateFromValue("19:30"), "12h")).toEqual({
      hours: "7",
      minutes: "30",
      period: "PM",
    });
    expect(clockParts(clockStateFromValue("00:15"), "12h")).toEqual({
      hours: "12",
      minutes: "15",
      period: "AM",
    });
    expect(clockParts(empty, "24h")).toEqual({ hours: "--", minutes: "--", period: "" });
  });

  it("the hand points at the picked hour or the exact minute", () => {
    expect(dialAngle(clockStateFromValue("19:30"))).toBe(210);
    expect(dialAngle({ ...clockStateFromValue("07:37"), step: "minutes" })).toBe(222);
    expect(dialAngle(empty)).toBeNull();
    expect(dialAngle({ ...empty, step: "minutes" })).toBeNull();
  });

  it("the drawn angle is the nearest turn to the target and still points at it", () => {
    // A fresh picker draws from 0°: 07 is 210°, reached as −150°.
    expect(nearestRotation(0, 210)).toBe(-150);
    expect(nearestRotation(0, 30)).toBe(30);
    // 11 → 01 is a short step forward, not a sweep back round the dial.
    expect(nearestRotation(330, 30)).toBe(390);
    expect(nearestRotation(570, 45)).toBe(405);
    expect(nearestRotation(210, 210)).toBe(210);
    const cases: Array<[number, number]> = [
      [0, 210],
      [330, 30],
      [750, 210],
      [570, 45],
      [-150, 300],
    ];
    for (const [drawn, angle] of cases) {
      const target = nearestRotation(drawn, angle);
      expect(((target - angle) % 360 + 360) % 360).toBe(0);
      expect(Math.abs(target - drawn)).toBeLessThanOrEqual(180);
    }
  });

  it("saves only a complete time, always as canonical HH:MM", () => {
    expect(clockValue(7, 30)).toBe("07:30");
    expect(clockValue(7, null)).toBeNull();
    expect(clockValue(null, 0)).toBeNull();
  });
});

describe("clock dial: typed input", () => {
  const empty = clockStateFromValue("");

  it("accepts hours and minutes inside their range", () => {
    expect(parseClockField("7", "hours", "24h")).toBe(7);
    expect(parseClockField("0", "hours", "24h")).toBe(0);
    expect(parseClockField("23", "hours", "24h")).toBe(23);
    expect(parseClockField("24", "hours", "24h")).toBeNull();
    expect(parseClockField("1", "hours", "12h")).toBe(1);
    expect(parseClockField("12", "hours", "12h")).toBe(12);
    expect(parseClockField("0", "hours", "12h")).toBeNull();
    expect(parseClockField("13", "hours", "12h")).toBeNull();
    expect(parseClockField("00", "minutes", "24h")).toBe(0);
    expect(parseClockField("59", "minutes", "24h")).toBe(59);
    expect(parseClockField("75", "minutes", "24h")).toBeNull();
    expect(parseClockField("", "minutes", "24h")).toBeNull();
    expect(parseClockField("abc", "hours", "24h")).toBeNull();
    expect(parseClockField("7:30", "hours", "24h")).toBeNull();
  });

  it("typing 07 and 37 makes 07:37", () => {
    let state = applyClockField(empty, "hours", parseClockField("07", "hours", "24h"), "24h");
    state = applyClockField(state, "minutes", parseClockField("37", "minutes", "24h"), "24h");
    expect(clockValue(state.hour, state.minute)).toBe("07:37");
  });

  it("resolves 12-hour input against AM/PM and moves the half with 24-hour input", () => {
    const pm = { ...empty, half: 1 as const };
    expect(applyClockField(pm, "hours", 12, "12h")).toMatchObject({ hour: 12, half: 1 });
    expect(applyClockField(pm, "hours", 7, "12h")).toMatchObject({ hour: 19, half: 1 });
    expect(applyClockField(empty, "hours", 12, "12h")).toMatchObject({ hour: 0, half: 0 });
    expect(applyClockField(empty, "hours", 19, "24h")).toMatchObject({ hour: 19, half: 1 });
  });

  it("an invalid field clears the value it used to hold", () => {
    const typed = applyClockField(clockStateFromValue("07:30"), "minutes", null, "24h");
    expect(typed).toMatchObject({ hour: 7, minute: null });
    expect(clockValue(typed.hour, typed.minute)).toBeNull();
    const clearedHour = applyClockField(typed, "hours", null, "24h");
    expect(clearedHour.hour).toBeNull();
  });

  it("field text starts from the state", () => {
    expect(clockFieldText(7, "hours", "24h")).toBe("07");
    expect(clockFieldText(19, "hours", "12h")).toBe("7");
    expect(clockFieldText(0, "hours", "12h")).toBe("12");
    expect(clockFieldText(5, "minutes", "24h")).toBe("05");
    expect(clockFieldText(null, "hours", "24h")).toBe("");
  });
});

describe("clock dial: geometry", () => {
  it("finds the label under a point: top, 3 o'clock, pivot", () => {
    expect(dialIndexAtPoint(144, 10, 288)).toBe(0);
    expect(dialIndexAtPoint(278, 144, 288)).toBe(3);
    expect(dialIndexAtPoint(144, 278, 288)).toBe(6);
    expect(dialIndexAtPoint(10, 144, 288)).toBe(9);
    expect(dialIndexAtPoint(144, 144, 288)).toBeNull();
    expect(dialIndexAtPoint(150, 140, 288)).toBeNull();
    // The same point expressed in percent of the dial.
    expect(dialIndexAtPoint(50, 3.5, 100)).toBe(0);
  });

  it("keeps every 44 px button inside the dial and 44 px apart", () => {
    for (const size of [288, 240]) {
      for (let index = 0; index < 12; index += 1) {
        const { x, y } = dialLabelPosition(index, size);
        expect(x - 22, `${size}: ${index}`).toBeGreaterThanOrEqual(0);
        expect(x + 22, `${size}: ${index}`).toBeLessThanOrEqual(size);
        expect(y - 22, `${size}: ${index}`).toBeGreaterThanOrEqual(0);
        expect(y + 22, `${size}: ${index}`).toBeLessThanOrEqual(size);

        const next = dialLabelPosition((index + 1) % 12, size);
        const gap = Math.hypot(next.x - x, next.y - y);
        expect(gap, `${size}: ${index}`).toBeGreaterThanOrEqual(44);
      }
    }
  });

  it("positions labels clockwise from 12 o'clock", () => {
    const top = dialLabelPosition(0, 288);
    expect(top.x).toBeCloseTo(144);
    expect(top.y).toBeCloseTo(34);
    const right = dialLabelPosition(3, 288);
    expect(right.x).toBeCloseTo(144 + 110);
    expect(right.y).toBeCloseTo(144);
  });
});
