import { App, TFile, normalizePath } from "obsidian";
import { GOALS_FILE_NAME, SCHEMA_VERSION, STATS_FILE_NAME } from "../constants";
import type { JournalSettings } from "../types";
import { errorMessage, isAlreadyExists } from "../utils/errors";
import { goalsConfigPath, legacyGoalsConfigPath } from "../utils/paths";
import { parseMarkdownDocument } from "./markdown";

import { t } from "../i18n";

/** Config-file headers are resolved at call time: module-level `t()`
 * baked the default locale at import (before onload resolves the user's
 * language), so files created on an English app got Russian headers. */
export function goalsConfigBody(): string {
  return t("config.goalsHeader");
}

export function statsConfigBody(): string {
  return t("config.statsHeader");
}

async function createIfMissing(
  app: App,
  path: string,
  content: string,
): Promise<void> {
  // Disk truth beats a possibly stale vault index: a file that exists on
  // disk must never be overwritten with the empty template.
  try {
    if (await app.vault.adapter.exists(path)) {
      return;
    }
  } catch {
    // Adapter failure: fall through to the index-based path below.
  }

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

    throw new Error(t("config.createFailed", { path, error: errorMessage(error) }));
  }
}

export async function ensureConfigFiles(
  app: App,
  getSettings: () => JournalSettings,
): Promise<void> {
  const settings = getSettings();
  const configFolder = normalizePath(`${settings.journalFolder}/config`);

  // The folder MUST exist before both the migration (its adapter-level
  // copy fails with ENOENT otherwise) and the file creation below.
  await ensureFolder(app, configFolder);

  await migrateOnce(app, settings);

  await createIfMissing(
    app,
    normalizePath(goalsConfigPath(settings, GOALS_FILE_NAME)),
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_template: true\ndjp_goals: []\n---\n${goalsConfigBody()}`,
  );

  await createIfMissing(
    app,
    normalizePath(goalsConfigPath(settings, STATS_FILE_NAME)),
    `---\ndjp_version: ${SCHEMA_VERSION}\ndjp_template: true\ndjp_charts: []\ndjp_layout: []\n---\n${statsConfigBody()}`,
  );
}

async function ensureFolder(app: App, folder: string): Promise<void> {
  if (app.vault.getAbstractFileByPath(folder)) {
    return;
  }

  try {
    await app.vault.createFolder(folder);
  } catch (error) {
    if (
      app.vault.getAbstractFileByPath(folder) ||
      isAlreadyExists(error)
    ) {
      // The folder appeared concurrently; continue.
      return;
    }
    throw new Error(
      t("config.folderCreateFailed", { folder, error: errorMessage(error) }),
    );
  }
}

export async function getConfigFile(
  app: App,
  getSettings: () => JournalSettings,
  fileName: string,
): Promise<TFile> {
  const settings = getSettings();
  const path = normalizePath(goalsConfigPath(settings, fileName));
  const file = app.vault.getAbstractFileByPath(path);

  if (file instanceof TFile) {
    return file;
  }

  // A vault synced from a device on an older Markdaily may still carry the
  // config at the legacy path; read it rather than reporting missing goals.
  const legacyPath = normalizePath(legacyGoalsConfigPath(settings, fileName));
  const legacyFile = app.vault.getAbstractFileByPath(legacyPath);
  if (legacyFile instanceof TFile) {
    return legacyFile;
  }

  // Right after the migration (or a vault copy) the tree can miss a file
  // that exists on disk; wait for the watcher instead of failing the read.
  const waited = await waitForRegisteredFile(app, [path, legacyPath]);
  if (waited instanceof TFile) {
    return waited;
  }

  throw new Error(t("config.fileNotFound", { path }));
}

/** Waits for the vault tree to register a file that the adapter reports
 * present on disk (the tree lags the disk right after the migration or
 * a vault copy). Returns the first tree node that shows up. */
async function waitForRegisteredFile(
  app: App,
  paths: string[],
): Promise<TFile | null> {
  // A cold app start can still be indexing the vault; the retry wrapper
  // around config reads heals shorter gaps, this covers long ones.
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    for (const path of paths) {
      const file = app.vault.getAbstractFileByPath(path);
      if (file instanceof TFile) {
        return file;
      }
    }
    // The disk is the source of truth: if nothing exists there anymore,
    // waiting cannot help.
    let anyOnDisk = false;
    for (const path of paths) {
      try {
        if (await app.vault.adapter.exists(path)) {
          anyOnDisk = true;
          break;
        }
      } catch {
        anyOnDisk = true;
        break;
      }
    }
    if (!anyOnDisk) {
      return null;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 250));
  }
  return null;
}

/** Goals and stats repositories run their startup reads in parallel and
 * both call ensureConfigFiles; the migration must happen exactly once. */
let migration: Promise<void> | null = null;

function migrateOnce(
  app: App,
  settings: JournalSettings,
): Promise<void> {
  if (!migration) {
    migration = migrateLegacyConfigFiles(app, settings).catch((error) => {
      migration = null; // A failed run may be retried on the next read.
      throw error;
    });
  }
  return migration;
}

async function migrateLegacyConfigFiles(
  app: App,
  settings: JournalSettings,
): Promise<void> {
  const adapter = app.vault.adapter;

  for (const fileName of [GOALS_FILE_NAME, STATS_FILE_NAME]) {
    const newPath = normalizePath(goalsConfigPath(settings, fileName));
    const legacyPath = normalizePath(legacyGoalsConfigPath(settings, fileName));

    let legacyContent: string | null = null;
    try {
      legacyContent = await adapter.read(legacyPath);
    } catch {
      continue; // No legacy file — nothing to migrate.
    }

    let newContent: string | null = null;
    try {
      newContent = await adapter.read(newPath);
    } catch {
      // The new file is missing — the migration below fills it in.
    }

    if (newContent !== null && !isEmptyConfigTemplate(fileName, newContent)) {
      // Real data already lives at the new path; it wins over the legacy
      // copy (e.g. synced from another updated device).
      continue;
    }

    // Preferred move: a vault rename keeps the tree and the disk in sync
    // atomically. It only works when the tree actually sees the legacy
    // file; otherwise the adapter copy below handles damaged states.
    const legacyNode = app.vault.getAbstractFileByPath(legacyPath);
    if (legacyNode instanceof TFile) {
      try {
        await app.vault.rename(legacyNode, newPath);
        continue;
      } catch {
        // Fall through to the adapter-level copy.
      }
    }

    // All decisions and writes go through the adapter: the vault index
    // can lag behind the disk, and a rename-based move proved unreliable
    // exactly when the index is stale.
    try {
      // The destination folder may not exist yet on a vault that never
      // ran this plugin's newer version (adapter.write does not create
      // parent folders and fails with ENOENT).
      await ensureFolder(
        app,
        normalizePath(`${settings.journalFolder}/config`),
      );
      await adapter.write(newPath, legacyContent);
      const written = await adapter.read(newPath);
      if (written === legacyContent) {
        // The data is already safe at the new path; a leftover legacy
        // file (or a concurrent delete winning the race) is harmless.
        await adapter.remove(legacyPath).catch(() => {});
      }
    } catch (error) {
      throw new Error(
        t("config.migrateFailed", { path: newPath, error: errorMessage(error) }),
      );
    }
  }

  // Remove the now-empty legacy folder so sync plugins do not keep seeing it.
  const legacyFolder = normalizePath(`${settings.journalFolder}/_config`);
  const remaining: string[] = [];
  for (const fileName of [GOALS_FILE_NAME, STATS_FILE_NAME]) {
    try {
      if (await adapter.exists(normalizePath(`${legacyFolder}/${fileName}`))) {
        remaining.push(fileName);
      }
    } catch {
      remaining.push(fileName);
    }
  }
  if (remaining.length === 0) {
    try {
      await adapter.rmdir(legacyFolder, false);
    } catch {
      // An already-removed or non-empty folder is fine to leave behind.
    }
  }
}

/**
 * The pristine file created by this plugin (empty lists, template
 * marker, generated header). A legacy file with real data may still need
 * to replace it after a failed earlier migration. The `djp_template`
 * marker is removed by the first real repository save, so a config the
 * user intentionally emptied through the plugin is never "healed" back
 * to the legacy copy. Pre-marker templates (1.0.6–1.0.7) still match the
 * exact empty shape below — their narrow resurrection window is the
 * price of keeping the damaged-state self-heal for them.
 */
function isEmptyConfigTemplate(fileName: string, content: string): boolean {
  const parsed = parseMarkdownDocument(content);
  if (parsed.parseError) {
    return false;
  }
  // Post-marker files: only a file the plugin created and never saved
  // through counts as an empty template.
  if (parsed.frontmatter.djp_template === true) {
    return true;
  }
  // Pre-marker templates (1.0.6–1.0.7): the exact empty shape AND the
  // untouched generated header — a hand-edited config (even an
  // intentionally emptied one) is real data and must not be replaced.
  const emptyLists =
    fileName === GOALS_FILE_NAME
      ? content.includes("djp_goals: []")
      : content.includes("djp_charts: []") && content.includes("djp_layout: []");
  if (!emptyLists) {
    return false;
  }
  const body = parsed.body.replace(/^\r?\n/, "");
  if (body === "") {
    return true;
  }
  const header =
    fileName === GOALS_FILE_NAME ? goalsConfigBody() : statsConfigBody();
  return body === header;
}
