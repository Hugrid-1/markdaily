import { App, TFile, normalizePath } from "obsidian";
import type { DayData, JournalSettings } from "../types";
import { errorMessage, isAlreadyExists } from "../utils/errors";
import { isValidIsoDate } from "../utils/date";
import { dayPath, parseDayPath } from "../utils/paths";
import {
  applyDayToDocument,
  dayFromFrontmatter,
  cloneDay,
  initialDayMarkdown,
} from "./day-schema";
import {
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "./markdown";

import { t } from "../i18n";
export class JournalRepository {
  constructor(
    private readonly app: App,
    private readonly getSettings: () => JournalSettings,
    private readonly getTemplateBody: (date: string) => Promise<string>,
  ) {}

  private get vault() {
    return this.app.vault;
  }

  async ensureFolder(folderPath: string): Promise<void> {
    const normalized = normalizePath(folderPath).replace(/^\/+|\/+$/g, "");
    if (!normalized) {
      return;
    }

    const segments = normalized.split("/");
    let current = "";

    for (const segment of segments) {
      current = current ? `${current}/${segment}` : segment;
      const existing = this.vault.getAbstractFileByPath(current);
      if (existing) {
        continue;
      }

      try {
        await this.vault.createFolder(current);
      } catch (error) {
        if (this.vault.getAbstractFileByPath(current) || isAlreadyExists(error)) {
          continue;
        }

        throw new Error(
          t("repo.folderCreateFailed", { folder: current, error: errorMessage(error) }),
        );
      }
    }
  }

  async ensureFolders(date: string): Promise<void> {
    const settings = this.getSettings();
    if (!isValidIsoDate(date)) {
      throw new Error(t("repo.invalidDayDate"));
    }

    const root = settings.journalFolder;
    await this.ensureFolder(root);
    await this.ensureFolder(
      dayPath(settings, date).split("/").slice(0, -1).join("/"),
    );
  }

  /** TFile lookup that survives a lazily-populated vault index:
   * getAbstractFileByPath first, then a scan of the markdown list. */
  findFile(path: string): TFile | null {
    const normalized = normalizePath(path);
    const direct = this.vault.getAbstractFileByPath(normalized);
    if (direct instanceof TFile) {
      return direct;
    }
    const target = normalized.toLocaleLowerCase();
    const byList = this.vault
      .getMarkdownFiles()
      .find((file) => file.path.toLocaleLowerCase() === target);
    return byList ?? null;
  }

  isDayFile(path: string): boolean {
    return parseDayPath(path, this.getSettings()) !== null;
  }

  getDayFiles(): TFile[] {
    const settings = this.getSettings();
    return this.vault
      .getMarkdownFiles()
      .filter((file) => parseDayPath(file.path, settings) !== null)
      .sort((left, right) => right.path.localeCompare(left.path));
  }

  /** Resolves the day note file. Returns null when the note does not
   * exist and `create` is false — days are materialized lazily, on the
   * first edit, not on open. */
  async resolveFile(date: string, create: boolean): Promise<TFile | null> {
    if (!isValidIsoDate(date)) {
      throw new Error(t("repo.invalidDate", { date }));
    }

    const settings = this.getSettings();
    const path = normalizePath(dayPath(settings, date));
    const existing = this.findFile(path);

    if (existing) {
      return existing;
    }

    if (!create) {
      return null;
    }

    await this.ensureFolders(date);

    try {
      const body = await this.getTemplateBody(date);
      const created = await this.vault.create(path, initialDayMarkdown(date, body));
      if (created instanceof TFile) {
        return created;
      }
      // Some app states resolve the freshly created file lazily; poll
      // briefly before giving up.
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 100));
        const settled = this.findFile(path);
        if (settled) {
          return settled;
        }
      }
      throw new Error(t("repo.createFailedUnregistered"));
    } catch (error) {
      const concurrent = this.findFile(path);
      if (concurrent) {
        return concurrent;
      }
      if (error instanceof Error && error.message === t("repo.createFailedUnregistered")) {
        throw error;
      }
      throw new Error(t("repo.createFailed", { error: errorMessage(error) }));
    }
  }

  async readDay(file: TFile, date: string): Promise<DayData> {
    const content = await this.vault.cachedRead(file);
    const parsed = parseMarkdownDocument(content);

    if (parsed.parseError) {
      throw new Error(
        t("repo.parseFailed", { path: file.path }),
      );
    }

    return dayFromFrontmatter(date, parsed.frontmatter, parsed.body);
  }

  async getDay(date: string, create = false): Promise<DayData> {
    const file = await this.resolveFile(date, create);
    if (!file) {
      throw new Error(
        t("repo.noteNotFound", { path: dayPath(this.getSettings(), date) }),
      );
    }
    return this.readDay(file, date);
  }

  async updateDay(
    date: string,
    mutate: (draft: DayData) => void,
    create = true,
  ): Promise<DayData> {
    const file = await this.resolveFile(date, create);
    if (!file) {
      throw new Error(t("repo.noteNotFound", { path: dayPath(this.getSettings(), date) }));
    }
    let updated: DayData | null = null;

    await this.vault.process(file, (content) => {
      const parsed = parseMarkdownDocument(content);
      if (parsed.parseError) {
        throw new Error(
          t("repo.unsafeUpdate", { path: file.path }),
        );
      }

      const current = dayFromFrontmatter(date, parsed.frontmatter, parsed.body);
      const draft = cloneDay(current);
      mutate(draft);

      draft.date = date;
      draft.photos = Array.from(new Set(draft.photos.filter(Boolean)));
      draft.audio = draft.audio.filter((entry) => Boolean(entry.link));

      draft.updatedAt = new Date().toISOString();
      const nextDocument = applyDayToDocument(parsed, date, draft);
      updated = dayFromFrontmatter(
        date,
        nextDocument.frontmatter,
        nextDocument.body,
      );

      return serializeMarkdownDocument(nextDocument);
    });

    if (!updated) {
      throw new Error(t("repo.notUpdated"));
    }

    return updated;
  }

  async updateBody(date: string, body: string): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        draft.body = body;
      },
      true,
    );
  }

  async setGoalValue(
    date: string,
    goalId: string,
    value: DayData["goals"][string] | null,
  ): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        if (value === null) {
          delete draft.goals[goalId];
          return;
        }

        draft.goals = { ...draft.goals, [goalId]: value };
      },
      true,
    );
  }

  async setGoalValues(date: string, values: DayData["goals"]): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        draft.goals = { ...values };
      },
      true,
    );
  }

  async setClosedAt(date: string, closedAt: string | null): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        draft.closedAt = closedAt;
      },
      true,
    );
  }

  /** One file mutation for the closing ritual: closedAt + highlight. */
  async setClosedDay(
    date: string,
    closedAt: string | null,
    highlight: string | null,
  ): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        draft.closedAt = closedAt;
        draft.highlight = highlight;
      },
      true,
    );
  }

  /** «Не сегодня» skips list for one day (additive djp_meta.skips). */
  async setSkips(date: string, skips: string[]): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        draft.skips = [...skips];
      },
      true,
    );
  }

  async setPhotos(date: string, photos: string[]): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        draft.photos = [...photos];
      },
      true,
    );
  }

  async setAudio(date: string, audio: DayData["audio"]): Promise<DayData> {
    return this.updateDay(
      date,
      (draft) => {
        draft.audio = audio.map((entry) => ({
          ...entry,
          tags: [...entry.tags],
        }));
      },
      true,
    );
  }
}
