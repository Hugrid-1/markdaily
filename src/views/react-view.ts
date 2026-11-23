import { ItemView } from "obsidian";
import type { WorkspaceLeaf } from "obsidian";
import { createElement } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import type { AppStore } from "../data/store";
import { DjpProvider } from "../components/ui/DjpProvider";

export abstract class ObsidianReactView extends ItemView {
  protected root: Root | null = null;
  protected host: HTMLDivElement | null = null;

  constructor(leaf: WorkspaceLeaf, protected readonly store: AppStore) {
    super(leaf);
  }

  protected abstract screen(): ReactNode;

  override async onOpen(): Promise<void> {
    await super.onOpen();

    this.host = this.containerEl.createDiv({ cls: "djp-react-host" });
    this.root = createRoot(this.host);

    this.root.render(
      createPortal(
        createElement(
          DjpProvider,
          {
            value: {
              app: this.app,
              store: this.store,
              leaf: this.leaf,
            },
            title: this.getDisplayText(),
          },
          this.screen(),
        ),
        this.contentEl,
      ),
    );
  }

  override async onClose(): Promise<void> {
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
