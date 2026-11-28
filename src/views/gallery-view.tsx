import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import { DJP_ICON, GALLERY_VIEW_ID } from "../constants";
import type { AppStore } from "../data/store";
import { GalleryScreen } from "../components/gallery/GalleryScreen";
import { ObsidianReactView } from "./react-view";
import { t } from "../i18n";

export class GalleryView extends ObsidianReactView {
  constructor(leaf: WorkspaceLeaf, store: AppStore) {
    super(leaf, store);
  }

  override getViewType(): string {
    return GALLERY_VIEW_ID;
  }

  override getDisplayText(): string {
    return t("views.gallery");
  }

  override getIcon(): string {
    return DJP_ICON;
  }

  protected override screenId() {
    return "gallery" as const;
  }

  protected override screen(): ReactNode {
    return (
      <GalleryScreen
        onOpenDay={(date) => {
          void this.store.navigator?.open({
            screen: "day",
            selectedDate: date,
          });
        }}
      />
    );
  }

  override async onClose(): Promise<void> {
    await this.store.flushAll();
    await super.onClose();
  }
}
