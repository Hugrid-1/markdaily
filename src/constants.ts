import type { JournalSettings } from "./types";

export const PLUGIN_ID = "markdaily";
export const SCHEMA_VERSION = 2;
export const AUTOSAVE_MS = 1_000;
export const GALLERY_PAGE_SIZE = 24;
export const GALLERY_BATCH_SIZE = 12;

export const DJP_ICON = "calendar";

export const DAY_VIEW_ID = `${PLUGIN_ID}-day`;
export const DASHBOARD_VIEW_ID = `${PLUGIN_ID}-dashboard`;
export const GALLERY_VIEW_ID = `${PLUGIN_ID}-gallery`;
export const STATS_VIEW_ID = `${PLUGIN_ID}-stats`;
export const GOALS_VIEW_ID = `${PLUGIN_ID}-goals`;
export const GOAL_DETAIL_VIEW_ID = `${PLUGIN_ID}-goal-detail`;

export const DASHBOARD_PAGE_SIZE = 36;

export const GOALS_FILE_NAME = "goals.md";
export const STATS_FILE_NAME = "stats.md";

export const GOAL_ID_PATTERN =
  /^[\p{L}\p{N}][\p{L}\p{N}_-]{1,63}$/u;

/** Soft warning threshold for active goals (no blocking). */
export const GOALS_SOFT_LIMIT = 25;
/** Hard cap for active goals. */
export const GOALS_HARD_LIMIT = 100;
/** Max milestones per long-term goal. */
export const GOAL_MILESTONES_MAX = 10;

export const DEFAULT_SETTINGS: JournalSettings = {
  language: "auto",
  timeFormat: "24h",
  dayTemplate: "",
  readableNotes: true,
  journalFolder: "Journal",
  attachmentsFolder: "attachments",
  accentColor: "#8b7cf6",
  hapticsEnabled: true,
  reduceMotion: false,
  editorSize: "normal",
  editorMode: "edit",
  daySections: {
    media: false,
    goals: false,
    wellbeing: false,
  },
  hideCompletedGoals: false,
};

export const RU_WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"] as const;
export const RU_LONG_WEEKDAYS = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
] as const;

export const RU_SHORT_MONTHS = [
  "янв",
  "фев",
  "мар",
  "апр",
  "мая",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
] as const;

export const RU_LONG_MONTHS = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
] as const;
