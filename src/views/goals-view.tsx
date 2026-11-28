import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import { DJP_ICON, GOALS_VIEW_ID } from "../constants";
import type { AppStore } from "../data/store";
import { GoalsPage } from "../components/goals/GoalsPage";
import { ObsidianReactView } from "./react-view";
import { t } from "../i18n";

export class GoalsView extends ObsidianReactView {
  constructor(leaf: WorkspaceLeaf, store: AppStore) {
    super(leaf, store);
  }

  override getViewType(): string {
    return GOALS_VIEW_ID;
  }

  override getDisplayText(): string {
    return t("views.goals");
  }

  override getIcon(): string {
    return DJP_ICON;
  }

  protected override screenId() {
    return "goals" as const;
  }

  protected override screen(): ReactNode {
    return <GoalsPage />;
  }

  override async onClose(): Promise<void> {
    await this.store.flushAll();
    await super.onClose();
  }
}
