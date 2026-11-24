// Pure helpers for day-section collapse state, shared by DayScreen and
// covered by unit tests. UI preference lives in settings; the closed-day
// auto-collapse is a local override and never writes preferences.

import type { DaySectionId, DaySectionsPreference } from "../../types";

export type SectionOverrides = Partial<Record<DaySectionId, boolean>>;

/** Resolved collapsed state for one section.
 * - editable day: user preference (default expanded);
 * - closed day: auto-collapsed unless the user manually toggled in this view. */
export function resolveSectionCollapsed(
  sectionId: DaySectionId,
  closed: boolean,
  preferences: DaySectionsPreference,
  overrides: SectionOverrides,
): boolean {
  if (closed) {
    return overrides[sectionId] ?? true;
  }

  return overrides[sectionId] ?? preferences[sectionId] ?? false;
}

/** Next override value for a toggle in the current mode. In the editable
 * day the result is also the new persisted preference (see DayScreen). */
export function nextSectionOverride(
  sectionId: DaySectionId,
  closed: boolean,
  preferences: DaySectionsPreference,
  overrides: SectionOverrides,
): { overrides: SectionOverrides; preferenceValue: boolean } {
  const current = resolveSectionCollapsed(
    sectionId,
    closed,
    preferences,
    overrides,
  );
  const next = !current;

  return {
    overrides: { ...overrides, [sectionId]: next },
    preferenceValue: next,
  };
}
