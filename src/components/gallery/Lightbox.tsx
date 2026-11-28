import { Modal } from "obsidian";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import type { AppStore } from "../../data/store";
import { DjpProvider } from "../ui/DjpProvider";
import { LightboxView } from "./LightboxView";

import { t } from "../../i18n";
export interface LightboxPhoto {
  link: string;
  date: string;
}

/**
 * Fullscreen photo lightbox. Zoom/swipe/keyboard live in LightboxView;
 * the modal registers an overlay in the plugin navigation so global Back
 * closes the lightbox first, and restores focus to the opener on close.
 */
class LightboxModal extends Modal {
  private root: Root | null = null;
  private unregisterOverlay: (() => void) | null = null;
  private opener: HTMLElement | null;

  constructor(
    private readonly store: AppStore,
    private readonly photos: LightboxPhoto[],
    private readonly startIndex: number,
    private readonly onOpenDay: ((date: string) => void) | null,
    opener: HTMLElement | null,
  ) {
    super(store.app);
    // Capture before the modal steals focus.
    const active = activeDocument.activeElement;
    this.opener = opener ?? (active?.instanceOf(HTMLElement) ? active : null);
  }

  override onOpen(): void {
    this.modalEl.addClass("djp-lightbox");
    this.titleEl.addClass("djp-lightbox__titlebar");

    // Register as a navigation overlay: Back closes the lightbox first,
    // without touching history entries.
    this.unregisterOverlay =
      this.store.navigator?.registerOverlay(() => this.close()) ?? null;

    this.root = createRoot(this.contentEl);
    this.root.render(
      createElement(
        DjpProvider,
        {
          value: { app: this.app, store: this.store, nav: this.store.navigator },
          title: t("lightbox.title"),
        },
        createElement(LightboxView, {
          photos: this.photos,
          startIndex: this.startIndex,
          onOpenDay: this.onOpenDay
            ? (date: string) => {
                this.close();
                this.onOpenDay?.(date);
              }
            : null,
          onClose: () => this.close(),
        }),
      ),
    );
  }

  override onClose(): void {
    this.unregisterOverlay?.();
    this.unregisterOverlay = null;
    this.root?.unmount();
    this.root = null;
    // Return focus to the tile the lightbox was opened from.
    if (this.opener && this.opener.isConnected) {
      this.opener.focus({ preventScroll: true });
    }
    this.opener = null;
    super.onClose();
  }
}

export function openLightbox(options: {
  store: AppStore;
  photos: LightboxPhoto[];
  startIndex: number;
  onOpenDay?: (date: string) => void;
  opener?: HTMLElement | null;
}): void {
  if (options.photos.length === 0) {
    return;
  }

  new LightboxModal(
    options.store,
    options.photos,
    Math.max(0, Math.min(options.startIndex, options.photos.length - 1)),
    options.onOpenDay ?? null,
    options.opener ?? null,
  ).open();
}
