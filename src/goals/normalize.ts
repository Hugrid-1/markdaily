import type {
  BinaryInput,
  Goal,
  GoalMilestone,
  GoalRevision,
  GoalSchedule,
  GoalStatus,
  GoalType,
  GoalValue,
  TrackerFormat,
} from "../types";
import { GOAL_MILESTONES_MAX } from "../constants";
import { compareLocale, intlLocale, t } from "../i18n";
import { createGoalId, isValidGoalId } from "../utils/id";
import { hexColor, isFiniteNumber } from "../utils/numbers";
import { todayIso } from "../utils/date";
import { formatClockValue, parseTime } from "../utils/time";

const TYPES = new Set<GoalType>(["binary", "counter", "tracker", "goal"]);
const BINARY_INPUTS = new Set<BinaryInput>(["toggle", "time"]);
const STATUSES = new Set<GoalStatus>(["active", "done", "archived"]);
const TRACKER_FORMATS = new Set<TrackerFormat>([
  "number",
  "time",
  "money",
  "enum",
]);
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeText(value: unknown, fallback = "", maxLength = 160): string {
  if (typeof value !== "string") {
    return fallback;
  }

  return value.trim().slice(0, maxLength);
}

function safeIso(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date().toISOString();
}

function optionalPositiveNumber(
  value: unknown,
  fallback: number | null = null,
): number | null {
  if (isFiniteNumber(value) && value >= 0) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value.trim().replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return fallback;
}

function stepFor(type: GoalType, value: unknown): number | null {
  if (type === "binary") {
    return null;
  }

  const parsed = optionalPositiveNumber(value, null);
  return parsed && parsed > 0 ? parsed : 1;
}

function targetFor(type: GoalType, value: unknown): number | null {
  if (type !== "counter" && type !== "goal") {
    return null;
  }

  const parsed = optionalPositiveNumber(value, null);
  return parsed && parsed > 0 ? parsed : 1;
}

function inputFor(type: GoalType, value: unknown): BinaryInput {
  if (type !== "binary") {
    return "toggle";
  }

  const normalized = safeText(value, "toggle", 32);
  return BINARY_INPUTS.has(normalized as BinaryInput)
    ? (normalized as BinaryInput)
    : "toggle";
}

function statusFor(value: unknown): GoalStatus {
  if (typeof value === "string" && STATUSES.has(value as GoalStatus)) {
    return value as GoalStatus;
  }

  // Migration: pre-2.0 configs stored the archive flag as a boolean.
  return value === true ? "archived" : "active";
}

function scheduleFor(value: unknown): GoalSchedule {
  if (!isRecord(value)) {
    return { kind: "daily" };
  }

  if (value.kind === "weekdays") {
    const rawDays = Array.isArray(value.days) ? value.days : [];
    const days = Array.from(
      new Set(
        rawDays
          .map((day) => Number(day))
          .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7),
      ),
    ).sort((left, right) => left - right);

    return days.length > 0 ? { kind: "weekdays", days } : { kind: "daily" };
  }

  if (value.kind === "timesPerWeek") {
    const times = Number(value.times);
    return Number.isInteger(times) && times >= 1 && times <= 7
      ? { kind: "timesPerWeek", times }
      : { kind: "timesPerWeek", times: 3 };
  }

  return { kind: "daily" };
}

function formatFor(type: GoalType, value: unknown): TrackerFormat {
  if (type !== "tracker") {
    return "number";
  }

  const normalized = safeText(value, "number", 16);
  return TRACKER_FORMATS.has(normalized as TrackerFormat)
    ? (normalized as TrackerFormat)
    : "number";
}

function enumValuesFor(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: string[] = [];
  for (const item of value) {
    const text = safeText(item, "", 24);
    if (text && !result.includes(text)) {
      result.push(text);
    }
    if (result.length >= 8) {
      break;
    }
  }

  return result;
}

function deadlineFor(value: unknown): string | null {
  if (typeof value !== "string" || !ISO_DATE_PATTERN.test(value.trim())) {
    return null;
  }

  return value.trim();
}

function isoDateOf(value: unknown): string | null {
  if (typeof value === "string" && ISO_DATE_PATTERN.test(value.trim())) {
    return value.trim();
  }
  if (typeof value === "string" && value.length >= 10) {
    const head = value.slice(0, 10);
    if (ISO_DATE_PATTERN.test(head)) {
      return head;
    }
  }
  return null;
}

function sameSchedule(
  left: GoalSchedule,
  right: GoalSchedule,
): boolean {
  if (left.kind !== right.kind) {
    return false;
  }
  if (left.kind === "weekdays" && right.kind === "weekdays") {
    return left.days.join(",") === right.days.join(",");
  }
  if (left.kind === "timesPerWeek" && right.kind === "timesPerWeek") {
    return left.times === right.times;
  }
  return true;
}

function revisionsFor(
  type: GoalType,
  raw: unknown,
  fallbackTarget: number | null,
  fallbackSchedule: GoalSchedule,
): GoalRevision[] {
  const result: GoalRevision[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!isRecord(item)) {
        continue;
      }
      const from = isoDateOf(item.from);
      const target =
        type === "counter" || type === "goal"
          ? optionalPositiveNumber(item.target, null)
          : null;

      result.push({
        from,
        target,
        schedule: scheduleFor(item.schedule),
      });
      if (result.length >= 20) {
        break;
      }
    }
  }

  if (result.length === 0) {
    return [{ from: null, target: fallbackTarget, schedule: fallbackSchedule }];
  }

  // Sort: the base revision (from = null) first, then by date.
  result.sort((left, right) => {
    if (left.from === null) {
      return -1;
    }
    if (right.from === null) {
      return 1;
    }
    return left.from.localeCompare(right.from);
  });

  return collapseRevisions(result);
}

/** Drop consecutive revisions with identical norms (history noise). */
export function collapseRevisions(
  revisions: GoalRevision[],
): GoalRevision[] {
  const result: GoalRevision[] = [];

  for (const revision of revisions) {
    const previous = result[result.length - 1];
    if (
      previous &&
      previous.from !== null &&
      revision.from !== null &&
      previous.target === revision.target &&
      sameSchedule(previous.schedule, revision.schedule)
    ) {
      continue;
    }
    result.push(revision);
  }

  // Collapse everything back into one base revision when norms never
  // actually diverged.
  const first = result[0];
  if (
    result.length > 1 &&
    first !== undefined &&
    result.every((revision) => {
      return (
        first !== revision &&
        first.target === revision.target &&
        sameSchedule(first.schedule, revision.schedule)
      );
    })
  ) {
    return [first];
  }

  return result;
}

function milestonesFor(value: unknown): GoalMilestone[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: GoalMilestone[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const target = optionalPositiveNumber(item.target, null);
    const label = safeText(item.label, "", 80);
    if (target === null || target <= 0) {
      continue;
    }
    result.push({ target, label });
    if (result.length >= GOAL_MILESTONES_MAX) {
      break;
    }
  }

  return result.sort((left, right) => left.target - right.target);
}

export function normalizeGoal(
  raw: unknown,
  fallbackOrder = 0,
  usedIds?: Set<string>,
  allowReservedId = false,
): Goal | null {
  if (!isRecord(raw)) {
    return null;
  }

  const typeCandidate = safeText(raw.type, "counter", 32) as GoalType;
  const type = TYPES.has(typeCandidate) ? typeCandidate : "counter";
  const name = safeText(raw.name, t("goals.defaultName"), 120) || t("goals.defaultName");

  const rawId = safeText(raw.id, "", 64);
  const used = usedIds ?? new Set<string>();
  let id =
    rawId && isValidGoalId(rawId) && (allowReservedId || !used.has(rawId))
      ? rawId
      : createGoalId(name, used);

  while (!allowReservedId && used.has(id)) {
    id = createGoalId(name, used);
  }
  used.add(id);

  const format = formatFor(type, raw.format);

  const target = targetFor(type, raw.target);
  const schedule = scheduleFor(raw.schedule);
  const hasRawRevisions = Array.isArray(raw.revisions);
  const revisions = revisionsFor(type, raw.revisions, target, schedule);

  // Hand-edited frontmatter: the last dated revision is the source of
  // truth for «what applies now».
  const lastRevision = revisions[revisions.length - 1];
  const effectiveTarget =
    hasRawRevisions && lastRevision && lastRevision.from !== null
      ? lastRevision.target
      : target;
  const effectiveSchedule =
    hasRawRevisions && lastRevision && lastRevision.from !== null
      ? lastRevision.schedule
      : schedule;

  return {
    id,
    name,
    type,
    input: inputFor(type, raw.input),
    target: effectiveTarget,
    step: stepFor(type, raw.step),
    unit: safeText(raw.unit, "", 32),
    icon: safeText(raw.icon, "★", 12),
    color: hexColor(raw.color),
    note: safeText(raw.note, "", 1_000),
    status: statusFor(raw.status ?? raw.archived),
    schedule: effectiveSchedule,
    format,
    enumValues: format === "enum" ? enumValuesFor(raw.enumValues) : [],
    currency:
      type === "tracker" && format === "money"
        ? safeText(raw.currency, "", 8)
        : "",
    deadline: type === "goal" ? deadlineFor(raw.deadline) : null,
    // Legacy goals without an explicit start count from their creation.
    start:
      isoDateOf(raw.start) ??
      isoDateOf(safeIso(raw.createdAt ?? raw.created)),
    revisions,
    milestones: type === "goal" ? milestonesFor(raw.milestones) : [],
    system: raw.system === true,
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : fallbackOrder,
    createdAt: safeIso(raw.createdAt ?? raw.created),
    updatedAt: safeIso(raw.updatedAt ?? raw.updated),
  };
}

export function normalizeGoals(raw: unknown): Goal[] {
  const usedIds = new Set<string>();
  const result: Goal[] = [];

  if (!Array.isArray(raw)) {
    return result;
  }

  for (const value of raw) {
    const normalized = normalizeGoal(value, result.length, usedIds);
    if (normalized) {
      result.push(normalized);
    }
  }

  result.sort(
    (left, right) =>
      left.order - right.order ||
      left.createdAt.localeCompare(right.createdAt) ||
      left.name.localeCompare(right.name, compareLocale()),
  );

  return result.map((goal, index) => ({ ...goal, order: index }));
}

/**
 * Permanent deletion from the configuration. Values already written into
 * day notes are untouched — they become orphaned history, exactly as the
 * goals-trackers spec allows.
 */
export function withoutGoal(goals: Goal[], goalId: string): Goal[] {
  return goals
    .filter((goal) => goal.id !== goalId)
    .map((goal, index) => ({ ...goal, order: index }));
}

export interface GoalDraft {
  name: string;
  type: GoalType;
  input: BinaryInput;
  target: string;
  step: string;
  unit: string;
  icon: string;
  color: string;
  note: string;
  scheduleKind: "daily" | "weekdays" | "timesPerWeek";
  scheduleDays: number[];
  scheduleTimes: string;
  format: TrackerFormat;
  enumValues: string[];
  currency: string;
  deadline: string;
  /** ISO start date; empty = today at creation / unchanged at update. */
  start: string;
  milestones: GoalMilestone[];
}

export function parseDraftNumber(value: string): number | null {
  if (!value.trim()) {
    return null;
  }

  const parsed = Number(value.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function scheduleFromDraft(draft: GoalDraft): GoalSchedule {
  if (draft.scheduleKind === "weekdays") {
    const days = Array.from(new Set(draft.scheduleDays)).filter(
      (day) => Number.isInteger(day) && day >= 1 && day <= 7,
    );
    return days.length > 0
      ? { kind: "weekdays", days: [...days].sort((left, right) => left - right) }
      : { kind: "daily" };
  }

  if (draft.scheduleKind === "timesPerWeek") {
    const times = Number(draft.scheduleTimes);
    return {
      kind: "timesPerWeek",
      times: Number.isInteger(times) && times >= 1 && times <= 7 ? times : 3,
    };
  }

  return { kind: "daily" };
}

export function createGoalFromDraft(
  draft: GoalDraft,
  existing: Goal[],
): Goal {
  const usedIds = new Set(existing.map((goal) => goal.id));
  const timestamp = new Date().toISOString();
  const target =
    draft.type === "counter" || draft.type === "goal"
      ? parseDraftNumber(draft.target) ?? 1
      : null;
  const schedule = scheduleFromDraft(draft);

  return {
    id: createGoalId(draft.name, usedIds),
    name: draft.name.trim().slice(0, 120) || t("goals.defaultName"),
    type: draft.type,
    input: draft.type === "binary" ? draft.input : "toggle",
    target,
    step:
      draft.type === "binary"
        ? null
        : parseDraftNumber(draft.step) ?? 1,
    unit: draft.unit.trim().slice(0, 32),
    icon: draft.icon.trim().slice(0, 12) || "★",
    color: hexColor(draft.color),
    note: draft.note.trim().slice(0, 1_000),
    status: "active",
    schedule,
    format: draft.type === "tracker" ? draft.format : "number",
    enumValues: draft.type === "tracker" && draft.format === "enum"
      ? draft.enumValues.slice(0, 8)
      : [],
    currency: draft.type === "tracker" && draft.format === "money"
      ? draft.currency.trim().slice(0, 8)
      : "",
    deadline: draft.type === "goal" ? deadlineFor(draft.deadline) : null,
    start: isoDateOf(draft.start) ?? todayIso(),
    revisions: [
      {
        from: null,
        target,
        schedule,
      },
    ],
    milestones: draft.type === "goal" ? milestonesFor(draft.milestones) : [],
    system: false,
    order: existing.length,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function updateGoalFromDraft(
  original: Goal,
  draft: GoalDraft,
): Goal {
  const schedule = scheduleFromDraft(draft);
  const target =
    draft.type === "counter" || draft.type === "goal"
      ? parseDraftNumber(draft.target) ?? original.target ?? 1
      : original.target;

  // A change of target or schedule creates a revision effective today;
  // past days keep their own norm.
  const targetChanged =
    (target ?? null) !== (original.target ?? null);
  const scheduleChanged = !sameSchedule(schedule, original.schedule);
  let revisions = [...original.revisions];
  const last = revisions[revisions.length - 1];
  const today = todayIso();

  if (targetChanged || scheduleChanged) {
    if (last && last.from === today) {
      revisions[revisions.length - 1] = { from: today, target, schedule };
    } else {
      revisions.push({ from: today, target, schedule });
    }
  }
  revisions = collapseRevisions(revisions);

  return normalizeGoal(
    {
      ...original,
      name: draft.name,
      type: original.type,
      input: draft.type === "binary" ? draft.input : "toggle",
      target,
      step: draft.step,
      unit: draft.unit,
      icon: draft.icon,
      color: draft.color,
      note: draft.note,
      status: original.status,
      schedule,
      start: isoDateOf(draft.start) ?? original.start,
      revisions,
      milestones: draft.milestones,
      format: original.type === "tracker" ? draft.format : original.format,
      enumValues:
        original.type === "tracker" && draft.format === "enum"
          ? draft.enumValues
          : original.type === "tracker"
            ? []
            : original.enumValues,
      currency:
        original.type === "tracker" && draft.format === "money"
          ? draft.currency
          : original.type === "tracker"
            ? ""
            : original.currency,
      deadline:
        original.type === "goal" ? deadlineFor(draft.deadline) : null,
    },
    original.order,
    new Set([original.id]),
    true,
  ) ?? original;
}

/** A check-off that records the time of day it happened («Отметка · время»). */
export function isTimeOfDayGoal(goal: Pick<Goal, "type" | "input">): boolean {
  return goal.type === "binary" && goal.input === "time";
}

export function goalValueDisplay(goal: Goal, value: GoalValue | null | undefined): string {
  if (value === undefined || value === null) {
    return "—";
  }

  if (goal.type === "binary") {
    if (goal.input === "time" && typeof value === "string") {
      return formatClockValue(value);
    }
    return value === true ? t("goals.value.done") : t("goals.value.skipped");
  }

  if (!isFiniteNumber(value)) {
    return String(value);
  }

  if (goal.type === "tracker" && goal.format === "time") {
    return formatDuration(value);
  }

  if (goal.type === "tracker" && goal.format === "money") {
    return `${formatAmount(value)}${goal.currency ? ` ${goal.currency}` : ""}`;
  }

  if (goal.type === "tracker" && goal.format === "enum") {
    return String(value);
  }

  return goal.unit ? `${value} ${goal.unit}` : String(value);
}

export function formatAmount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString(intlLocale(), { maximumFractionDigits: 2 });
}

export function formatDuration(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return t("goals.duration.minutes", { value: rest });
  }
  if (rest === 0) {
    return t("goals.duration.hours", { value: hours });
  }
  return t("goals.duration.hoursMinutes", { hours, minutes: rest });
}

export function goalIsCompleted(goal: Goal, value: GoalValue | null | undefined): boolean {
  if (value === null || value === undefined) {
    return false;
  }

  if (goal.type === "binary") {
    // A time is only complete when it is a real time of day (00:00–23:59).
    return goal.input === "time" ? parseTime(value) !== null : value === true;
  }

  if (goal.type === "tracker" && goal.format === "enum") {
    return typeof value === "string" && value.length > 0;
  }

  const numeric = isFiniteNumber(value) ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return false;
  }

  if (goal.type === "counter") {
    return numeric >= (goal.target ?? 1);
  }

  return numeric > 0;
}
