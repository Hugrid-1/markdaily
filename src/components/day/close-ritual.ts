// Pure state machine of the day-closing ritual — no Obsidian/React
// imports, covered by unit tests. Guarantees: an error never yields the
// success scene, and celebrate only follows a successful close.

export type RitualPhase = "form" | "saving" | "celebrate";

export interface RitualState {
  phase: RitualPhase;
  /** Error message shown inside the modal (never triggers celebrate). */
  error: string | null;
}

/** Fallback auto-dismiss of the celebrate modal: the scene waits for the
 * «Ок» button, but never blocks longer than this. */
export const CELEBRATE_AUTO_CLOSE_MS = 20_000;

export const ritualInitial: RitualState = { phase: "form", error: null };

export type RitualEvent =
  | { type: "confirm" }
  | { type: "succeeded" }
  | { type: "failed"; message: string }
  | { type: "dismissed" };

export function ritualNext(
  state: RitualState,
  event: RitualEvent,
): RitualState {
  switch (event.type) {
    case "confirm":
      if (state.phase === "form") {
        return { phase: "saving", error: null };
      }
      return state;

    case "succeeded":
      if (state.phase === "saving") {
        // Success — and only success — starts the joyful scene.
        return { phase: "celebrate", error: null };
      }
      return state;

    case "failed":
      // Stay in the editable form with the error visible; no celebration.
      if (state.phase === "saving" || state.phase === "form") {
        return { phase: "form", error: event.message };
      }
      return state;

    case "dismissed":
      if (state.phase === "celebrate") {
        return ritualInitial;
      }
      return state;
  }
}

/** True while the Save button must be disabled/busy. */
export function ritualBusy(state: RitualState): boolean {
  return state.phase === "saving" || state.phase === "celebrate";
}
