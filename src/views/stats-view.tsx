import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import { DJP_ICON, STATS_VIEW_ID } from "../constants";
import type { AppStore } from "../data/store";
import { StatsScreen } from "../components/stats/StatsScreen";
import { ObsidianReactView } from "./react-view";
import { t } from "../i18n";

export class StatsView extends ObsidianReactView {
  constructor(leaf: WorkspaceLeaf, store: AppStore) {
    super(leaf, store);
  }

  override getViewType(): string {
    return STATS_VIEW_ID;
  }

  override getDisplayText(): string {
    return t("views.stats");
  }

  override getIcon(): string {
    return DJP_ICON;
  }

  protected override screenId() {
    return "stats" as const;
  }

  protected override screen(): ReactNode {
    return <StatsScreen />;
  }

  override async onClose(): Promise<void> {
    await this.store.flushAll();
    await super.onClose();
  }
}
