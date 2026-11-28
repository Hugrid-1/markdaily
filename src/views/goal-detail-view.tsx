import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import { DJP_ICON, GOAL_DETAIL_VIEW_ID } from "../constants";
import type { AppStore } from "../data/store";
import { GoalDetailPage } from "../components/goals/GoalDetailPage";
import { ObsidianReactView } from "./react-view";
import { t } from "../i18n";

export class GoalDetailView extends ObsidianReactView {
  constructor(leaf: WorkspaceLeaf, store: AppStore) {
    super(leaf, store);
  }

  override getViewType(): string {
    return GOAL_DETAIL_VIEW_ID;
  }

  override getDisplayText(): string {
    return t("views.goal");
  }

  override getIcon(): string {
    return DJP_ICON;
  }

  protected override screenId() {
    return "goal-detail" as const;
  }

  protected override screen(): ReactNode {
    return <GoalDetailPage />;
  }

  override async onClose(): Promise<void> {
    await this.store.flushAll();
    await super.onClose();
  }
}
