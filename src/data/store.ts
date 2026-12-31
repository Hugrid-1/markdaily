import { Notice, TFile, normalizePath } from "obsidian";
import type { App, EventRef } from "obsidian";
import {
  DASHBOARD_PAGE_SIZE,
  GALLERY_PAGE_SIZE,
  GOALS_FILE_NAME,
  STATS_FILE_NAME,
} from "../constants";
import { normalizeAudioTags, normalizeAudioTitle } from "./audio-meta";
import { stripReadableBody } from "./day-body";
import {
  createGoalFromDraft,
  goalIsCompleted,
  isTimeOfDayGoal,
  normalizeGoal,
  updateGoalFromDraft,
  withoutGoal,
  type GoalDraft,
} from "../goals/normalize";
import { dayCompletion } from "../goals/day-completion";
import { startOfIsoWeek } from "../goals/schedule";
import { createId } from "../utils/id";
import {
  nextCounterValue,
  toggleBinaryValue,
} from "../goals/actions";
import {
  isValidIsoDate,
  addIsoDays,
  diffInDays,
  lastDays,
  monthOf,
  parseIsoDate,
  todayIso,
  yearOf,
} from "../utils/date";
import { errorMessage, withContext } from "../utils/errors";
import { hexColor, isFiniteNumber } from "../utils/numbers";
import {
  dayPath,
  goalsConfigPath,
  isValidVaultFolder,
  normalizeFolder,
  parseDayPath,
} from "../utils/paths";
import { bodyCardFields, containsSearch } from "../utils/markdown-text";
import { setTimeFormat } from "../utils/time";
import type {
  AppSnapshot,
  AudioEntry,
  Chart,
  ChartAggregation,
  ChartLayout,
  ChartPeriod,
  ChartType,
  DashboardState,
  DayCardData,
  DayData,
  DesktopRect,
  GalleryState,
  Goal,
  GoalStatus,
  GoalValue,
  GoalValues,
  JournalSettings,
  YearDaySummary,
} from "../types";
import type { PluginNavigator } from "../navigation/navigator";
import { cloneSettings, validateSettings } from "../settings/settings-utils";
import {
  cloneAudioEntry,
  cloneDay,
  dayFromFrontmatter,
  emptyDay,
  normalizeSkips,
  refreshDerivedDayFields,
} from "./day-schema";
import {
  normalizeHighlight,
  normalizePhotos,
} from "./day-schema";
import {
  makeBuckets,
  goalOn,
  type DailyPoint,
  type ChartBucket,
} from "../stats/calculate";
import { BodyConflict, JournalRepository } from "./journal-repository";
import { GoalsRepository } from "./goals-repository";
import { StatsRepository } from "./stats-repository";
import { MediaService } from "./media-service";
import { findMarkdownReferences } from "./media-references";
import { parseMarkdownDocument } from "./markdown";
import { normalizeGoalValues } from "./day-schema";
import { sanitizeDesktopRect } from "../stats/normalize";
import { historyDay, type History, type HistoryDay } from "../stats/history";
import {
  formatDateToken,
  renderDayTemplate,
  type DayTemplateContext,
} from "./day-template";
import { normalizeWikiLink, wikiLinkTarget } from "../utils/wiki";
import {
  calculateChart,
  currentStreak,
  wellbeingCorrelation,
  type CalendarDay,
  type ChartCalculationResult,
  type WellbeingCorrelation,
  daysFromEntriesToToday,
  overallCompletionPercent,
} from "../stats/calculate";
import {
  buildPeriodDigest,
  clampDigestDays,
  type PeriodDigest,
} from "../stats/digest";
import { systemWellbeingGoals } from "../goals/system";
import { intlLocale, t } from "../i18n";
import { monthName, weekdayArrays } from "../utils/date";

export type Flusher = () => Promise<void>;

export interface ChartDraft {
  goalId: string;
  title: string;
  type: ChartType;
  period: ChartPeriod;
  periodDays: number;
  aggregation: ChartAggregation;
  color: string;
}

export interface MediaSaveResult {
  links: string[];
  errors: string[];
}

export interface MediaRemovalResult {
  unlinked: boolean;
  fileTrashed: boolean;
  message: string | null;
}

export interface StoreInitializationOptions {
  app: App;
  rawSettings: unknown;
  persistSettings: (settings: JournalSettings) => Promise<void>;
  registerEvent: (ref: EventRef) => void;
  /** Called after UI preferences persist, so the shell can react to a
   * language switch (re-register commands, remount views). */
  onUiPreferenceChange?: (settings: JournalSettings) => void;
}

function createGalleryState(): GalleryState {
  return {
    year: null,
    month: null,
    query: "",
    results: [],
    totalDates: [],
    loadedCount: 0,
    loading: false,
    scanning: false,
    error: null,
  };
}

function createDashboardState(): DashboardState {
  return {
    query: "",
    fromDate: null,
    toDate: null,
    results: [],
    totalDates: [],
    loadedCount: 0,
    loading: false,
    scanning: false,
    error: null,
  };
}

function isRecordValue(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Mood/energy are stored on a 1–5 scale; anything else is neutral. */
function scaleMood(value: number): number | null {
  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= 5 ? rounded : null;
}

export class AppStore {
  private listeners = new Set<() => void>();
  private settings: JournalSettings;
  private snapshot: AppSnapshot;
  private journal: JournalRepository;
  private goalsRepository: GoalsRepository;
  private statsRepository: StatsRepository;
  private media: MediaService;
  private statsEntries = new Map<string, GoalValues>();
  private statsSkips = new Map<string, string[]>();
  private statsDays = new Map<string, HistoryDay | null>();
  private rescan = false;
  private statsIndexPromise: Promise<void> | null = null;
  private calculationVersion = 0;
  private chartCache = new Map<string, ChartCalculationResult>();
  private dayFiles = new Map<string, TFile>();
  private galleryDates: string[] = [];
  private galleryCache = new Map<string, DayCardData>();
  private dashboardCache = new Map<string, DayCardData>();
  private yearSummaryCache = new Map<
    string,
    { statsVersion: number; data: YearDaySummary[] }
  >();
  /** Derived per-goal data (totals, streaks, history), keyed by
   * statsVersion so any day mutation invalidates everything. */
  private goalDataCache = new Map<
    string,
    { statsVersion: number; data: unknown }
  >();
  private dashboardLoadToken = 0;
  private dashboardSearchToken = 0;
  private dayLoadToken = 0;
  private galleryLoadToken = 0;
  private searchToken = 0;
  private dayMutationQueue: Promise<unknown> = Promise.resolve();
  private flushers = new Set<Flusher>();
  private selfWrites = new Map<string, number>();
  /** Last goals.md load outcome: goal mutations are refused until at
   * least one load succeeded, so a failed read can never escalate into
   * a destructive write of a partial list. */
  private goalsLoadOk = false;
  /** True while a day editor has an unsaved draft for a date; external
   * modifies then refresh frontmatter but never silently replace the
   * body the user is typing over. */
  private pendingDraftDates = new Set<string>();
  /** Pending per-date refreshes for externally modified day files. */
  private externalDayTimers = new Map<string, number>();
  private midnightTimer: number | null = null;

  constructor(private readonly options: StoreInitializationOptions) {
    this.settings = validateSettings(options.rawSettings);
    // Pure modules format clock values from the singleton, not from the store.
    setTimeFormat(this.settings.timeFormat);
    const today = todayIso();
    this.journal = new JournalRepository(
      options.app,
      () => this.settings,
      (date) => this.resolveTemplateBody(date),
      () => this.snapshot.goals,
    );
    this.goalsRepository = new GoalsRepository(options.app, () => this.settings);
    this.statsRepository = new StatsRepository(options.app, () => this.settings);
    this.media = new MediaService(options.app, () => this.settings);

    this.snapshot = {
      settings: cloneSettings(this.settings),
      goals: [],
      charts: [],
      layouts: [],
      selectedDate: today,
      today,
      day: null,
      gallery: createGalleryState(),
      dashboard: createDashboardState(),
      statsReady: false,
      statsVersion: 0,
    };

    if (typeof window === "undefined") {
      this.midnightTimer = null;
    } else {
      this.midnightTimer = window.setInterval(
        () => this.checkTodayRollover(),
        60_000,
      );
    }
  }

  get app(): App {
    return this.options.app;
  }

  /** Assigned by the plugin after construction; screens reach it through
   * the React context. Kept off the constructor to avoid a cycle. */
  navigator: PluginNavigator | null = null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): AppSnapshot => this.snapshot;

  async initialize(): Promise<void> {
    const today = todayIso();
    this.setState({ today, selectedDate: today });

    // Register vault events before anything can throw: a folder failure
    // must not leave the plugin deaf to file changes.
    this.registerVaultEvents();

    try {
      await this.journal.ensureFolders(today);
      if (isValidVaultFolder(this.settings.attachmentsFolder)) {
        await this.journal.ensureFolder(this.settings.attachmentsFolder);
      }

      await this.loadConfigsWithRetry();
      await this.refreshGalleryIndex();
    } catch (error) {
      this.report(t("store.initFailed"), error);
    }
  }

  /** Reload goals.md/stats.md after app startup. On cold boots the vault
   * index may not know the config files yet (files exist on disk but
   * getAbstractFileByPath returns null), so each attempt first waits for
   * the paths to appear in the index before reading them. */
  private async loadConfigsWithRetry(): Promise<void> {
    const goalsPath = normalizePath(
      goalsConfigPath(this.settings, GOALS_FILE_NAME),
    );
    const statsPath = normalizePath(
      goalsConfigPath(this.settings, STATS_FILE_NAME),
    );

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (attempt > 0) {
        await Promise.all([
          this.waitForIndexedPath(goalsPath, 4_000),
          this.waitForIndexedPath(statsPath, 4_000),
        ]);
      }
      try {
        await Promise.all([
          this.reloadGoals({ throwOnError: true }),
          this.reloadStats({ throwOnError: true }),
        ]);
        return;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error(errorMessage(lastError));
  }

  /** Poll the vault index for a path (files copied into the vault while
   * Obsidian is booting can take seconds to register). */
  private async waitForIndexedPath(
    path: string,
    timeoutMs: number,
  ): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      if (this.app.vault.getAbstractFileByPath(path) instanceof TFile) {
        return true;
      }
      if (Date.now() >= deadline) {
        return false;
      }
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 250);
      });
    }
  }

  dispose(): void {
    if (this.midnightTimer !== null) {
      window.clearInterval(this.midnightTimer);
      this.midnightTimer = null;
    }

    for (const timer of this.externalDayTimers.values()) {
      window.clearTimeout(timer);
    }
    this.externalDayTimers.clear();

    this.flushers.clear();
    this.listeners.clear();
    this.chartCache.clear();
    this.galleryCache.clear();
    this.dashboardCache.clear();
    this.yearSummaryCache.clear();
    this.goalDataCache.clear();
    this.dayFiles.clear();
    this.statsEntries.clear();
    this.statsSkips.clear();
    this.statsDays.clear();
  }

  async flushAll(): Promise<void> {
    const current = Array.from(this.flushers);

    for (const flusher of current) {
      try {
        await flusher();
      } catch (error) {
        this.report(t("store.saveChangesFailed"), error);
      }
    }
  }

  /** Like flushAll, but rethrows the first failure after all flushers ran:
   * navigation callers use it to abort leaving the day. */
  async flushAllStrict(): Promise<void> {
    const current = Array.from(this.flushers);
    let firstError: unknown = null;

    for (const flusher of current) {
      try {
        await flusher();
      } catch (error) {
        firstError ??= error;
      }
    }

    if (firstError !== null) {
      throw firstError instanceof Error
        ? firstError
        : new Error(errorMessage(firstError));
    }
  }

  registerFlusher(flusher: Flusher): () => void {
    this.flushers.add(flusher);
    return () => this.flushers.delete(flusher);
  }

  /** The day editor reports an unsaved draft for a date: an external
   * modify arriving meanwhile must not silently replace the body the
   * user is typing (frontmatter still refreshes). */
  setDraftDirty(date: string, dirty: boolean): void {
    if (dirty) {
      this.pendingDraftDates.add(date);
    } else {
      this.pendingDraftDates.delete(date);
    }
  }

  async selectDate(date: string): Promise<void> {
    if (!isValidIsoDate(date)) {
      this.report(t("store.invalidDateReport"), new Error(date));
      return;
    }

    try {
      await this.flushAllStrict();
    } catch (error) {
      this.report(t("store.saveChangesFailed"), error);
      return;
    }

    if (
      this.snapshot.selectedDate === date &&
      this.snapshot.day?.data?.date === date
    ) {
      return;
    }

    this.setState({ selectedDate: date });
    await this.openDay(date);
  }

  async openToday(): Promise<void> {
    await this.selectDate(todayIso());
  }

  async openDay(date: string): Promise<DayData | null> {
    if (!isValidIsoDate(date)) {
      throw new Error(t("store.invalidDate", { date }));
    }

    const token = ++this.dayLoadToken;
    const previous =
      this.snapshot.day?.date === date ? this.snapshot.day?.data ?? null : null;

    this.setState({
      selectedDate: date,
      day: {
        date,
        data: previous,
        status: "loading",
        error: null,
      },
    });

    try {
      const file = await this.journal.resolveFile(date, false);

      if (token !== this.dayLoadToken) {
        return null;
      }

      // Lazy day: the note does not exist yet. Show an editable shell
      // without touching the stats index or the gallery — the file is
      // created on the first real edit.
      if (!file) {
        const empty = emptyDay(date);
        empty.body = await this.resolveTemplateBody(date);
        if (token !== this.dayLoadToken) return null;
        if (await this.journal.resolveFile(date, false)) {
          return token === this.dayLoadToken ? this.openDay(date) : null;
        }
        if (token !== this.dayLoadToken) return null;
        this.setState({
          day: {
            date,
            data: cloneDay(empty),
            status: "ready",
            error: null,
            virtual: true,
          },
        });
        return empty;
      }

      const data = await this.journal.readDay(file, date);

      if (token !== this.dayLoadToken) {
        return data;
      }

      this.statsDays.set(date, historyDay(data));
      this.statsEntries.set(date, { ...data.goals });
      this.statsSkips.set(date, [...data.skips]);
      this.upsertGalleryCard(this.createCard(date, data));
      this.setState({ day: { date, data: cloneDay(data), status: "ready", error: null } });
      return data;
    } catch (error) {
      if (token === this.dayLoadToken) {
        this.setState({
          day: {
            date,
            data: previous,
            status: "error",
            error: errorMessage(error),
          },
        });
      }

      throw withContext(t("store.openDayFailed"), error);
    }
  }

  async reloadSelectedDay(): Promise<void> {
    await this.openDay(this.snapshot.selectedDate);
  }

  async saveText(body: string, expected?: string, owner?: string): Promise<string> {
    const { data } = this.requireDay();
    if (owner && data.date !== owner) throw new Error(t("store.openDayFirst"));

    this.setState({
      day: { ...this.snapshot.day!, data: cloneDay(data), status: "saving", error: null },
    });

    try {
      const saved = await this.queueDay(() =>
        this.journal.updateBody(data.date, body, expected ?? data.body),
      );
      this.markSelfSaved(data.date);
      this.applySavedDay(saved, "ready");
      return saved.body;
    } catch (error) {
      // The user may have opened another day while the write was in
      // flight: only the owning day shows the failure, never a foreign
      // day's data under a new date.
      if (this.snapshot.day?.date === data.date) {
        this.setState({
          day: { ...this.snapshot.day, data, status: "error", error: errorMessage(error) },
        });
      }
      if (error instanceof BodyConflict) throw error;
      throw withContext(t("store.saveTextFailed"), error);
    }
  }

  setGoalValue(
    date: string,
    goalId: string,
    value: GoalValue | null,
  ): Promise<void> {
    return this.applyDayMutation(
      date,
      (day) => {
        const goals = { ...day.goals };
        if (value === null) {
          delete goals[goalId];
        } else {
          goals[goalId] = value;
        }
        day.goals = goals;
      },
      (day) => this.journal.setGoalValue(day.date, goalId, value),
      t("store.saveGoalFailed"),
    );
  }

  async incrementGoal(
    date: string,
    goalId: string,
    delta: number,
  ): Promise<void> {
    const goal = this.getGoalById(goalId);
    const current = this.snapshot.day?.data?.goals[goalId] ?? null;

    if (!goal) {
      throw new Error(t("store.goalNotFound", { id: goalId }));
    }

    const next =
      goal.type === "binary"
        ? toggleBinaryValue(goal, current)
        : nextCounterValue(goal, current, delta);

    await this.setGoalValue(date, goalId, next);
  }

  async setBinaryValue(
    date: string,
    goalId: string,
    value: GoalValue | null,
  ): Promise<void> {
    await this.setGoalValue(date, goalId, value);
  }

  async setWellbeing(
    date: string,
    patch: { mood?: number | null; energy?: number | null },
  ): Promise<void> {
    await this.applyDayMutation(
      date,
      (day) => {
        const goals = { ...day.goals };

        if (patch.mood !== undefined) {
          if (patch.mood === null) {
            delete goals.djp_mood;
          } else {
            goals.djp_mood = patch.mood;
          }
        }

        if (patch.energy !== undefined) {
          if (patch.energy === null) {
            delete goals.djp_energy;
          } else {
            goals.djp_energy = patch.energy;
          }
        }

        day.goals = goals;
      },
      (day) => this.journal.setGoalValues(day.date, day.goals),
      t("store.saveWellbeingFailed"),
    );
  }

  /** Close the day with an optional «Главный момент дня». Highlight and
   * closedAt are persisted in a single day mutation; pass `highlight` as
   * null to clear it on re-close. */
  async closeDay(
    date: string,
    options: { highlight?: string | null } = {},
  ): Promise<void> {
    await this.flushAllStrict();
    const highlight =
      options.highlight === undefined
        ? undefined
        : normalizeHighlight(options.highlight);

    await this.applyDayMutation(
      date,
      (day) => {
        day.closedAt = new Date().toISOString();
        if (highlight !== undefined) {
          day.highlight = highlight;
        }
      },
      (day) =>
        this.journal.setClosedDay(day.date, day.closedAt, day.highlight),
      t("store.closeDayFailed"),
    );
  }

  async reopenDay(date: string): Promise<void> {
    await this.applyDayMutation(
      date,
      (day) => {
        day.closedAt = null;
      },
      (day) => this.journal.setClosedAt(day.date, null),
      t("store.reopenDayFailed"),
    );
  }

  async addPhotoFiles(files: File[]): Promise<MediaSaveResult> {
    const { data } = this.requireDay();
    const links: string[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const saved = await this.media.savePhoto(data.date, file);
        const normalized = normalizeWikiLink(saved.link);
        if (normalized && !data.photos.includes(normalized)) {
          links.push(normalized);
        }
      } catch (error) {
        errors.push(`${file.name}: ${errorMessage(error)}`);
      }
    }

    if (links.length === 0) {
      if (errors.length > 0) {
        throw new Error(errors.join("\n"));
      }
      return { links, errors };
    }

    await this.applyDayMutation(
      data.date,
      (day) => {
        day.photos = Array.from(new Set([...day.photos, ...links]));
      },
      (day) => this.journal.setPhotos(day.date, day.photos),
      t("store.addPhotosFailed"),
    );

    return { links, errors };
  }

  async addAudioBlob(blob: Blob, duration: number): Promise<AudioEntry> {
    const { data } = this.requireDay();
    const saved = await this.media.saveAudio(data.date, blob);
    const link = normalizeWikiLink(saved.link);

    if (!link) {
      throw new Error(t("store.audioLinkFailed"));
    }

    const entry: AudioEntry = {
      link,
      duration: Number.isFinite(duration) ? Math.max(0, duration) : null,
      createdAt: new Date().toISOString(),
      title: null,
      tags: [],
    };

    await this.applyDayMutation(
      data.date,
      (day) => {
        if (!day.audio.some((item) => item.link === link)) {
          day.audio = [...day.audio, cloneAudioEntry(entry)];
        }
      },
      (day) => this.journal.setAudio(day.date, day.audio),
      t("store.saveVoiceFailed"),
    );

    return entry;
  }

  async updateAudioMetadata(
    link: string,
    patch: { title: string | null; tags: string[] },
  ): Promise<void> {
    const { data } = this.requireDay();

    if (!data.audio.some((item) => item.link === link)) {
      throw new Error(t("store.audioNotFound"));
    }

    await this.applyDayMutation(
      data.date,
      (day) => {
        day.audio = day.audio.map((item) =>
          item.link === link
            ? {
                ...item,
                title: normalizeAudioTitle(patch.title),
                tags: normalizeAudioTags(patch.tags),
              }
            : item,
        );
      },
      (day) => this.journal.setAudio(day.date, day.audio),
      t("store.saveAudioMetaFailed"),
    );
  }

  async movePhoto(from: number, to: number): Promise<void> {
    const { data } = this.requireDay();
    if (
      from < 0 ||
      to < 0 ||
      from >= data.photos.length ||
      to >= data.photos.length ||
      from === to
    ) {
      return;
    }

    const next = [...data.photos];
    const [moved] = next.splice(from, 1);
    if (!moved) {
      return;
    }
    next.splice(to, 0, moved);

    await this.applyDayMutation(
      data.date,
      (day) => {
        day.photos = next;
      },
      (day) => this.journal.setPhotos(day.date, day.photos),
      t("store.reorderPhotosFailed"),
    );
  }

  async removePhoto(
    link: string,
    deleteFile: boolean,
  ): Promise<MediaRemovalResult> {
    const { data } = this.requireDay();
    const photos = data.photos.filter((item) => item !== link);

    return this.removeMedia(
      link,
      photos,
      null,
      deleteFile,
      data.date,
    );
  }

  async removeAudio(
    link: string,
    deleteFile: boolean,
  ): Promise<MediaRemovalResult> {
    const { data } = this.requireDay();
    const audio = data.audio.filter((item) => item.link !== link);

    return this.removeMedia(
      link,
      null,
      audio,
      deleteFile,
      data.date,
    );
  }

  async removeMedia(
    link: string,
    photos: string[] | null,
    audio: AudioEntry[] | null,
    deleteFile: boolean,
    date: string,
  ): Promise<MediaRemovalResult> {
    const target = wikiLinkTarget(link);
    const file = target
      ? this.app.vault.getAbstractFileByPath(normalizePath(target))
      : null;

    if (deleteFile && file instanceof TFile) {
      const references = await findMarkdownReferences(
        this.app,
        file.path,
        normalizePath(dayPath(this.settings, date)),
      );

      if (references.length > 0) {
        await this.persistMediaOrder(date, photos, audio);
        return {
          unlinked: true,
          fileTrashed: false,
          message: t("store.mediaUsedElsewhere", { count: references.length }),
        };
      }
    }

    await this.persistMediaOrder(date, photos, audio);

    if (deleteFile && file instanceof TFile) {
      try {
        await this.app.fileManager.trashFile(file);
        return {
          unlinked: true,
          fileTrashed: true,
          message: null,
        };
      } catch (error) {
        return {
          unlinked: true,
          fileTrashed: false,
          message: t("store.mediaTrashFailed", { error: errorMessage(error) }),
        };
      }
    }

    return {
      unlinked: true,
      fileTrashed: false,
      message: null,
    };
  }

  async createGoal(draft: GoalDraft): Promise<Goal> {
    const existing = this.snapshot.goals;
    const goal = normalizeGoal(
      createGoalFromDraft(draft, existing),
      existing.length,
      new Set(existing.map((item) => item.id)),
    );

    if (!goal) {
      throw new Error(t("store.createGoalFailed"));
    }

    const saved = await this.replaceGoals([...existing, goal]);
    return saved.find((item) => item.id === goal.id) ?? goal;
  }

  async updateGoal(goalId: string, draft: GoalDraft): Promise<Goal> {
    const current = this.getGoalById(goalId);
    if (!current) {
      throw new Error(t("store.goalNotFound", { id: goalId }));
    }

    const updated = updateGoalFromDraft(current, draft);

    if (!updated) {
      throw new Error(t("store.updateGoalFailed"));
    }

    const saved = await this.replaceGoals(
      this.snapshot.goals.map((item) => (item.id === goalId ? updated : item)),
    );

    return saved.find((item) => item.id === goalId) ?? updated;
  }

  async setGoalStatus(goalId: string, status: GoalStatus): Promise<void> {
    await this.replaceGoals(
      this.snapshot.goals.map((item) =>
        item.id === goalId
          ? { ...item, status, updatedAt: new Date().toISOString() }
          : item,
      ),
    );
  }

  /** Push a long-term goal's deadline later (overdue recovery action).
   * Creating a norm revision is not needed: the deadline is not part of
   * day completion rules. */
  async extendGoalDeadline(goalId: string, deadline: string): Promise<void> {
    const goal = this.getGoalById(goalId);
    if (!goal || goal.type !== "goal") {
      throw new Error(t("store.longTermNotFound", { id: goalId }));
    }
    if (!isValidIsoDate(deadline)) {
      throw new Error(t("store.invalidDeadline", { date: deadline }));
    }
    if (goal.deadline !== null && deadline <= goal.deadline) {
      throw new Error(t("store.deadlineMustMove"));
    }

    await this.replaceGoals(
      this.snapshot.goals.map((item) =>
        item.id === goalId
          ? { ...item, deadline, updatedAt: new Date().toISOString() }
          : item,
      ),
    );
  }

  async reorderGoals(goalIds: string[]): Promise<void> {
    const byId = new Map(this.snapshot.goals.map((goal) => [goal.id, goal] as const));
    const ordered: Goal[] = [];

    for (const goalId of goalIds) {
      const goal = byId.get(goalId);
      if (goal) {
        ordered.push({ ...goal, order: ordered.length });
        byId.delete(goalId);
      }
    }

    for (const goal of byId.values()) {
      ordered.push({ ...goal, order: ordered.length });
    }

    await this.replaceGoals(ordered);
  }

  async createChart(draft: ChartDraft): Promise<Chart> {
    const timestamp = new Date().toISOString();
    const chart: Chart = {
      id: createId("chart"),
      goalId: draft.goalId,
      title: draft.title.trim().slice(0, 120),
      type: draft.type,
      period: draft.period,
      periodDays:
        draft.period === "all"
          ? null
          : Math.max(1, Math.min(3650, Math.round(draft.periodDays || 30))),
      aggregation: draft.aggregation,
      color: draft.color ? hexColor(draft.color) : null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const charts = [...this.snapshot.charts, chart];
    const layouts = [
      ...this.snapshot.layouts,
      {
        chartId: chart.id,
        desktop: {
          x: 16 + (this.snapshot.charts.length % 2) * 440,
          y: 16 + Math.floor(this.snapshot.charts.length / 2) * 320,
          width: 416,
          height: 292,
        },
        mobileOrder: this.snapshot.charts.length,
      },
    ];

    await this.replaceStats(charts, layouts);
    return chart;
  }

  async updateChart(chartId: string, draft: ChartDraft): Promise<void> {
    const current = this.snapshot.charts.find((chart) => chart.id === chartId);
    if (!current) {
      throw new Error(t("store.chartNotFound", { id: chartId }));
    }

    await this.replaceStats(
      this.snapshot.charts.map((chart) =>
        chart.id === chartId
          ? {
              ...chart,
              goalId: draft.goalId,
              title: draft.title.trim().slice(0, 120),
              type: draft.type,
              period: draft.period,
              periodDays:
                draft.period === "all"
                  ? null
                  : Math.max(
                      1,
                      Math.min(3650, Math.round(draft.periodDays || 30)),
                    ),
              aggregation: draft.aggregation,
              color: draft.color ? hexColor(draft.color) : null,
              updatedAt: new Date().toISOString(),
            }
          : chart,
      ),
      this.snapshot.layouts,
    );
  }

  async setAllChartPeriods(
    period: ChartPeriod,
    periodDays: number | null,
  ): Promise<void> {
    const safeDays =
      period === "all" || periodDays === null
        ? null
        : Math.max(1, Math.min(3650, Math.round(periodDays)));

    await this.replaceStats(
      this.snapshot.charts.map((chart) => ({
        ...chart,
        period,
        periodDays: safeDays,
        updatedAt: new Date().toISOString(),
      })),
      this.snapshot.layouts,
    );
  }

  async deleteChart(chartId: string): Promise<void> {
    await this.replaceStats(
      this.snapshot.charts.filter((chart) => chart.id !== chartId),
      this.snapshot.layouts.filter((layout) => layout.chartId !== chartId),
    );
  }

  async saveDesktopLayout(
    chartId: string,
    rect: DesktopRect,
  ): Promise<void> {
    const nextLayouts = this.snapshot.layouts.map((layout) =>
      layout.chartId === chartId
        ? {
            ...layout,
            desktop: {
              x: Math.max(0, Math.round(rect.x)),
              y: Math.max(0, Math.round(rect.y)),
              width: Math.max(280, Math.round(rect.width)),
              height: Math.max(180, Math.round(rect.height)),
            },
          }
        : layout,
    );

    await this.replaceStats(this.snapshot.charts, nextLayouts);
  }

  async saveDesktopLayouts(
    entries: Readonly<Record<string, DesktopRect>>,
  ): Promise<void> {
    await this.replaceStats(
      this.snapshot.charts,
      this.snapshot.layouts.map((layout) => {
        const rect = entries[layout.chartId];
        if (!rect) {
          return layout;
        }

        return {
          ...layout,
          desktop: {
            x: Math.max(0, Math.round(rect.x)),
            y: Math.max(0, Math.round(rect.y)),
            width: Math.max(280, Math.round(rect.width)),
            height: Math.max(180, Math.round(rect.height)),
          },
        };
      }),
    );
  }

  async saveMobileOrder(chartIds: string[]): Promise<void> {
    const position = new Map(chartIds.map((id, index) => [id, index] as const));
    await this.replaceStats(
      this.snapshot.charts,
      this.snapshot.layouts.map((layout) => ({
        ...layout,
        mobileOrder: position.get(layout.chartId) ?? layout.mobileOrder,
      })),
    );
  }

  async calculateChart(
    chart: Chart,
  ): Promise<ChartCalculationResult | null> {
    const goal = this.getGoalById(chart.goalId);
    if (!goal) {
      return null;
    }

    await this.ensureStatsIndex();
    const cacheKey = `${chart.id}|${chart.updatedAt}|${goal.updatedAt}|${this.calculationVersion}`;
    const cached = this.chartCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const first = this.firstEntryDate();
    const result = calculateChart(
      goal,
      chart,
      this.statsEntries,
      this.snapshot.today,
      first,
      this.statsSkips,
    );

    if (this.chartCache.size > 60) {
      this.chartCache.clear();
    }
    this.chartCache.set(cacheKey, result);
    return result;
  }

  /** Derived per-goal data with statsVersion invalidation. */
  private cachedGoalData<T>(key: string, build: () => T): T {
    const version = this.snapshot.statsVersion;
    const cached = this.goalDataCache.get(key);
    if (cached && cached.statsVersion === version) {
      return cached.data as T;
    }
    const data = build();
    this.goalDataCache.set(key, { statsVersion: version, data });
    return data;
  }

  /** Active non-system, non-longterm goals — the daily-completion pool. */
  private dailyCompletionGoals(): Goal[] {
    return this.snapshot.goals.filter(
      (goal) => goal.status === "active" && !goal.system,
    );
  }

  async overallSummary(): Promise<{
    perfectStreak: number;
    journalStreak: number;
    completionPercent: number;
    previousCompletionPercent: number | null;
    averageCompleted: number;
    bestDay: string;
  }> {
    await this.ensureStatsIndex();
    const active = this.dailyCompletionGoals();
    const first = this.firstEntryDate();
    const thirtyDates = daysFromEntriesToToday(
      first,
      this.snapshot.today,
      30,
    );

    const dayAt = (date: string) =>
      dayCompletion(active, {
        date,
        goals: this.statsEntries.get(date) ?? {},
        skips: this.statsSkips.get(date),
      });

    const percent = overallCompletionPercent(
      active,
      this.statsEntries,
      thirtyDates,
      this.statsSkips,
    );

    // The 30 days right before the window — null when the journal is
    // younger than two months, so no misleading «▲ +N» shows up.
    const previousDates = lastDays(addIsoDays(this.snapshot.today, -30), 30);
    const previousCompletionPercent =
      first !== null && previousDates[0] !== undefined && previousDates[0] >= first
        ? overallCompletionPercent(
            active,
            this.statsEntries,
            previousDates,
            this.statsSkips,
          )
        : null;

    // «Идеальный день»: хотя бы одна запланированная цель и все
    // запланированные выполнены. Незаполненный сегодня не рвёт серию.
    const perfect = (date: string): boolean => {
      const day = dayAt(date);
      return day.planned > 0 && day.completed === day.planned;
    };
    let perfectCursor = perfect(this.snapshot.today)
      ? this.snapshot.today
      : addIsoDays(this.snapshot.today, -1);
    let perfectStreak = 0;
    while (perfect(perfectCursor) && perfectStreak <= 10_000) {
      perfectStreak += 1;
      perfectCursor = addIsoDays(perfectCursor, -1);
    }

    // Стрик записей: подряд идущие дни, для которых существует заметка.
    let journalCursor = (await this.hasDayContent(this.snapshot.today))
      ? this.snapshot.today
      : addIsoDays(this.snapshot.today, -1);
    let journalStreak = 0;
    while (
      journalStreak <= 10_000 &&
      (await this.hasDayContent(journalCursor))
    ) {
      journalStreak += 1;
      journalCursor = addIsoDays(journalCursor, -1);
    }

    let bestDay = this.snapshot.today;
    let bestCompleted = 0;
    let completedTotal = 0;

    for (const date of thirtyDates) {
      const completed = dayAt(date).completed;
      completedTotal += completed;

      if (completed > bestCompleted) {
        bestCompleted = completed;
        bestDay = date;
      }
    }

    return {
      perfectStreak,
      journalStreak,
      completionPercent: percent,
      previousCompletionPercent,
      averageCompleted:
        thirtyDates.length > 0 ? completedTotal / thirtyDates.length : 0,
      bestDay,
    };
  }

  async goalProgress(goalId: string): Promise<{
    total: number;
    days: number;
    daysLeft: number | null;
    requiredPerDay: number | null;
    recentPace: number | null;
    onTrack: boolean | null;
    overdueDays: number | null;
    projectedFinish: string | null;
  }> {
    const goal = this.getGoalById(goalId);
    if (!goal) {
      throw new Error(t("store.goalNotFound", { id: goalId }));
    }

    await this.ensureStatsIndex();

    let total = 0;
    let days = 0;

    for (const values of this.statsEntries.values()) {
      const value = values[goalId];
      if (isFiniteNumber(value)) {
        total += value;
        days += 1;
      }
    }

    const today = this.snapshot.today;
    const daysLeft =
      goal.deadline !== null ? diffInDays(today, goal.deadline) : null;

    const remaining = goal.target !== null ? goal.target - total : null;
    const requiredPerDay =
      remaining !== null && daysLeft !== null && daysLeft > 0
        ? Math.max(0, remaining / daysLeft)
        : null;

    const windowStart = addIsoDays(today, -13);
    let recent = 0;
    for (let cursor = windowStart; cursor <= today; cursor = addIsoDays(cursor, 1)) {
      const value = this.statsEntries.get(cursor)?.[goalId];
      if (isFiniteNumber(value)) {
        recent += value;
      }
    }

    const recentPace = recent / 14;
    const overdue =
      goal.deadline !== null &&
      daysLeft !== null &&
      daysLeft < 0 &&
      remaining !== null &&
      remaining > 0;

    return {
      total,
      days,
      daysLeft,
      requiredPerDay,
      recentPace,
      onTrack:
        requiredPerDay === null
          ? null
          : (remaining !== null && remaining <= 0) ||
            recentPace >= requiredPerDay,
      overdueDays: overdue && daysLeft !== null ? -daysLeft : null,
      projectedFinish:
        remaining !== null &&
        remaining > 0 &&
        recentPace > 0 &&
        !overdue
          ? addIsoDays(today, Math.ceil(remaining / recentPace))
          : null,
    };
  }

  async goalStats(goalId: string): Promise<{
    percent30: number;
    streak: number;
  }> {
    const goal = this.getGoalById(goalId);
    if (!goal) {
      throw new Error(t("store.goalNotFound", { id: goalId }));
    }

    await this.ensureStatsIndex();
    const dates = lastDays(this.snapshot.today, 30);

    return {
      percent30: overallCompletionPercent(
        [goal],
        this.statsEntries,
        dates,
        this.statsSkips,
      ),
      streak: currentStreak(
        goal,
        this.statsEntries,
        this.snapshot.today,
        this.statsSkips,
      ),
    };
  }

  /** Toggle the «Не сегодня» skip for one goal on the open day. */
  async toggleGoalSkip(date: string, goalId: string): Promise<void> {
    const goal = this.getGoalById(goalId);
    if (!goal) {
      throw new Error(t("store.goalNotFound", { id: goalId }));
    }

    await this.applyDayMutation(
      date,
      (day) => {
        day.skips = day.skips.includes(goalId)
          ? day.skips.filter((id) => id !== goalId)
          : [...day.skips, goalId];
      },
      (day) => this.journal.setSkips(day.date, day.skips),
      t("store.saveSkipFailed"),
    );
  }

  /** Cumulative volume + today's delta for long-term goals, cached per
   * statsVersion. */
  async longTermTotals(): Promise<
    Record<string, { total: number; today: number }>
  > {
    await this.ensureStatsIndex();
    return this.cachedGoalData("longTermTotals", () => {
      const goals = this.snapshot.goals.filter(
        (goal) => goal.type === "goal" && goal.status !== "archived",
      );
      const today = this.snapshot.today;
      const data: Record<string, { total: number; today: number }> = {};

      for (const goal of goals) {
        let total = 0;
        let todayValue = 0;
        for (const [date, values] of this.statsEntries) {
          const value = values[goal.id];
          if (!isFiniteNumber(value)) {
            continue;
          }
          total += value;
          if (date === today) {
            todayValue = value;
          }
        }
        data[goal.id] = { total, today: todayValue };
      }

      return data;
    });
  }

  /** First date the long-term goal's cumulative volume reached its
   * target; the achievement badge fires only on that exact day. */
  async longTermCompletionDate(goalId: string): Promise<string | null> {
    const goal = this.getGoalById(goalId);
    if (!goal || goal.target === null) {
      return null;
    }

    await this.ensureStatsIndex();
    const target = goal.target;
    const key = `ltDone:${goalId}:${target}:${goal.updatedAt}`;
    return this.cachedGoalData(key, () => {
      const dates = Array.from(this.statsEntries.keys()).sort();
      let cumulative = 0;
      for (const date of dates) {
        const value = this.statsEntries.get(date)?.[goalId];
        if (isFiniteNumber(value)) {
          cumulative += value;
        }
        if (target !== null && cumulative >= target) {
          return date;
        }
      }
      return null;
    });
  }

  /** done/required for timesPerWeek goals in the current ISO week. */
  async timesPerWeekProgress(): Promise<
    Record<string, { done: number; required: number }>
  > {
    await this.ensureStatsIndex();
    return this.cachedGoalData("timesPerWeek", () => {
      const today = this.snapshot.today;
      const weekStart = startOfIsoWeek(today);
      const data: Record<string, { done: number; required: number }> = {};

      for (const goal of this.snapshot.goals) {
        if (
          goal.status !== "active" ||
          goal.system ||
          goal.schedule.kind !== "timesPerWeek"
        ) {
          continue;
        }

        let done = 0;
        for (let day = 0; day < 7; day += 1) {
          const iso = addIsoDays(weekStart, day);
          if (iso > today) {
            break;
          }
          const resolved = goalOn(
            goal,
            iso,
            this.statsSkips,
            this.statsEntries.get(iso)?.[goal.id] ?? null,
          );
          if (
            resolved !== null &&
            goalIsCompleted(resolved, this.statsEntries.get(iso)?.[goal.id] ?? null)
          ) {
            done += 1;
          }
        }

        data[goal.id] = { done, required: goal.schedule.times };
      }

      return data;
    });
  }

  /** Current streak per active daily goal, cached per statsVersion. */
  async goalStreaks(): Promise<Record<string, number>> {
    await this.ensureStatsIndex();
    return this.cachedGoalData("goalStreaks", () => {
      const data: Record<string, number> = {};
      for (const goal of this.snapshot.goals) {
        if (goal.status !== "active" || goal.system || goal.type === "goal") {
          continue;
        }
        data[goal.id] = currentStreak(
          goal,
          this.statsEntries,
          this.snapshot.today,
          this.statsSkips,
        );
      }
      return data;
    });
  }

  /** How many notes use each enum value of a tracker. */
  async enumValueUsage(goalId: string): Promise<Record<string, number>> {
    await this.ensureStatsIndex();
    return this.cachedGoalData(`enumUsage:${goalId}`, () => {
      const usage: Record<string, number> = {};
      for (const values of this.statsEntries.values()) {
        const value = values[goalId];
        if (typeof value === "string" && value.length > 0) {
          usage[value] = (usage[value] ?? 0) + 1;
        }
      }
      return usage;
    });
  }

  /** True when at least one note has a value for the goal. */
  async goalHasValues(goalId: string): Promise<boolean> {
    await this.ensureStatsIndex();
    for (const values of this.statsEntries.values()) {
      if (values[goalId] !== undefined) {
        return true;
      }
    }
    return false;
  }

  /** History for the goal detail page: daily points, monthly totals,
   * streak summary and the last non-empty values, limited to `periodDays`
   * (null = всё время). */
  async goalHistory(
    goalId: string,
    periodDays: number | null = null,
  ): Promise<{
    points: DailyPoint[];
    calendar: CalendarDay[];
    calendarTruncated: boolean;
    monthly: ChartBucket[];
    currentStreak: number;
    longestStreak: number;
    percent30: number;
    percentPeriod: number;
    percentPreviousPeriod: number | null;
    total: number;
    days: number;
    values: Array<{ date: string; display: string }>;
  } | null> {
    const goal = this.getGoalById(goalId);
    if (!goal) {
      return null;
    }

    const version = this.snapshot.statsVersion;
    const cacheKey = `goalHistory:${goalId}:${goal.updatedAt}:${periodDays ?? "all"}`;
    const cached = this.goalDataCache.get(cacheKey);
    if (cached && cached.statsVersion === version) {
      return cached.data as NonNullable<
        Awaited<ReturnType<typeof this.goalHistory>>
      >;
    }

    const result = await this.calculateChart({
      // Unique per period: the chart cache keys on chart.id, so a shared
      // id would return the first computed period for every filter.
      id: `goal-detail:${periodDays ?? "all"}`,
      goalId,
      title: "",
      type: "heatmap",
      period: periodDays === null ? "all" : "custom",
      periodDays,
      aggregation: "sum",
      color: null,
      createdAt: goal.createdAt,
      updatedAt: goal.updatedAt,
    });

    if (!result) {
      return null;
    }

    const stats = await this.goalStats(goalId);
    const progress = await this.goalProgress(goalId);

    const data = {
      points: result.daily,
      calendar: result.calendar,
      calendarTruncated: result.calendarTruncated,
      // Times of day do not add up: the time check-off gets each month's
      // mean, everything else the monthly sum.
      monthly: makeBuckets(
        goal,
        result.daily,
        isTimeOfDayGoal(goal) ? "avg" : "sum",
        "month",
      ),
      currentStreak: stats.streak,
      longestStreak: Math.max(result.summary.longestStreak, stats.streak),
      percent30: stats.percent30,
      percentPeriod: result.summary.completionPercent,
      percentPreviousPeriod: result.previous?.completionPercent ?? null,
      total: progress.total,
      days: progress.days,
      values: result.daily
        .filter((point) => point.raw !== null)
        .slice(-90)
        .reverse()
        .map((point) => ({ date: point.date, display: point.display })),
    };

    this.goalDataCache.set(cacheKey, { statsVersion: version, data });
    return data;
  }

  /** Permanently remove a goal from the config. Day-note values stay
   * untouched (orphaned), charts bound to the goal are removed too. */
  async deleteGoal(goalId: string): Promise<void> {
    const charts = this.snapshot.charts.filter(
      (chart) => chart.goalId !== goalId,
    ).map(chart => ({
      ...chart, compare: chart.compare?.filter(item => item.goalId !== goalId),
    }));
    const layouts = this.snapshot.layouts.filter((layout) =>
      charts.some((chart) => chart.id === layout.chartId),
    );
    await this.replaceStats(charts, layouts);
    await this.replaceGoals(withoutGoal(this.snapshot.goals, goalId));
  }

  /** First date each long-term goal reached its target volume. */
  async longTermCompletionDates(): Promise<Record<string, string | null>> {
    await this.ensureStatsIndex();
    return this.cachedGoalData("ltDoneAll", () => {
      const dates = Array.from(this.statsEntries.keys()).sort();
      const data: Record<string, string | null> = {};

      for (const goal of this.snapshot.goals) {
        if (goal.type !== "goal" || goal.target === null) {
          continue;
        }
        let cumulative = 0;
        let found: string | null = null;
        for (const date of dates) {
          const value = this.statsEntries.get(date)?.[goal.id];
          if (isFiniteNumber(value)) {
            cumulative += value;
          }
          if (found === null && cumulative >= goal.target) {
            found = date;
            break;
          }
        }
        data[goal.id] = found;
      }

      return data;
    });
  }

  async wellbeingSummary(): Promise<WellbeingCorrelation> {
    await this.ensureStatsIndex();
    const active = this.snapshot.goals.filter(
      (goal) => goal.status === "active" && !goal.system,
    );
    const dates = daysFromEntriesToToday(
      this.firstEntryDate(),
      this.snapshot.today,
      90,
    );

    return wellbeingCorrelation(
      this.statsEntries,
      active,
      dates,
      this.statsSkips,
    );
  }

  /** «Итог периода» for the stats screen, cached per statsVersion. */
  async periodDigest(days: number): Promise<PeriodDigest> {
    await this.ensureStatsIndex();
    const windowDays = clampDigestDays(days);
    const key = `digest:${windowDays}`;
    const version = this.snapshot.statsVersion;
    const cached = this.goalDataCache.get(key);
    if (cached && cached.statsVersion === version) {
      return cached.data as PeriodDigest;
    }

    const digest = buildPeriodDigest({
      goals: this.snapshot.goals,
      entries: this.statsEntries,
      skips: this.statsSkips,
      today: this.snapshot.today,
      firstEntry: this.firstEntryDate(),
      days: windowDays,
    });
    this.goalDataCache.set(key, { statsVersion: version, data: digest });
    return digest;
  }

  async reloadGoals(options: { throwOnError?: boolean } = {}): Promise<void> {
    try {
      const saved = await this.goalsRepository.load();
      this.goalsLoadOk = true;
      this.setState({ goals: [...saved, ...systemWellbeingGoals(saved)] });
      this.bumpCalculations();
    } catch (error) {
      if (options.throwOnError) {
        throw error;
      }
      this.report(t("store.goalsLoadFailed"), error);
      // Keep the last known goal list: wiping it here used to let the next
      // createGoal persist a single-goal file over the real goals.md.
      this.goalsLoadOk = false;
    }
  }

  /** Mutating the goals config requires one successful load: a failed
   * read must never escalate into a destructive write. */
  private requireGoalsLoaded(): void {
    if (this.goalsLoadOk) {
      return;
    }
    throw new Error(t("store.goalsNotLoaded"));
  }

  async reloadStats(options: { throwOnError?: boolean } = {}): Promise<void> {
    try {
      const contents = await this.statsRepository.load();
      this.setState({
        charts: contents.charts,
        layouts: contents.layouts,
      });
      this.bumpCalculations();
    } catch (error) {
      if (options.throwOnError) {
        throw error;
      }
      this.report(t("store.statsLoadFailed"), error);
    }
  }

  async saveSettings(patch: Partial<JournalSettings>): Promise<void> {
    const next = validateSettings({ ...this.settings, ...patch });
    const folderChanged =
      normalizeFolder(next.journalFolder) !== normalizeFolder(this.settings.journalFolder);

    try {
      if (folderChanged) {
        // Queued writes resolve their path from the current settings.
        await this.flushAllStrict();
        await this.dayMutationQueue;
      }
      await this.options.persistSettings(cloneSettings(next));
      this.settings = next;
      setTimeFormat(next.timeFormat);

      // A date alone no longer identifies the open file. Drop the previous
      // body before loading so even a failed read cannot expose the old day.
      const reopen = folderChanged && this.snapshot.day !== null;
      this.setState({ settings: cloneSettings(next), ...(reopen && { day: null }) });
      if (reopen) await this.reloadSelectedDay();

      await this.journal.ensureFolders(this.snapshot.selectedDate);
      if (isValidVaultFolder(next.attachmentsFolder)) {
        await this.journal.ensureFolder(next.attachmentsFolder);
      }

      await Promise.all([this.reloadGoals(), this.reloadStats()]);
      await this.refreshGalleryIndex();
      if (folderChanged) {
        // The stats index was keyed by dates parsed under the old folder;
        // without a forced rescan streaks/digests/charts keep mixing
        // old-folder dates into the new folder's statistics.
        await this.ensureStatsIndex(true);
      }
    } catch (error) {
      throw withContext(t("store.saveSettingsFailed"), error);
    }
  }

  /** Lightweight persistence for UI preferences (interface language,
   * time format, editor size/mode, collapsed day sections): no goals/stats
   * reload, unlike saveSettings. */
  async saveUiPreferences(
    patch: Partial<
      Pick<
        JournalSettings,
        "editorSize" | "editorMode" | "daySections" | "language" | "timeFormat"
      >
    >,
  ): Promise<void> {
    const next = validateSettings({ ...this.settings, ...patch });
    const languageChanged = next.language !== this.settings.language;
    // Cached statistics carry ready-made time strings: a format change has
    // to expire them, exactly like a day mutation does.
    const timeFormatChanged = next.timeFormat !== this.settings.timeFormat;
    this.settings = next;
    setTimeFormat(next.timeFormat);

    try {
      await this.options.persistSettings(cloneSettings(next));
      this.setState({ settings: cloneSettings(next) });
      if (timeFormatChanged) {
        this.bumpCalculations();
      }
      if (languageChanged) {
        this.options.onUiPreferenceChange?.(cloneSettings(next));
      }
    } catch (error) {
      throw withContext(t("store.savePrefsFailed"), error);
    }
  }

  getGoalById(goalId: string): Goal | undefined {
    return this.snapshot.goals.find((goal) => goal.id === goalId);
  }

  getGoals(includeArchived = false): Goal[] {
    return includeArchived
      ? this.snapshot.goals
      : this.snapshot.goals.filter((goal) => goal.status === "active");
  }

  isHapticsEnabled(): boolean {
    return this.settings.hapticsEnabled;
  }

  async refreshGalleryIndex(): Promise<void> {
    try {
      ++this.galleryLoadToken;
      const files = this.journal.getDayFiles();
      const dates: string[] = [];

      this.dayFiles.clear();
      // Rebuilt index: cards may reference renamed/conflicted files and
      // hold stale paths until the day is saved again.
      this.galleryCache.clear();
      this.dashboardCache.clear();

      for (const file of files) {
        const info = parseDayPath(file.path, this.settings);
        if (!info) {
          continue;
        }

        this.dayFiles.set(info.date, file);
        dates.push(info.date);
      }

      dates.sort((left, right) => right.localeCompare(left));
      this.galleryDates = dates;
      this.setGallery({
        totalDates: dates,
        results: [],
        loadedCount: 0,
        loading: false,
        scanning: false,
        error: null,
      });
      this.setDashboard({
        totalDates: dates,
      });

      if (this.snapshot.gallery.query.trim()) {
        await this.scanGallery();
      } else {
        await this.loadGalleryPage();
      }
    } catch (error) {
      this.setGallery({ error: errorMessage(error) });
      this.report(t("store.galleryRefreshFailed"), error);
    }
  }

  setGalleryFilter(year: number | null, month: number | null): void {
    ++this.galleryLoadToken;
    this.setGallery({ year, month });

    if (!this.snapshot.gallery.query.trim()) {
      this.setGallery({ results: [], loadedCount: 0 });
      void this.loadGalleryPage();
    } else {
      void this.scanGallery();
    }
  }

  setGalleryQuery(query: string): void {
    this.setGallery({ query });

    if (query.trim()) {
      void this.scanGallery();
    } else {
      this.setGallery({ results: [], loadedCount: 0, scanning: false });
      void this.loadGalleryPage();
    }
  }

  /** Per-day summaries for the year mosaic, cached by year and invalidated
   * whenever statsVersion changes (any day mutation bumps it). Reads go
   * through metadataCache first; the file is read only as a fallback. */
  async yearSummaries(year: number): Promise<YearDaySummary[]> {
    const version = this.snapshot.statsVersion;
    const cacheKey = String(year);
    const cached = this.yearSummaryCache.get(cacheKey);
    if (cached && cached.statsVersion === version) {
      return cached.data;
    }

    const dates = this.galleryDates.filter(
      (date) => yearOf(date) === year,
    );

    const activeGoals = this.snapshot.goals.filter(
      (goal) => goal.status === "active" && !goal.system,
    );

    const data: YearDaySummary[] = [];
    for (const date of dates) {
      const file = this.dayFiles.get(date);
      if (!file) {
        continue;
      }

      const summary = await this.readYearSummary(date, file);
      const values = await this.readYearGoalValues(date, file);
      const skips = await this.readYearSkips(date, file);
      // The same day engine as every other screen — one formula for the
      // whole app.
      const completion = dayCompletion(activeGoals, {
        date,
        goals: values,
        skips,
      });
      summary.goalsCompleted = completion.completed;
      summary.goalsTotal = completion.planned;
      data.push(summary);

      // Yield periodically so a cold year does not block the UI.
      if (data.length % 24 === 0) {
        await this.yieldUi();
      }
    }

    this.yearSummaryCache.set(cacheKey, { statsVersion: version, data });
    return data;
  }

  private async readYearSummary(date: string, file: TFile): Promise<YearDaySummary> {
    const cache = this.app.metadataCache.getFileCache(file);
    const media = isRecordValue(cache?.frontmatter?.djp_media);
    const rawPhotos = media ? media.photos : undefined;
    const photos = normalizePhotos(rawPhotos);
    const rawGoals = isRecordValue(cache?.frontmatter?.djp_goals);
    const rawMeta = isRecordValue(cache?.frontmatter?.djp_meta);

    const moodValue = rawGoals?.djp_mood;
    const energyValue = rawGoals?.djp_energy;
    let mood = typeof moodValue === "number" ? scaleMood(moodValue) : null;
    let energy = typeof energyValue === "number" ? scaleMood(energyValue) : null;
    let highlight = normalizeHighlight(rawMeta?.highlight);
    let closedAt =
      typeof rawMeta?.closedAt === "string" ? rawMeta.closedAt : null;
    let photoCount = photos.length;
    let firstPhoto = photos.length > 0 ? (photos[0] ?? null) : null;

    // Fallback when the metadata cache has not caught up (freshly written
    // or externally modified files).
    if (photos.length === 0 && mood === null && closedAt === null) {
      try {
        const data = await this.journal.getDay(date, false);
        photoCount = data.photos.length;
        firstPhoto = data.photos.length > 0 ? (data.photos[0] ?? null) : null;
        mood = data.mood;
        energy = data.energy;
        highlight = data.highlight;
        closedAt = data.closedAt;
      } catch {
        // Unreadable file: neutral cell.
      }
    }

    return {
      date,
      photoCount,
      firstPhoto,
      mood,
      energy,
      closed: closedAt !== null,
      highlight,
      goalsCompleted: 0,
      goalsTotal: 0,
    };
  }

  private async readYearGoalValues(
    date: string,
    file: TFile,
  ): Promise<GoalValues> {
    const cache = this.app.metadataCache.getFileCache(file);
    const rawValues: unknown = cache?.frontmatter?.djp_goals;
    if (rawValues !== undefined) {
      return normalizeGoalValues(rawValues);
    }
    try {
      const data = await this.journal.getDay(date, false);
      return data.goals;
    } catch {
      return {};
    }
  }

  private async readYearSkips(date: string, file: TFile): Promise<string[]> {
    const cache = this.app.metadataCache.getFileCache(file);
    const rawMeta = isRecordValue(cache?.frontmatter?.djp_meta);
    if (rawMeta && rawMeta.skips !== undefined) {
      return normalizeSkips(rawMeta.skips);
    }
    try {
      const data = await this.journal.getDay(date, false);
      return data.skips;
    } catch {
      return [];
    }
  }

  async loadGalleryPage(): Promise<void> {
    const token = this.galleryLoadToken;
    const gallery = this.snapshot.gallery;
    if (
      gallery.query.trim() ||
      gallery.loading ||
      gallery.scanning ||
      gallery.loadedCount >= this.filteredGalleryDates().length
    ) {
      return;
    }

    const nextDates = this.filteredGalleryDates().slice(
      gallery.loadedCount,
      gallery.loadedCount + GALLERY_PAGE_SIZE,
    );

    this.setGallery({ loading: true });
    const results = [...gallery.results];

    try {
      const uncached: string[] = [];
      for (const date of nextDates) {
        const cached = this.galleryCache.get(date);
        if (cached) {
          results.push(cached);
          continue;
        }
        if (this.dayFiles.has(date)) {
          uncached.push(date);
        }
      }

      // Parallel reads, fixed order: Promise.all preserves position.
      const cards = await Promise.all(
        uncached.map(async (date) => {
          const data = await this.journal.getDay(date, false);
          const card = this.createCard(date, data);
          this.galleryCache.set(date, card);
          return card;
        }),
      );

      if (token !== this.galleryLoadToken) {
        return;
      }

      results.push(...cards);
      this.setGallery({
        results,
        loadedCount: gallery.loadedCount + nextDates.length,
        loading: false,
        error: null,
      });
    } catch (error) {
      if (token === this.galleryLoadToken) {
        this.setGallery({
          results,
          loadedCount: gallery.loadedCount + nextDates.length,
          loading: false,
          error: errorMessage(error),
        });
      }

      this.report(t("store.galleryPageFailed"), error);
    }
  }

  private async scanGallery(): Promise<void> {
    const token = ++this.searchToken;
    const query = this.snapshot.gallery.query.trim();
    const dates = this.filteredGalleryDates();
    this.setGallery({ scanning: true, loading: false, results: [] });

    if (!query) {
      // The flag was set before this branch; leaving it on would wedge
      // loadGalleryPage's guard forever.
      this.setGallery({ scanning: false });
      await this.loadGalleryPage();
      return;
    }

    const matches: DayCardData[] = [];

    try {
      for (let index = 0; index < dates.length; index += 1) {
        if (token !== this.searchToken) {
          return;
        }

        const date = dates[index];
        if (!date) {
          continue;
        }

        try {
          const data = await this.journal.getDay(date, false);
          const card = this.createCard(date, data);
          this.galleryCache.set(date, card);

          if (containsSearch(this.searchHaystack(data), query)) {
            matches.push(card);
          }
        } catch {
          // Corrupted or deleted day files are omitted from search results.
        }

        if (index % 12 === 0) {
          if (token !== this.searchToken) {
            return;
          }
          this.setGallery({ results: matches });
          await this.yieldUi();
        }
      }

      if (token === this.searchToken) {
        this.setGallery({
          scanning: false,
          loading: false,
          results: matches,
          loadedCount: matches.length,
          error: null,
        });
      }
    } catch (error) {
      if (token === this.searchToken) {
        this.setGallery({
          scanning: false,
          loading: false,
          results: matches,
          error: errorMessage(error),
        });
      }
    }
  }

  async refreshDashboard(): Promise<void> {
    try {
      const token = ++this.dashboardLoadToken;
      ++this.dashboardSearchToken;
      this.setDashboard({
        totalDates: this.galleryDates,
        results: [],
        loadedCount: 0,
        loading: false,
        scanning: false,
        error: null,
      });

      if (token !== this.dashboardLoadToken) {
        return;
      }

      if (this.snapshot.dashboard.query.trim()) {
        await this.scanDashboard();
      } else {
        await this.loadDashboardPage();
      }
    } catch (error) {
      this.setDashboard({ error: errorMessage(error) });
      this.report(t("store.dashboardRefreshFailed"), error);
    }
  }

  setDashboardFilters(
    query: string,
    fromDate: string | null,
    toDate: string | null,
  ): void {
    ++this.dashboardLoadToken;
    this.setDashboard({
      query,
      fromDate,
      toDate,
      results: [],
      loadedCount: 0,
      scanning: false,
      loading: false,
      error: null,
    });

    if (query.trim()) {
      void this.scanDashboard();
    } else {
      void this.loadDashboardPage();
    }
  }

  async loadDashboardPage(): Promise<void> {
    const token = this.dashboardLoadToken;
    const dashboard = this.snapshot.dashboard;

    if (
      dashboard.query.trim() ||
      dashboard.loading ||
      dashboard.scanning ||
      dashboard.loadedCount >= this.filteredDashboardDates().length
    ) {
      return;
    }

    const nextDates = this.filteredDashboardDates().slice(
      dashboard.loadedCount,
      dashboard.loadedCount + DASHBOARD_PAGE_SIZE,
    );

    this.setDashboard({ loading: true });
    const results = [...dashboard.results];

    try {
      const uncached: string[] = [];
      for (const date of nextDates) {
        const cached = this.dashboardCache.get(date);
        if (cached) {
          results.push(cached);
          continue;
        }
        if (this.dayFiles.has(date)) {
          uncached.push(date);
        }
      }

      const cards = await Promise.all(
        uncached.map(async (date) => {
          const data = await this.journal.getDay(date, false);
          const card = this.createCard(date, data);
          this.dashboardCache.set(date, card);
          return card;
        }),
      );

      if (token !== this.dashboardLoadToken) {
        return;
      }

      results.push(...cards);
      this.setDashboard({
        results,
        loadedCount: dashboard.loadedCount + nextDates.length,
        loading: false,
        error: null,
      });
    } catch (error) {
      if (token === this.dashboardLoadToken) {
        this.setDashboard({
          results,
          loadedCount: dashboard.loadedCount + nextDates.length,
          loading: false,
          error: errorMessage(error),
        });
      }

      this.report(t("store.notesLoadFailed"), error);
    }
  }

  private async scanDashboard(): Promise<void> {
    const token = ++this.dashboardSearchToken;
    const query = this.snapshot.dashboard.query.trim();
    const dates = this.filteredDashboardDates();

    if (token !== this.dashboardSearchToken) {
      return;
    }

    this.setDashboard({ scanning: true, loading: false, results: [] });

    if (!query) {
      // Same wedge risk as scanGallery's empty branch.
      this.setDashboard({ scanning: false });
      await this.loadDashboardPage();
      return;
    }

    const matches: DayCardData[] = [];

    try {
      for (let index = 0; index < dates.length; index += 1) {
        if (token !== this.dashboardSearchToken) {
          return;
        }

        const date = dates[index];
        if (!date) {
          continue;
        }

        try {
          const data = await this.journal.getDay(date, false);
          const card = this.createCard(date, data);
          this.dashboardCache.set(date, card);

          if (containsSearch(this.searchHaystack(data), query)) {
            matches.push(card);
          }
        } catch {
          // Deleted or unreadable notes are omitted from search.
        }

        if (index % 12 === 0) {
          this.setDashboard({ results: [...matches] });
          await this.yieldUi();
        }
      }

      if (token === this.dashboardSearchToken) {
        this.setDashboard({
          results: matches,
          loadedCount: matches.length,
          scanning: false,
          loading: false,
          error: null,
        });
      }
    } catch (error) {
      if (token === this.dashboardSearchToken) {
        this.setDashboard({
          results: matches,
          scanning: false,
          loading: false,
          error: errorMessage(error),
        });
      }
    }
  }

  private filteredDashboardDates(): string[] {
    const { fromDate, toDate } = this.snapshot.dashboard;

    return this.galleryDates.filter(
      (date) =>
        (!fromDate || date >= fromDate) && (!toDate || date <= toDate),
    );
  }

  private setDashboard(patch: Partial<DashboardState>): void {
    this.setState({
      dashboard: { ...this.snapshot.dashboard, ...patch },
    });
  }

  async saveChartBoard(charts: Chart[]): Promise<void> {
    const old = new Map(this.snapshot.layouts.map(layout => [layout.chartId, layout.desktop]));
    await this.replaceStats(charts, charts.map(({ id }, mobileOrder) => ({
      chartId: id,
      mobileOrder,
      desktop: old.get(id) ?? sanitizeDesktopRect({}, mobileOrder),
    })));
  }

  async statisticsDays(): Promise<History> {
    await this.ensureStatsIndex();
    return new Map(this.statsDays);
  }

  private async ensureStatsIndex(force = false): Promise<void> {
    if (this.statsIndexPromise) {
      if (force) this.rescan = true;
      return this.statsIndexPromise;
    }
    if (this.snapshot.statsReady && !force) return;
    this.statsIndexPromise = (async () => {
      do {
        this.rescan = false;
        await this.scanStatsIndex();
      } while (this.rescan);
    })().finally(() => { this.statsIndexPromise = null; });
    return this.statsIndexPromise;
  }

  private async scanStatsIndex(): Promise<void> {
    const files = this.journal.getDayFiles();
    const indexed = new Set<string>();
    let index = 0;
    for (const file of files) {
      const info = parseDayPath(file.path, this.settings);
      if (!info) continue;
      const { date } = info;
      indexed.add(date);
      this.dayFiles.set(date, file);
      const before = this.statsDays.get(date);
      let entry: HistoryDay | null;
      try {
        entry = historyDay(await this.journal.readDay(file, date));
      } catch {
        entry = null;
      }
      // Do not overwrite an edit that completed while the file was being read.
      if (before === this.statsDays.get(date)) {
        this.statsDays.set(date, entry);
        this.statsEntries.set(date, entry?.goals ?? {});
        this.statsSkips.set(date, entry?.skips ?? []);
      }
      if (++index % 24 === 0) await this.yieldUi();
    }
    if (this.rescan) return;
    for (const date of this.statsDays.keys()) {
      if (!indexed.has(date)) {
        this.statsDays.delete(date);
        this.statsEntries.delete(date);
        this.statsSkips.delete(date);
      }
    }
    this.setState({ statsReady: true });
    this.bumpCalculations();
  }

  private filteredGalleryDates(): string[] {
    const { year, month } = this.snapshot.gallery;
    return this.galleryDates.filter(
      (date) =>
        (year === null || yearOf(date) === year) &&
        (month === null || monthOf(date) === month),
    );
  }

  /** Searchable text for one day: the body plus the highlight, audio
   * titles/tags and the names of the goals logged that day. */
  private searchHaystack(data: DayData): string {
    const goalsById = new Map(
      this.snapshot.goals.map((goal) => [goal.id, goal.name] as const),
    );
    const parts: string[] = [data.body];
    if (data.highlight) {
      parts.push(data.highlight);
    }
    for (const entry of data.audio) {
      if (entry.title) {
        parts.push(entry.title);
      }
      parts.push(...entry.tags);
    }
    for (const [goalId, value] of Object.entries(data.goals)) {
      const name = goalsById.get(goalId);
      if (name) {
        parts.push(name);
        if (typeof value === "string" && value.length > 0) {
          parts.push(value);
        }
      }
    }
    return parts.join(" ");
  }

  private createCard(date: string, data: DayData): DayCardData {
    return {
      date,
      path: normalizePath(dayPath(this.settings, date)),
      values: { ...data.goals },
      photos: [...data.photos],
      ...bodyCardFields(data.body),
      updatedAt: data.updatedAt,
      closed: data.closedAt !== null,
    };
  }

  private upsertGalleryCard(card: DayCardData): void {
    this.galleryCache.set(card.date, card);
    this.dashboardCache.set(card.date, card);

    if (!this.galleryDates.includes(card.date)) {
      const galleryLoaded = this.snapshot.gallery.loadedCount;
      const dashboardLoaded = this.snapshot.dashboard.loadedCount;
      this.galleryDates = [...this.galleryDates, card.date].sort(
        (left, right) => right.localeCompare(left),
      );

      // A new date sorted ahead of already-loaded content shifts every
      // position: without advancing the pagination cursors the next page
      // re-reads the last shown date and the card renders twice.
      const newIndex = this.galleryDates.indexOf(card.date);
      if (!this.snapshot.gallery.query.trim() && newIndex < galleryLoaded) {
        this.setGallery({ loadedCount: galleryLoaded + 1 });
      }
      if (!this.snapshot.dashboard.query.trim() && newIndex < dashboardLoaded) {
        this.setDashboard({ loadedCount: dashboardLoaded + 1 });
      }
    }

    const gallery = this.snapshot.gallery;
    const nextGalleryResults = [...gallery.results];
    const galleryIndex = nextGalleryResults.findIndex(
      (item) => item.date === card.date,
    );

    if (galleryIndex >= 0) {
      nextGalleryResults[galleryIndex] = card;
    } else if (!gallery.query.trim()) {
      const visible = this.filteredGalleryDates().slice(
        0,
        Math.max(GALLERY_PAGE_SIZE, gallery.loadedCount + 1),
      );
      if (visible.includes(card.date)) {
        nextGalleryResults.push(card);
      }
    }

    this.setGallery({
      totalDates: this.galleryDates,
      results: nextGalleryResults.sort((left, right) =>
        right.date.localeCompare(left.date),
      ),
    });

    const dashboard = this.snapshot.dashboard;
    const nextDashboardResults = [...dashboard.results];
    const dashboardIndex = nextDashboardResults.findIndex(
      (item) => item.date === card.date,
    );

    if (dashboardIndex >= 0) {
      nextDashboardResults[dashboardIndex] = card;
    } else if (!dashboard.query.trim()) {
      const visible = this.filteredDashboardDates().slice(
        0,
        Math.max(DASHBOARD_PAGE_SIZE, dashboard.loadedCount + 1),
      );
      if (visible.includes(card.date)) {
        nextDashboardResults.push(card);
      }
    }

    this.setDashboard({
      totalDates: this.galleryDates,
      results: nextDashboardResults.sort((left, right) =>
        right.date.localeCompare(left.date),
      ),
    });
  }

  private applySavedDay(data: DayData, status: "ready" | "saving"): void {
    const before = this.statsDays.get(data.date);
    const entry = historyDay(data);
    this.dayContentCache.delete(data.date);
    this.statsDays.set(data.date, entry);
    this.statsEntries.set(data.date, entry.goals);
    this.statsSkips.set(data.date, entry.skips);
    this.upsertGalleryCard(this.createCard(data.date, data));
    if (JSON.stringify(before) !== JSON.stringify(entry)) this.bumpCalculations();
    if (this.snapshot.day?.date !== data.date) return;
    this.setState({
      day: {
        date: data.date,
        data: cloneDay(data),
        status,
        error: null,
      },
    });
  }

  private async applyDayMutation(
    date: string,
    mutate: (draft: DayData) => void,
    persist: (day: DayData) => Promise<DayData>,
    context: string,
  ): Promise<void> {
    const current = this.snapshot.day;
    if (!current?.data || current.date !== date) {
      throw new Error(t("store.openDayFirst"));
    }

    const previous = cloneDay(current.data);
    const draft = cloneDay(previous);
    mutate(draft);
    // Publish the same values as the goal map even while the note is saving.
    // A second tap can then clear the first selection immediately.
    refreshDerivedDayFields(draft);

    // Let goal charts follow edits immediately, but never award a streak
    // or publish a highlight before the note has been committed.
    const optimistic = JSON.stringify(draft.goals) !== JSON.stringify(previous.goals)
      || draft.skips.join(",") !== previous.skips.join(",");
    const prior = this.statsDays.get(date);
    if (optimistic) {
      const entry = historyDay(draft);
      this.statsDays.set(date, entry);
      this.statsEntries.set(date, entry.goals);
      this.statsSkips.set(date, entry.skips);
      this.bumpCalculations();
    }

    this.setState({
      day: { date, data: cloneDay(draft), status: "saving", error: null },
    });
    this.upsertGalleryCard(this.createCard(date, draft));

    try {
      const saved = await this.queueDay(() => persist(draft));
      this.markSelfSaved(date);
      this.applySavedDay(saved, "ready");
    } catch (error) {
      if (optimistic) {
        if (prior === undefined) this.statsDays.delete(date);
        else this.statsDays.set(date, prior);
        this.statsEntries.set(date, previous.goals);
        this.statsSkips.set(date, previous.skips);
        this.bumpCalculations();
      }
      this.upsertGalleryCard(this.createCard(date, previous));

      // Roll back the on-screen day only when it is still the same one:
      // another day must never inherit this failure.
      if (this.snapshot.day?.date === date) {
        this.setState({
          day: {
            date,
            data: previous,
            status: "error",
            error: errorMessage(error),
          },
        });
      }
      throw withContext(context, error);
    }
  }

  private async persistMediaOrder(
    date: string,
    photos: string[] | null,
    audio: AudioEntry[] | null,
  ): Promise<void> {
    await this.applyDayMutation(
      date,
      (day) => {
        if (photos) {
          day.photos = [...photos];
        }
        if (audio) {
          day.audio = audio.map(cloneAudioEntry);
        }
      },
      (day) =>
        photos
          ? this.journal.setPhotos(day.date, day.photos)
          : this.journal.setAudio(day.date, day.audio),
      t("store.mediaUpdateFailed"),
    );
  }

  private async replaceGoals(goals: Goal[]): Promise<Goal[]> {
    this.requireGoalsLoaded();
    // System goals (mood/energy) are generated at runtime and never
    // persisted into the user's goals.md config.
    const systemGoals = this.snapshot.goals.filter((goal) => goal.system);
    const saved = await this.goalsRepository.save(
      goals.filter((goal) => !goal.system),
    );
    this.setState({ goals: [...saved, ...systemGoals] });
    this.bumpCalculations();
    return saved;
  }

  private async replaceStats(
    charts: Chart[],
    layouts: ChartLayout[],
  ): Promise<void> {
    const saved = await this.statsRepository.save(charts, layouts);
    this.setState({ charts: saved.charts, layouts: saved.layouts });
    this.bumpCalculations();
  }

  private requireDay(): { data: DayData } {
    const data = this.snapshot.day?.data;
    if (!data) {
      throw new Error(t("store.dayNotLoaded"));
    }
    return { data };
  }

  private queueDay<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.dayMutationQueue.then(operation, operation);
    this.dayMutationQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private markSelfSaved(date: string): void {
    this.touchSelfWrite(normalizePath(dayPath(this.settings, date)));
  }

  private touchSelfWrite(path: string): void {
    this.selfWrites.set(path, Date.now());

    if (this.selfWrites.size > 100) {
      const cutoff = Date.now() - 2_000;
      for (const [key, value] of this.selfWrites) {
        if (value < cutoff) {
          this.selfWrites.delete(key);
        }
      }
    }
  }

  private firstEntryDate(): string | null {
    let first: string | null = null;

    for (const date of this.statsEntries.keys()) {
      if (!first || date < first) {
        first = date;
      }
    }

    return first;
  }

  private dayContentCache = new Map<string, boolean>();

  /** A day counts toward the journal streak only when the note carries
   * real content — a body, goals, media or a closed flag. Empty notes
   * created by merely opening a date do not count. */
  private async hasDayContent(date: string): Promise<boolean> {
    const cached = this.dayContentCache.get(date);
    if (cached !== undefined) {
      return cached;
    }
    let has = false;
    try {
      const data = await this.journal.getDay(date, false);
      has =
        data.body.trim().length > 0 ||
        data.closedAt !== null ||
        data.photos.length > 0 ||
        data.audio.length > 0 ||
        Object.keys(data.goals).length > 0;
    } catch {
      has = false;
    }
    this.dayContentCache.set(date, has);
    return has;
  }

  private bumpCalculations(): void {
    this.dayContentCache.clear();
    this.calculationVersion += 1;
    const version = this.snapshot.statsVersion + 1;
    // Evict stale-version entries instead of growing without bound: old
    // versions are unreachable (their keys carry the version) but used
    // to keep the memory alive for the whole session.
    for (const [key, entry] of this.goalDataCache) {
      if (entry.statsVersion !== version) {
        this.goalDataCache.delete(key);
      }
    }
    for (const [key, entry] of this.yearSummaryCache) {
      if (entry.statsVersion !== version) {
        this.yearSummaryCache.delete(key);
      }
    }
    this.setState({
      statsVersion: version,
    });
  }

  private setGallery(patch: Partial<GalleryState>): void {
    this.setState({
      gallery: { ...this.snapshot.gallery, ...patch },
    });
  }

  private setState(patch: Partial<AppSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };

    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }

  private report(context: string, error: unknown): void {
    console.error(context, error);
    const message = errorMessage(error);
    new Notice(`${context}: ${message}`, 8_000);
  }

  private async yieldUi(): Promise<void> {
    await new Promise<void>((resolve) => {
      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => resolve());
      } else {
        // Non-browser environment (unit tests): a microtask yield is enough.
        queueMicrotask(resolve);
      }
    });
  }

  private checkTodayRollover(): void {
    const today = todayIso();
    if (today === this.snapshot.today) {
      return;
    }

    const wasToday =
      this.snapshot.day?.date === this.snapshot.today ||
      this.snapshot.selectedDate === this.snapshot.today;

    this.setState({ today });

    if (wasToday) {
      void this.selectDate(today).catch((error) => {
        this.report(t("store.rolloverFailed"), error);
      });
    }
  }

  private registerVaultEvents(): void {
    const vault = this.app.vault;

    const handleModify = (file: TFile): void => {
      const path = file.path;
      const last = this.selfWrites.get(path);
      if (last && Date.now() - last < 750) {
        return;
      }

      const dayInfo = parseDayPath(path, this.settings);
      if (dayInfo) {
        if (dayInfo.date === this.snapshot.selectedDate) {
          void this.reloadExternalDay(dayInfo.date).catch((error) => {
            this.report(t("store.externalRefreshFailed"), error);
          });
        } else {
          // Edits from another device (Obsidian Sync) or an external editor
          // must reach the stats/gallery/dashboard indexes too, not just
          // the note that happens to be on screen.
          this.scheduleIndexedDayRefresh(dayInfo.date, file);
        }
      }

      if (path === normalizePath(goalsConfigPath(this.settings, GOALS_FILE_NAME))) {
        void this.reloadGoals();
      }

      if (path === normalizePath(goalsConfigPath(this.settings, STATS_FILE_NAME))) {
        void this.reloadStats();
      }
    };

    this.options.registerEvent(
      vault.on("modify", (changed) => {
        if (changed instanceof TFile) {
          handleModify(changed);
        }
      }),
    );

    const isRelevantFile = (path: string): boolean =>
      parseDayPath(path, this.settings) !== null ||
      path === normalizePath(goalsConfigPath(this.settings, GOALS_FILE_NAME)) ||
      path === normalizePath(goalsConfigPath(this.settings, STATS_FILE_NAME));

    const refresh = (file: unknown): void => {
      if (!(file instanceof TFile) || !isRelevantFile(file.path)) {
        return;
      }

      void this.refreshGalleryIndex().catch((error) => {
        this.report(t("store.daysRefreshFailed"), error);
      });

      if (this.snapshot.statsReady || this.statsIndexPromise) {
        void this.ensureStatsIndex(true).catch((error) => {
          this.report(t("store.statsRefreshFailed"), error);
        });
      }

      if (file.path === normalizePath(goalsConfigPath(this.settings, GOALS_FILE_NAME))) {
        void this.reloadGoals();
      }

      if (file.path === normalizePath(goalsConfigPath(this.settings, STATS_FILE_NAME))) {
        void this.reloadStats();
      }
    };

    const appeared = (file: unknown): void => {
      refresh(file);
      if (!(file instanceof TFile)) return;
      const info = parseDayPath(file.path, this.settings);
      if (info && this.snapshot.day?.date === info.date) {
        void this.reloadExternalDay(info.date).catch((error) =>
          this.report(t("store.externalRefreshFailed"), error),
        );
      }
    };
    this.options.registerEvent(vault.on("create", appeared));
    this.options.registerEvent(vault.on("delete", refresh));
    this.options.registerEvent(vault.on("rename", (file, oldPath) => {
      appeared(file);
      if (parseDayPath(oldPath, this.settings) && !isRelevantFile(file.path)) {
        void this.refreshGalleryIndex();
        void this.ensureStatsIndex(true);
      }
    }));
  }

  /** Debounced per-date refresh for a day file changed outside the plugin.
   * Rapid successive edits collapse into one read; self-writes never get
   * here (suppressed by the selfWrites window in the modify handler). */
  private scheduleIndexedDayRefresh(date: string, file: TFile): void {
    const pending = this.externalDayTimers.get(date);
    if (pending !== undefined) {
      window.clearTimeout(pending);
    }

    const timer = window.setTimeout(() => {
      this.externalDayTimers.delete(date);
      void this.refreshIndexedDay(date, file).catch(() => {
        // Unreadable file: keep the previously indexed values — a broken
        // note must not poison the statistics.
      });
    }, 400);
    this.externalDayTimers.set(date, timer);
  }

  /** Re-index one externally modified day: stats values, skips and the
   * gallery/dashboard card. The whole-file rescan cannot catch these
   * (it binds to create/delete/rename and reads through the possibly
   * stale metadata cache), while this path runs right after Obsidian
   * has updated the cache for the file it just reported as modified. */
  private async refreshIndexedDay(date: string, file: TFile): Promise<void> {
    const previous = this.statsDays.get(date);
    const content = await this.app.vault.cachedRead(file);
    if (previous !== this.statsDays.get(date)) return;
    const parsed = parseMarkdownDocument(content);
    if (parsed.parseError) {
      this.statsDays.set(date, null);
      this.bumpCalculations();
      return;
    }
    const data = dayFromFrontmatter(date, parsed.frontmatter, parsed.body);
    data.body = stripReadableBody(parsed.body).userBody;
    const entry = historyDay(data);
    const changed = JSON.stringify(previous) !== JSON.stringify(entry);
    this.statsDays.set(date, entry);
    this.statsEntries.set(date, entry.goals);
    this.statsSkips.set(date, entry.skips);
    this.dayFiles.set(date, file);
    this.upsertGalleryCard(this.createCard(date, data));

    if (changed) {
      this.bumpCalculations();
    }
  }

  /** Body for a newly created day note: the user's template file, the
   * core Daily Notes template, or an empty string — with the supported
   * {{placeholder}} set rendered against the day's date. */
  private async resolveTemplateBody(date: string): Promise<string> {
    const parsed = parseIsoDate(date);
    const arrays = weekdayArrays();
    const context: DayTemplateContext = {
      date,
      title: date,
      year: date.slice(0, 4),
      weekday:
        parsed !== null
          ? (arrays.longWeekdays[(parsed.getDay() + 6) % 7] ?? "")
          : "",
      month:
        parsed !== null
          ? (arrays.longMonths[parsed.getMonth()] ?? monthName(parsed.getMonth() + 1))
          : "",
      time: new Date().toLocaleTimeString(intlLocale(), {
        hour: "2-digit",
        minute: "2-digit",
      }),
      formatDate: (format: string) => {
        if (parsed === null) {
          return format;
        }
        return formatDateToken(parsed, format, {
          longMonths: arrays.longMonths,
          shortMonths: arrays.shortMonths,
          longWeekdays: arrays.longWeekdays,
          shortWeekdays: arrays.weekdays,
        });
      },
    };

    const explicit = this.settings.dayTemplate.trim();
    if (explicit) {
      const body = await this.readTemplateFile(explicit);
      if (body !== null) {
        return renderDayTemplate(body, context);
      }
      new Notice(t("store.templateNotFound", { path: explicit }), 4_000);
      return "";
    }

    const dailyNotesPath = this.dailyNotesTemplatePath();
    if (dailyNotesPath) {
      const body = await this.readTemplateFile(dailyNotesPath);
      if (body !== null) {
        return renderDayTemplate(body, context);
      }
    }
    return "";
  }

  /** Core Daily Notes template path, when the core plugin is enabled. */
  private dailyNotesTemplatePath(): string | null {
    try {
      const internal = (
        this.app as unknown as {
          internalPlugins?: {
            getPluginById?: (id: string) =>
              | { instance?: { options?: Record<string, unknown> } | null }
              | null;
          };
        }
      ).internalPlugins;
      const options = internal?.getPluginById?.("daily-notes")?.instance?.options;
      const template = options?.["template"];
      return typeof template === "string" && template.trim() !== ""
        ? template
        : null;
    } catch {
      return null;
    }
  }

  private async readTemplateFile(path: string): Promise<string | null> {
    const normalized = normalizePath(path);
    const candidates = [normalized, `${normalized}.md`];
    for (const candidate of candidates) {
      const file = this.journal.findFile(candidate);
      if (file) {
        try {
          return await this.app.vault.cachedRead(file);
        } catch {
          break;
        }
      }
    }
    // The vault index can lag behind the disk (freshly copied vaults,
    // headless sessions) — the adapter reads the bytes directly.
    for (const candidate of candidates) {
      try {
        return await this.app.vault.adapter.read(candidate);
      } catch {
        // next candidate
      }
    }
    return null;
  }

  private async reloadExternalDay(date: string): Promise<void> {
    if (
      date !== this.snapshot.selectedDate ||
      this.snapshot.day?.status === "saving"
    ) {
      return;
    }

    const token = this.dayLoadToken;

    let data: DayData;
    try {
      data = await this.journal.getDay(date, false);
    } catch (error) {
      // Broken frontmatter (or an unreadable file): keep the stale view
      // instead of silently pretending nothing happened, but never touch
      // the broken file.
      console.error(error);
      if (token !== this.dayLoadToken) {
        return;
      }
      this.setState({
        day: {
          date,
          data: this.snapshot.day?.data ?? null,
          status: "error",
          error:
            t("store.day.externalBroken"),
        },
      });
      return;
    }

    if (token !== this.dayLoadToken) {
      return;
    }

    // Keep the editor's base until the atomic comparison or explicit resolution.
    if (this.pendingDraftDates.has(date)) {
      new Notice(t("store.day.externalConflict"), 6_000);
      return;
    }

    this.applySavedDay(data, "ready");
  }
}
