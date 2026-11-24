import { Modal } from "obsidian";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import type { AppStore } from "../../data/store";
import { DjpProvider } from "./DjpProvider";

type ModalFactory = (close: () => void) => ReactNode;

class DjpReactModal extends Modal {
  private root: Root | null = null;

  constructor(
    private readonly store: AppStore,
    private readonly title: string,
    private readonly factory: ModalFactory,
  ) {
    super(store.app);
  }

  override onOpen(): void {
    this.modalEl.addClass("djp-modal");
    this.titleEl.setText(this.title);
    this.root = createRoot(this.contentEl);

    this.root.render(
      <DjpProvider
        value={{ app: this.app, store: this.store, nav: this.store.navigator }}
        title={this.title}
      >
        {this.factory(() => this.close())}
      </DjpProvider>,
    );
  }

  override onClose(): void {
    void this.store.flushAll();
    this.root?.unmount();
    this.root = null;
    super.onClose();
  }
}

export function openDjpModal(
  store: AppStore,
  title: string,
  factory: ModalFactory,
): void {
  new DjpReactModal(store, title, factory).open();
}
