import { Notice } from "obsidian";
import type { App, WorkspaceLeaf } from "obsidian";
import {
  DAY_VIEW_ID,
  DASHBOARD_VIEW_ID,
  GALLERY_VIEW_ID,
  GOAL_DETAIL_VIEW_ID,
  GOALS_VIEW_ID,
  STATS_VIEW_ID,
} from "../constants";
import type { AppStore } from "../data/store";
import { NavigationController } from "./navigation";
import type { NavigationDirection, ScreenEntry, ScreenId } from "./navigation";

import { t } from "../i18n";
const SCREEN_VIEW_IDS: Record<ScreenId, string> = {
  dashboard: DASHBOARD_VIEW_ID,
  day: DAY_VIEW_ID,
  gallery: GALLERY_VIEW_ID,
  stats: STATS_VIEW_ID,
  goals: GOALS_VIEW_ID,
  "goal-detail": GOAL_DETAIL_VIEW_ID,
};

const PLUGIN_VIEW_TYPES: string[] = [
  DASHBOARD_VIEW_ID,
  DAY_VIEW_ID,
  GALLERY_VIEW_ID,
  STATS_VIEW_ID,
  GOALS_VIEW_ID,
  GOAL_DETAIL_VIEW_ID,
];

export interface PendingTransition {
  direction: NavigationDirection;
  transactionId: number;
}

/**
 * Obsidian-facing wrapper around the pure NavigationController: performs
 * the actual leaf work, flushes the open day before leaving and hands the
 * enter-animation direction to the mounting screen.
 */
export class PluginNavigator {
  readonly controller = new NavigationController();
  private pending: PendingTransition | null = null;

  constructor(
    private readonly app: App,
    private readonly store: AppStore,
  ) {}

  getSnapshot = this.controller.getSnapshot;
  subscribe = this.controller.subscribe;

  currentEntry(): ScreenEntry {
    return this.controller.current();
  }

  /** Direction of the navigation that caused the current screen mount,
   * consumed by the mounting screen. Cleared on consumption so a stale
   * transition never animates an unrelated later mount. */
  takeTransition(lastSeenId: number): PendingTransition | null {
    const pending = this.pending;
    if (!pending || pending.transactionId <= lastSeenId) {
      return null;
    }
    this.pending = null;
    return pending;
  }

  private setPending(direction: NavigationDirection): void {
    this.pending = {
      direction,
      transactionId: this.controller.getSnapshot().transactionId,
    };
  }

  /** Open a screen, optionally pushing a history entry. */
  async open(
    target: ScreenEntry,
    options: { push?: boolean } = {},
  ): Promise<void> {
    // Leaving the current screen must not lose text or audio drafts.
    if (options.push !== false) {
      if (!(await this.flushBeforeLeaving())) {
        return;
      }
    }

    const direction = this.controller.navigate(target, options);

    if (direction === null) {
      // Same screen and key: no animation or history change, but the view
      // may not exist anymore (restart, closed leaf) — make sure the
      // target screen is actually on screen.
      await this.applyDataContext(target);
      if (!this.isScreenVisible(target.screen)) {
        await this.showScreen(target.screen);
      }
      return;
    }

    this.setPending(direction);
    await this.applyDataContext(target);
    await this.showScreen(target.screen);
  }

  /** Push a new history entry (the common "open" path). */
  push(target: ScreenEntry): Promise<void> {
    return this.open(target);
  }

  async back(): Promise<void> {
    const entry = this.controller.back();

    if (entry === null) {
      // An overlay (lightbox) was closed, or there is nothing to go back to.
      return;
    }

    this.setPending("back");

    if (!(await this.flushBeforeLeaving())) {
      return;
    }

    await this.applyDataContext(entry);
    await this.showScreen(entry.screen);
  }

  async home(): Promise<void> {
    const entry = this.controller.home();
    this.setPending("back");

    if (!(await this.flushBeforeLeaving())) {
      return;
    }

    await this.showScreen(entry.screen);
  }

  /** Patch the current history entry without notifying subscribers
   * (scroll positions and other high-frequency ephemeral context). */
  patchCurrentSilently(patch: Partial<ScreenEntry>): void {
    this.controller.replaceCurrentSilently(patch);
  }

  /** Patch the current history entry with a notify (tab switches, date
   * changes — affects header availability and dedup). */
  patchCurrent(patch: Partial<ScreenEntry>): void {
    this.controller.replaceCurrent(patch);
  }

  registerOverlay(close: () => void): () => void {
    return this.controller.setOverlay(close);
  }

  private async flushBeforeLeaving(): Promise<boolean> {
    try {
      await this.store.flushAllStrict();
      return true;
    } catch (error) {
      // Stay on the current screen: no fake successful transition.
      new Notice(
        t("nav.saveFailedBeforeNavigation", { error: errorMessageOf(error) }),
        8_000,
      );
      return false;
    }
  }

  private async applyDataContext(entry: ScreenEntry): Promise<void> {
    if (entry.screen === "day" && entry.selectedDate) {
      const snapshot = this.store.getSnapshot();
      if (
        snapshot.selectedDate !== entry.selectedDate ||
        snapshot.day?.date !== entry.selectedDate
      ) {
        try {
          await this.store.selectDate(entry.selectedDate);
        } catch (error) {
          console.error(t("store.openDayFailed"), error);
        }
      }
    }
  }

  /** True when the target screen's view is the currently active leaf —
   * i.e. the user is literally looking at it right now. */
  private isScreenVisible(screen: ScreenId): boolean {
    const viewType = SCREEN_VIEW_IDS[screen];
    const active = this.app.workspace.getMostRecentLeaf();

    return !!(
      active &&
      active.view &&
      active.view.getViewType() === viewType
    );
  }

  /** Reuse an existing leaf of the target type; otherwise replace the
   * current plugin leaf instead of spawning a new tab per transition. */
  private async showScreen(screen: ScreenId): Promise<void> {
    const { workspace } = this.app;
    const viewType = SCREEN_VIEW_IDS[screen];

    const existing = workspace.getLeavesOfType(viewType)[0];
    if (existing) {
      await existing.setViewState({ type: viewType, active: true });
      await workspace.revealLeaf(existing);
      return;
    }

    let leaf: WorkspaceLeaf | null = null;
    for (const type of PLUGIN_VIEW_TYPES) {
      const candidate = workspace.getLeavesOfType(type)[0];
      if (candidate) {
        leaf = candidate;
        break;
      }
    }

    if (!leaf) {
      // getLeaf(true) throws "No tab group found" when the workspace has
      // no active tab group (fresh/empty vault, all tabs closed) — fall
      // back to any leaf that can host the view.
      try {
        leaf = workspace.getLeaf(true);
      } catch {
        leaf = null;
      }
      if (!leaf) {
        try {
          leaf = workspace.getLeaf(false);
        } catch {
          leaf = null;
        }
      }
      if (!leaf) {
        leaf = workspace.getMostRecentLeaf() ?? null;
      }
      if (!leaf) {
        new Notice(t("nav.noLeaf"), 6_000);
        return;
      }
    }

    await leaf.setViewState({ type: viewType, active: true });
    await workspace.revealLeaf(leaf);
  }
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
