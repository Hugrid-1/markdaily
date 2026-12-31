import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WellbeingSection } from "../src/components/day/WellbeingSection";
import { WellbeingIcon } from "../src/components/day/WellbeingIcon";
import { WELLBEING_LEVELS, type WellbeingKind } from "../src/components/day/day-faces";
import { playExpression } from "../src/components/day/wellbeing-motion";

function scales(readOnly = false) {
  return renderToStaticMarkup(
    createElement(WellbeingSection, {
      mood: 4,
      energy: 1,
      locked: readOnly,
      readOnly,
      collapsed: false,
      reduceMotion: false,
      onSelect: () => {},
    }),
  );
}

describe("living wellbeing scales", () => {
  it("renders two independent selections with local SVG paint references", () => {
    const html = scales();
    expect(html.match(/role="group"/g)).toHaveLength(2);
    expect(html.match(/<button/g)).toHaveLength(10);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, id] of html.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id);
  });

  it("shows only static facts for a completed day", () => {
    const html = scales(true);
    expect(html).not.toContain("<button");
    expect(html).not.toContain("djp-face__flair");
    expect(html.match(/class="djp-face"/g)).toHaveLength(2);
    expect(html).toContain('data-kind="mood" data-level="4"');
    expect(html).toContain('data-kind="energy" data-level="1"');
  });

  // Exercise the timelines against the SVG parts actually rendered for
  // each level. A missing target must not silently drop a gesture.
  function gesture(kind: WellbeingKind, value: number, mode: "idle" | "pick", compact: boolean) {
    const html = renderToStaticMarkup(createElement(WellbeingIcon, { kind, value, live: true }));
    const tracks: string[] = [];
    const find = (selector: string) => {
      const name = selector.slice(1);
      return Array.from(html.matchAll(/ class="([^"]+)"/g))
        .filter((m) => m[1] === name)
        .map(() => ({
          animate(frames: Keyframe[], { duration, delay }: { duration: number; delay: number }) {
            expect(duration).toBeGreaterThan(0);
            expect(delay).toBeGreaterThanOrEqual(0);
            const offsets = frames.map((f) => f.offset);
            expect(offsets[0]).toBe(0);
            expect(offsets.at(-1)).toBe(1);
            expect(offsets).toEqual([...offsets].sort((a, b) => Number(a) - Number(b)));
            expect(JSON.stringify(frames)).not.toMatch(/NaN|Infinity|undefined/);
            tracks.push(name + JSON.stringify(frames));
          },
        }));
    };
    const svg = {
      dataset: { kind, level: String(value) },
      querySelectorAll: find,
      querySelector: (s: string) => find(s)[0],
    };
    playExpression(svg as unknown as SVGSVGElement, mode, compact);
    expect(tracks.length).toBeGreaterThan(2);
    return tracks.join(" ");
  }

  for (const compact of [false, true]) {
    it(`plays all 20 distinct gestures at ${compact ? "phone" : "desktop"} size`, () => {
      const result = new Set<string>();
      for (const kind of ["mood", "energy"] as const) {
        for (const n of WELLBEING_LEVELS) {
          result.add(gesture(kind, n, "idle", compact));
          result.add(gesture(kind, n, "pick", compact));
        }
      }
      expect(result.size).toBe(20);
    });
  }
});
