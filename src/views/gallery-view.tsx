import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import { DAY_VIEW_ID, DJP_ICON, GALLERY_VIEW_ID } from "../constants";
import type { AppStore } from "../data/store";
import { GalleryScreen } from "../components/gallery/GalleryScreen";
import { ObsidianReactView } from "./react-view";

export class GalleryView extends ObsidianReactView {
  constructor(leaf: WorkspaceLeaf, store: AppStore) {
    super(leaf, store);
  }

  override getViewType(): string {
    return GALLERY_VIEW_ID;
  }

  override getDisplayText(): string {
    return "Daily Journal Pro — галерея";
  }

  override getIcon(): string {
    return DJP_ICON;
  }

  protected override screen(): ReactNode {
    return (
      <GalleryScreen
        onOpenDay={(date) => {
          void this.store
            .selectDate(date)
            .then(() =>
              this.leaf.setViewState({
                type: DAY_VIEW_ID,
                active: true,
              }),
            )
            .catch((error) => console.error(error));
        }}
      />
    );
  }

  override async onClose(): Promise<void> {
    await this.store.flushAll();
    await super.onClose();
  }
}
