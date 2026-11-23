import { App, TFile, normalizePath } from "obsidian";
import { GOALS_FILE_NAME, SCHEMA_VERSION, STATS_FILE_NAME } from "../constants";
import type { JournalSettings } from "../types";
import { errorMessage, isAlreadyExists } from "../utils/errors";
import { goalsConfigPath } from "../utils/paths";

const GOALS_CONFIG_BODY =
  "# Цели и трекеры\n\nНастройки хранятся во frontmatter этого файла и остаются читаемыми Markdown-документом даже после удаления плагина.\n";

const STATS_CONFIG_BODY =
  "# Статистика Daily Journal Pro\n\nОписания графиков и их раскладка хранятся во frontmatter этого файла.\n";

async function createIfMissing(
  app: App,
  path: string,
  content: string,
): Promise<void> {
  if (app.vault.getAbstractFileByPath(path) instanceof TFile) {
    return;
  }

  try {
    await app.vault.create(path, content);
  } catch (error) {
    if (
      app.vault.getAbstractFileByPath(normalizePath(path)) instanceof TFile ||
      isAlreadyExists(error)
    ) {
      return;
    }

    throw new Error(`Не удалось создать ${path}: ${errorMessage(error)}`);
  }
}

export async function ensureConfigFiles(
  app: App,
  getSettings: () => JournalSettings,
): Promise<void> {
  const settings = getSettings();
  const configFolder = normalizePath(`${settings.journalFolder}/_config`);

  if (!app.vault.getAbstractFileByPath(configFolder)) {
    try {
      await app.vault.createFolder(configFolder);
    } catch (error) {
      if (
        app.vault.getAbstractFileByPath(configFolder) ||
        isAlreadyExists(error)
      ) {
        // The folder appeared concurrently; continue with file creation.
      } else {
        throw new Error(
          `Не удалось создать ${configFolder}: ${errorMessage(error)}`,
        );
      }
    }
  }

  await createIfMissing(
    app,
    normalizePath(goalsConfigPath(settings, GOALS_FILE_NAME)),
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_goals: []\n---\n${GOALS_CONFIG_BODY}`,
  );

  await createIfMissing(
    app,
    normalizePath(goalsConfigPath(settings, STATS_FILE_NAME)),
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_charts: []\ndjp_layout: []\n---\n${STATS_CONFIG_BODY}`,
  );
}

export function getConfigFile(
  app: App,
  getSettings: () => JournalSettings,
  fileName: string,
): TFile {
  const path = normalizePath(goalsConfigPath(getSettings(), fileName));
  const file = app.vault.getAbstractFileByPath(path);

  if (!(file instanceof TFile)) {
    throw new Error(`Конфигурационный файл не найден: ${path}`);
  }

  return file;
}
