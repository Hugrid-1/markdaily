// Pure in-plugin screen history — no Obsidian imports, covered by unit
// tests. The Obsidian-facing wrapper lives in navigator.ts.

export type ScreenId =
  | "dashboard"
  | "day"
  | "gallery"
  | "stats"
  | "goals"
  | "goal-detail";

export type GalleryTab = "days" | "photos" | "year";

export type NavigationDirection = "forward" | "back";

/** Lightweight ephemeral UI context for one history entry. */
export interface ScreenEntry {
  screen: ScreenId;
  selectedDate?: string;
  galleryTab?: GalleryTab;
  galleryYear?: number | null;
  galleryQuery?: string;
  galleryPhotosOnly?: boolean;
  /** Long-term goal id for the goal-detail screen. */
  goalId?: string;
  scrollTop?: number;
}

export interface NavigationSnapshot {
  entries: ScreenEntry[];
  canBack: boolean;
  /** Monotonic id of the last navigation action; lets views retrigger
   * the enter animation exactly once per transition. */
  transactionId: number;
}

const DAY_SCREEN_KEY = (entry: ScreenEntry): string => {
  if (entry.screen === "day") {
    return `${entry.screen}|${entry.selectedDate ?? ""}`;
  }
  if (entry.screen === "goal-detail") {
    return `${entry.screen}|${entry.goalId ?? ""}`;
  }
  return entry.screen;
};

function sameEntry(left: ScreenEntry, right: ScreenEntry): boolean {
  return DAY_SCREEN_KEY(left) === DAY_SCREEN_KEY(right);
}

export class NavigationController {
  private entries: ScreenEntry[] = [{ screen: "dashboard" }];
  private transactionId = 0;
  /** Cached snapshot: useSyncExternalStore compares snapshots by
   * reference, so a fresh object per call would loop renders forever. */
  private snapshotCache: NavigationSnapshot | null = null;
  /** Set while a lightbox-like overlay is open: the next back closes the
   * overlay instead of navigating. */
  private overlay: (() => void) | null = null;
  private listeners = new Set<() => void>();

  constructor(initial: ScreenEntry = { screen: "dashboard" }) {
    this.entries = [initial];
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): NavigationSnapshot => {
    if (!this.snapshotCache) {
      this.snapshotCache = {
        entries: this.entries,
        canBack: this.canBack(),
        transactionId: this.transactionId,
      };
    }
    return this.snapshotCache;
  };

  current(): ScreenEntry {
    return this.entries[this.entries.length - 1] ?? { screen: "dashboard" };
  }

  canBack(): boolean {
    if (this.overlay !== null) {
      return true;
    }
    return this.entries.length > 1;
  }

  /** Register a modal-like overlay; while set, back() closes it first.
   * Returns an unregister function. */
  setOverlay(close: (() => void) | null): () => void {
    this.overlay = close;
    this.notify();
    return () => {
      if (this.overlay === close) {
        this.overlay = null;
        this.notify();
      }
    };
  }

  /** Resolve the direction a transition to `target` should use and apply
   * the history change. Returns null when nothing changes (duplicate). */
  navigate(
    target: ScreenEntry,
    options: { push?: boolean } = {},
  ): NavigationDirection | null {
    const push = options.push ?? true;

    if (!push) {
      return null;
    }

    const current = this.current();

    // Reopening the same screen with the same key: refresh context, no
    // duplicate entry, no animation.
    if (sameEntry(current, target)) {
      this.entries = [
        ...this.entries.slice(0, -1),
        { ...current, ...target, scrollTop: target.scrollTop ?? current.scrollTop },
      ];
      this.notify();
      return null;
    }

    this.entries = [...this.entries, target];
    this.transactionId += 1;
    this.notify();
    return "forward";
  }

  /** Patch the current entry in place (scrollTop, gallery tab, date
   * changes while staying on the same screen). Never adds entries. */
  replaceCurrent(patch: Partial<ScreenEntry>): void {
    const current = this.current();
    this.entries = [
      ...this.entries.slice(0, -1),
      { ...current, ...patch },
    ];
    this.notify();
  }

  /** Silent variant for high-frequency ephemeral patches (scrollTop):
   * mutates the entry without notifying subscribers. */
  replaceCurrentSilently(patch: Partial<ScreenEntry>): void {
    const index = this.entries.length - 1;
    const current = this.entries[index];
    if (!current) {
      return;
    }
    this.entries[index] = { ...current, ...patch };
  }

  /** Go back: pops the current entry, returns the entry to restore, or
   * null when there is nothing to go back to. An open overlay is closed
   * first and counts as the "back" action. */
  back(): ScreenEntry | null {
    if (this.overlay !== null) {
      const close = this.overlay;
      this.overlay = null;
      close();
      this.transactionId += 1;
      this.notify();
      return null;
    }

    if (this.entries.length <= 1) {
      return null;
    }

    this.entries = this.entries.slice(0, -1);
    this.transactionId += 1;
    this.notify();
    return this.current();
  }

  /** Home: reset to a single dashboard entry. Never navigates itself. */
  home(): ScreenEntry {
    this.overlay = null;
    this.entries = [{ screen: "dashboard" }];
    this.transactionId += 1;
    this.notify();
    return this.current();
  }

  private notify(): void {
    this.snapshotCache = null;
    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }
}
