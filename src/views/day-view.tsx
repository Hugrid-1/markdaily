import type { WorkspaceLeaf } from "obsidian";
import type { ReactNode } from "react";
import { DAY_VIEW_ID, DJP_ICON } from "../constants";
import type { AppStore } from "../data/store";
import { DayScreen } from "../components/day/DayScreen";
import { ObsidianReactView } from "./react-view";
import { t } from "../i18n";

export class DayView extends ObsidianReactView {
  constructor(leaf: WorkspaceLeaf, store: AppStore) {
    super(leaf, store);
  }

  override getViewType(): string {
    return DAY_VIEW_ID;
  }

  override getDisplayText(): string {
    return t("views.day");
  }

  override getIcon(): string {
    return DJP_ICON;
  }

  protected override screenId() {
    return "day" as const;
  }

  protected override screen(): ReactNode {
    return <DayScreen />;
  }

  override async onClose(): Promise<void> {
    await this.store.flushAll();
    await super.onClose();
  }
}
