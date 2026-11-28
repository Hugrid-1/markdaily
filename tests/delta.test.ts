import { describe, expect, it } from "vitest";
import {
  formatPercentDelta,
  formatValueDelta,
} from "../src/stats/delta";

describe("formatPercentDelta", () => {
  it("shows a rise with the arrow and percentage points", () => {
    expect(formatPercentDelta(52, 45)).toBe("▲ +7 п.п.");
  });

  it("shows a fall", () => {
    expect(formatPercentDelta(40, 52)).toBe("▼ −12 п.п.");
  });

  it("rounds to whole points", () => {
    expect(formatPercentDelta(51.4, 48.2)).toBe("▲ +3 п.п.");
  });

  it("marks no change", () => {
    expect(formatPercentDelta(50, 50)).toBe("±0");
  });

  it("returns nothing without a previous window", () => {
    expect(formatPercentDelta(50, null)).toBe("");
  });
});

describe("formatValueDelta", () => {
  it("formats rises through the given formatter", () => {
    expect(formatValueDelta(25, 20, (v) => `${v}`)).toBe("▲ +5");
  });

  it("formats falls with an absolute value", () => {
    expect(formatValueDelta(20, 25.5, (v) => `${v}`)).toBe("▼ −5.5");
  });

  it("tolerates floating noise", () => {
    expect(formatValueDelta(3.0000001, 3, (v) => `${v}`)).toBe("±0");
  });

  it("returns nothing without a previous window", () => {
    expect(formatValueDelta(10, null, (v) => `${v}`)).toBe("");
  });
});
