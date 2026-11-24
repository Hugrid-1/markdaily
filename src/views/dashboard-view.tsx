import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import { DASHBOARD_VIEW_ID, DJP_ICON } from "../constants";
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

  protected override screenId() {
    return "dashboard" as const;
  }

  protected override screen(): ReactNode {
    const nav = this.store.navigator;
    return (
      <DashboardScreen
        onOpenDay={(date) => {
          void nav?.open({ screen: "day", selectedDate: date });
        }}
        onOpenGallery={() => {
          void nav?.open({ screen: "gallery" });
        }}
        onOpenStats={() => {
          void nav?.open({ screen: "stats" });
        }}
        onOpenGoals={() => {
          void nav?.open({ screen: "goals" });
        }}
      />
    );
  }

  override async onClose(): Promise<void> {
    await this.store.flushAll();
    await super.onClose();
  }
}
