import { describe, expect, it } from "vitest";
import {
  addIsoDays,
  diffInDays,
  inclusiveDateRange,
  parseIsoDate,
} from "../src/utils/date";

describe("date utilities", () => {
  it("adds days across month boundaries using local calendar dates", () => {
    expect(addIsoDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addIsoDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("handles leap years", () => {
    expect(addIsoDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(parseIsoDate("2026-02-29")).toBeNull();
  });

  it("calculates inclusive ranges", () => {
    expect(diffInDays("2026-11-01", "2026-11-03")).toBe(2);
    expect(inclusiveDateRange("2026-11-02", "2026-11-04")).toEqual([
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
    ]);
  });
});
