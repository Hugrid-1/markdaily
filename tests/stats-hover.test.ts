import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DayMap } from "../src/components/stats/DayMap";
import { dayStatus, type Selection } from "../src/components/stats/shared";
import { emptyDay } from "../src/data/day-schema";
import { historyDay } from "../src/stats/history";
import { buildOverview } from "../src/stats/overview";
import { formatMediumDate } from "../src/utils/date";

vi.mock("../src/hooks/useElementSize", () => ({
  useElementSize: () => ({ ref: null, size: { width: 1100, height: 200 } }),
}));
vi.mock("../src/components/day/DayFlame", () => ({ DayFlame: () => null }));

const missing = "2026-12-31";
const open = "2027-01-01";
const closed = "2026-12-30";
const data = buildOverview(
  [],
  new Map([
    [open, historyDay(emptyDay(open))],
    [closed, { ...historyDay(emptyDay(closed)), closedAt: closed + "T18:00:00Z" }],
  ]),
  "2027-01-02",
  7,
);

function calendar(hover: string | null, selected: string | null = null) {
  const view: Selection = {
    data,
    today: data.end,
    selected,
    hover,
    preview: vi.fn(),
    select: vi.fn(),
    inspect: vi.fn(),
    openDay: vi.fn(),
  };
  return renderToStaticMarkup(createElement(DayMap, { view }));
}

describe("statistics hover and selection", () => {
  it.each([missing, open, closed])("previews %s without expanding the calendar", (date) => {
    const html = calendar(date);
    expect(html).toMatch(new RegExp(`data-date="${date}" class="[^"]*is-current`));
    expect(html).not.toContain("md-date-nav");
    expect(html).not.toContain("md-day-info");
    expect(html).toContain('class="md-map-preview"');
    expect(html).toContain(formatMediumDate(date) + " · " + dayStatus(data, date));
  });

  it("keeps the pinned day while another date is highlighted", () => {
    const pinned = calendar(null, open);
    const preview = calendar(missing, open);
    expect(preview).toContain("md-date-nav");
    expect(preview).toContain("md-day-info");
    expect(preview.split("<aside")[1]).toBe(pinned.split("<aside")[1]);
    expect(calendar(null)).not.toContain("md-date-nav");
  });
});
