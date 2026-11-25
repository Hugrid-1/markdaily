import { describe, expect, it } from "vitest";
import { nextCounterValue } from "../src/goals/actions";
import { roundToStep } from "../src/utils/numbers";
import type { Goal } from "../src/types";

const tracker: Goal = {
  id: "water",
  name: "Вода",
  type: "tracker",
  input: "toggle",
  target: null,
  step: 0.25,
  unit: "л",
  icon: "🥤",
  color: "#3ab0f0",
  note: "",
  status: "active",
  schedule: { kind: "daily" },
  format: "number",
  enumValues: [],
  currency: "",
  deadline: null,
  start: null,
  revisions: [{ from: null, target: null, schedule: { kind: "daily" } }],
  milestones: [],
  system: false,
  order: 0,
  createdAt: "",
  updatedAt: "",
};

describe("number precision", () => {
  it("accumulates decimal steps without floating-point drift", () => {
    let value = 0;

    for (let i = 0; i < 4; i += 1) {
      value = Number(nextCounterValue(tracker, value, 1));
    }

    expect(value).toBe(1);
    expect(roundToStep(0.30000000000000004, 0.1)).toBe(0.3);
  });

  it("does not allow negative tracker values", () => {
    expect(nextCounterValue(tracker, 0.25, -2)).toBe(0);
  });
});
