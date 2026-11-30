import { DEFAULT_SETTINGS } from "../constants";
import type {
  DaySectionsPreference,
  EditorMode,
  EditorSize,
  JournalSettings,
} from "../types";
import { isValidVaultFolder, normalizeFolder } from "../utils/paths";
import { hexColor } from "../utils/numbers";
import { t } from "../i18n";

const EDITOR_SIZES = new Set<EditorSize>(["collapsed", "normal", "expanded"]);
const EDITOR_MODES = new Set<EditorMode>(["edit", "live", "preview"]);
const LANGUAGES = new Set(["auto", "ru", "en"]);

function dayTemplateFor(value: unknown): string {
  return typeof value === "string" ? value.trim() : DEFAULT_SETTINGS.dayTemplate;
}

function languageFor(value: unknown): JournalSettings["language"] {
  return typeof value === "string" && LANGUAGES.has(value)
    ? (value as JournalSettings["language"])
    : DEFAULT_SETTINGS.language;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function editorSizeFor(value: unknown): EditorSize {
  return typeof value === "string" && EDITOR_SIZES.has(value as EditorSize)
    ? (value as EditorSize)
    : DEFAULT_SETTINGS.editorSize;
}

function editorModeFor(value: unknown): EditorMode {
  return typeof value === "string" && EDITOR_MODES.has(value as EditorMode)
    ? (value as EditorMode)
    : DEFAULT_SETTINGS.editorMode;
}

function daySectionsFor(value: unknown): DaySectionsPreference {
  const source = isRecord(value) ? value : {};
  const flag = (key: keyof DaySectionsPreference): boolean =>
    source[key] === true;

  return {
    media: flag("media"),
    goals: flag("goals"),
    wellbeing: flag("wellbeing"),
  };
}

export function validateSettings(raw: unknown): JournalSettings {
  const source =
    typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const journalFolder = normalizeFolder(
    typeof source.journalFolder === "string"
      ? source.journalFolder
      : DEFAULT_SETTINGS.journalFolder,
  );
  const attachmentsFolder = normalizeFolder(
    typeof source.attachmentsFolder === "string"
      ? source.attachmentsFolder
      : DEFAULT_SETTINGS.attachmentsFolder,
  );

  // Preserve keys written by newer plugin versions instead of dropping
  // them on the next save.
  const unknown: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (!(key in DEFAULT_SETTINGS)) {
      unknown[key] = value;
    }
  }

  return {
    ...unknown,
    journalFolder: isValidVaultFolder(journalFolder)
      ? journalFolder
      : DEFAULT_SETTINGS.journalFolder,
    attachmentsFolder: isValidVaultFolder(attachmentsFolder)
      ? attachmentsFolder
      : DEFAULT_SETTINGS.attachmentsFolder,
    accentColor: hexColor(source.accentColor, DEFAULT_SETTINGS.accentColor),
    hapticsEnabled:
      typeof source.hapticsEnabled === "boolean"
        ? source.hapticsEnabled
        : DEFAULT_SETTINGS.hapticsEnabled,
    reduceMotion:
      typeof source.reduceMotion === "boolean"
        ? source.reduceMotion
        : DEFAULT_SETTINGS.reduceMotion,
    language: languageFor(source.language),
    dayTemplate: dayTemplateFor(source.dayTemplate),
    readableNotes: source.readableNotes !== false,
    editorSize: editorSizeFor(source.editorSize),
    editorMode: editorModeFor(source.editorMode),
    daySections: daySectionsFor(source.daySections),
    hideCompletedGoals: source.hideCompletedGoals === true,
  };
}

export function cloneSettings(settings: JournalSettings): JournalSettings {
  return { ...settings, daySections: { ...settings.daySections } };
}

export function settingsIssue(settings: JournalSettings): string | null {
  if (!isValidVaultFolder(settings.journalFolder)) {
    return t("settings.issue.journal");
  }

  if (!isValidVaultFolder(settings.attachmentsFolder)) {
    return t("settings.issue.attachments");
  }

  return null;
}
