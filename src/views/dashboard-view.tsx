import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import {
  DAY_VIEW_ID,
  DASHBOARD_VIEW_ID,
  DJP_ICON,
  GALLERY_VIEW_ID,
  GOALS_VIEW_ID,
  STATS_VIEW_ID,
} from "../constants";
import type { AppStore } from "../data/store";
import { DashboardScreen } from "../components/dashboard/DashboardScreen";
import { ObsidianReactView } from "./react-view";

export class DashboardView extends ObsidianReactView {
  constructor(leaf: WorkspaceLeaf, store: AppStore) {
    super(leaf, store);
  }

  override getViewType(): string {
    return DASHBOARD_VIEW_ID;
  }

  override getDisplayText(): string {
    return "Daily Journal Pro";
  }

  override getIcon(): string {
    return DJP_ICON;
  }

  protected override screen(): ReactNode {
    return (
      <DashboardScreen
        onOpenDay={(date) => {
          void this.store
            .selectDate(date)
            .then(() =>
              this.leaf.setViewState({ type: DAY_VIEW_ID, active: true }),
            )
            .catch((error) => console.error(error));
        }}
        onOpenGallery={() => {
          void this.leaf
            .setViewState({ type: GALLERY_VIEW_ID, active: true })
            .catch((error) => console.error(error));
        }}
        onOpenStats={() => {
          void this.leaf
            .setViewState({ type: STATS_VIEW_ID, active: true })
            .catch((error) => console.error(error));
        }}
        onOpenGoals={() => {
          void this.leaf
            .setViewState({ type: GOALS_VIEW_ID, active: true })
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
