import { DEFAULT_SETTINGS } from "../constants";
import type { JournalSettings } from "../types";
import { isValidVaultFolder, normalizeFolder } from "../utils/paths";
import { hexColor } from "../utils/numbers";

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

  return {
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
  };
}

export function cloneSettings(settings: JournalSettings): JournalSettings {
  return { ...settings };
}

export function settingsIssue(settings: JournalSettings): string | null {
  if (!isValidVaultFolder(settings.journalFolder)) {
    return "Некорректная папка дневника — использована Journal";
  }

  if (!isValidVaultFolder(settings.attachmentsFolder)) {
    return "Некорректная папка вложений — использована attachments";
  }

  return null;
}
