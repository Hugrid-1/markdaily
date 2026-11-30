import type { JournalSettings } from "../types";

export interface DayPathInfo {
  date: string;
  year: number;
  month: number;
}

function normalizeSegment(value: string): string {
  return value.trim().replace(/\\/g, "/").replace(/\/+/g, "/");
}

export function normalizeFolder(value: string): string {
  const normalized = normalizeSegment(value).replace(/^\/+|\/+$/g, "");
  return normalized || "Journal";
}

export function isValidVaultFolder(value: string): boolean {
  const folder = normalizeFolder(value);
  return (
    folder.length > 0 &&
    !folder.includes("..") &&
    !/^[.]/.test(folder) &&
    !/[<>:"|?*]/.test(folder)
  );
}

export function joinVaultPath(...parts: string[]): string {
  return parts
    .map((part) => part.replace(/^\/+|\/+$/g, ""))
    .filter(Boolean)
    .join("/");
}

export function dayPath(settings: JournalSettings, date: string): string {
  const year = date.slice(0, 4);
  const month = date.slice(5, 7);
  return joinVaultPath(
    normalizeFolder(settings.journalFolder),
    year,
    month,
    `${date}.md`,
  );
}

export function attachmentFolderForDate(
  settings: JournalSettings,
  date: string,
): string {
  const year = date.slice(0, 4);
  const month = date.slice(5, 7);
  return joinVaultPath(
    normalizeFolder(settings.attachmentsFolder),
    year,
    month,
  );
}

export function parseDayPath(
  path: string,
  settings: JournalSettings,
): DayPathInfo | null {
  const root = normalizeFolder(settings.journalFolder);
  const relative = normalizeSegment(path);
  if (!relative.startsWith(`${root}/`)) {
    return null;
  }

  const parts = relative.slice(root.length + 1).split("/");
  if (parts.length !== 3) {
    return null;
  }

  const [yearPart, monthPart, fileName] = parts as [string, string, string];
  const year = Number(yearPart);
  const month = Number(monthPart);
  const date = fileName.replace(/\.md$/i, "");

  if (
    !/^\d{4}$/.test(yearPart) ||
    !/^\d{2}$/.test(monthPart) ||
    !/^\d{4}-\d{2}-\d{2}\.md$/i.test(fileName) ||
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    yearPart !== date.slice(0, 4) ||
    monthPart !== date.slice(5, 7)
  ) {
    return null;
  }

  return {
    date,
    year,
    month,
  };
}

export function goalsConfigPath(settings: JournalSettings, file: string): string {
  return joinVaultPath(
    normalizeFolder(settings.journalFolder),
    "config",
    file,
  );
}

// 1.0.5 and earlier stored the config under "_config"; sync plugins treat
// underscore-prefixed folders as service data and skip them, so the goals
// never reached other devices. Reading the old path stays supported.
export function legacyGoalsConfigPath(
  settings: JournalSettings,
  file: string,
): string {
  return joinVaultPath(
    normalizeFolder(settings.journalFolder),
    "_config",
    file,
  );
}

export function attachmentTargetFromPath(path: string): string {
  return path.replace(/^\/+/, "").replace(/\/+/g, "/");
}
