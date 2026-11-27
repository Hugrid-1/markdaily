import { ItemView } from "obsidian";
import type { WorkspaceLeaf } from "obsidian";
import { createElement } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import type { AppStore } from "../data/store";
import type { ScreenId } from "../navigation/navigation";
import { DjpProvider } from "../components/ui/DjpProvider";

const NAV_ANIMATION_MS = 240;

export abstract class ObsidianReactView extends ItemView {
  protected root: Root | null = null;
  protected host: HTMLDivElement | null = null;
  private navCleanup: (() => void) | null = null;
  private animationTimer: number | null = null;

  constructor(leaf: WorkspaceLeaf, protected readonly store: AppStore) {
    super(leaf);
  }

  protected abstract screen(): ReactNode;

  /** Which plugin screen this view shows; null = no navigation chrome. */
  protected screenId(): ScreenId | null {
    return null;
  }

  override async onOpen(): Promise<void> {
    await super.onOpen();

    this.host = this.containerEl.createDiv({ cls: "djp-react-host" });
    this.root = createRoot(this.host);

    // Consume the pending transition BEFORE the first React paint: applying
    // the enter class after render lets one full-opacity frame through,
    // which reads as a blink.
    this.applyNavigationEnter();

    this.root.render(
      createPortal(
        createElement(
          DjpProvider,
          {
            value: {
              app: this.app,
              store: this.store,
              leaf: this.leaf,
              nav: this.store.navigator,
            },
            title: this.getDisplayText(),
          },
          this.screen(),
        ),
        this.contentEl,
      ),
    );

    this.attachNavigationChrome();
  }

  /** Directional enter animation applied pre-paint. On completion the
   * enter class is swapped for `djp-nav-entered`, which suppresses the
   * base `.djp-root` animation — otherwise removing the class restarts
   * `djp-enter` from opacity 0 and the whole screen visibly blinks. */
  private applyNavigationEnter(): void {
    const navigator = this.store.navigator;
    if (!navigator) {
      return;
    }

    const transition = navigator.takeTransition(-1);
    if (!transition) {
      return;
    }

    const className =
      transition.direction === "back"
        ? "djp-nav-enter-back"
        : "djp-nav-enter-forward";
    this.contentEl.addClass(className);
    this.animationTimer = window.setTimeout(() => {
      this.contentEl.removeClass("djp-nav-enter-back");
      this.contentEl.removeClass("djp-nav-enter-forward");
      this.contentEl.addClass("djp-nav-entered");
      this.animationTimer = null;
    }, NAV_ANIMATION_MS);
  }

  /** Scroll save/restore against the plugin navigation history. The scroll
   * container is the view's contentEl. */
  private attachNavigationChrome(): void {
    const navigator = this.store.navigator;
    const screen = this.screenId();
    const container = this.contentEl;

    if (!navigator || !screen) {
      return;
    }

    // Restore scroll recorded for the history entry being reopened.
    const entry = navigator.currentEntry();
    if (typeof entry.scrollTop === "number" && entry.screen === screen) {
      const target = entry.scrollTop;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          container.scrollTop = target;
        });
      });
    }

    // Continuously record scroll position into the current entry (silent).
    const onScroll = (): void => {
      if (navigator.currentEntry().screen === screen) {
        navigator.patchCurrentSilently({ scrollTop: container.scrollTop });
      }
    };
    container.addEventListener("scroll", onScroll, { passive: true });

    this.navCleanup = () => {
      container.removeEventListener("scroll", onScroll);
      if (this.animationTimer !== null) {
        window.clearTimeout(this.animationTimer);
        this.animationTimer = null;
      }
      container.removeClass("djp-nav-enter-back");
      container.removeClass("djp-nav-enter-forward");
      container.removeClass("djp-nav-entered");
    };
  }

  override async onClose(): Promise<void> {
    this.navCleanup?.();
    this.navCleanup = null;
    await this.beforeViewClose();
    this.root?.unmount();
    this.root = null;
    this.host?.detach();
    this.host = null;
    this.contentEl.empty();
    await super.onClose();
  }

  protected beforeViewClose(): Promise<void> {
    return Promise.resolve();
  }

  override getState(): Record<string, unknown> {
    return { date: this.store.getSnapshot().selectedDate };
  }
}
