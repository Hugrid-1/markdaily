import { Notice, Plugin } from "obsidian";
import {
  DAY_VIEW_ID,
  DASHBOARD_VIEW_ID,
  DJP_ICON,
  GALLERY_VIEW_ID,
  GOALS_VIEW_ID,
  STATS_VIEW_ID,
} from "./constants";
import { AppStore } from "./data/store";
import { errorMessage } from "./utils/errors";
import { validateSettings } from "./settings/settings-utils";
import { JournalSettingTab } from "./settings/setting-tab";
import { DashboardView } from "./views/dashboard-view";
import { DayView } from "./views/day-view";
import { GalleryView } from "./views/gallery-view";
import { GoalsView } from "./views/goals-view";
import { StatsView } from "./views/stats-view";
import { openGoalEditor } from "./components/goals/GoalsEditorModal";
import { todayIso } from "./utils/date";

export default class DailyJournalPro extends Plugin {
  store!: AppStore;

  override async onload(): Promise<void> {
    const rawSettings = await this.loadData();
    const settings = validateSettings(rawSettings);

    await this.saveData(settings);

    this.store = new AppStore({
      app: this.app,
      rawSettings: settings,
      persistSettings: async (next) => {
        await this.saveData(next);
      },
      registerEvent: (ref) => this.registerEvent(ref),
    });

    this.registerViews();

    this.addRibbonIcon(DJP_ICON, "Daily Journal Pro: главная", () => {
      void this.openView(DASHBOARD_VIEW_ID);
    });

    this.addCommand({
      id: "open-dashboard",
      name: "Открыть главную страницу",
      callback: () => {
        void this.openView(DASHBOARD_VIEW_ID);
      },
    });

    this.addCommand({
      id: "open-today",
      name: "Открыть сегодняшний день",
      callback: () => {
        void this.openDayView(todayIso());
      },
    });

    this.addCommand({
      id: "open-gallery",
      name: "Открыть галерею",
      callback: () => {
        void this.openView(GALLERY_VIEW_ID);
      },
    });

    this.addCommand({
      id: "open-stats",
      name: "Открыть статистику",
      callback: () => {
        void this.openView(STATS_VIEW_ID);
      },
    });

    this.addCommand({
      id: "open-goals",
      name: "Открыть страницу целей",
      callback: () => {
        void this.openView(GOALS_VIEW_ID);
      },
    });

    this.addCommand({
      id: "configure-goals",
      name: "Настроить цели и трекеры",
      callback: () => {
        openGoalEditor(this.store);
      },
    });

    this.addSettingTab(new JournalSettingTab(this.app, this, this.store));

    try {
      await this.store.initialize();
    } catch (error) {
      new Notice(
        `Daily Journal Pro не полностью инициализирован: ${errorMessage(error)}`,
        10_000,
      );
    }
  }

  override onunload(): void {
    void this.store.flushAll().finally(() => this.store.dispose());
  }

  private registerViews(): void {
    this.registerView(
      DASHBOARD_VIEW_ID,
      (leaf) => new DashboardView(leaf, this.store),
    );
    this.registerView(DAY_VIEW_ID, (leaf) => new DayView(leaf, this.store));
    this.registerView(GALLERY_VIEW_ID, (leaf) => new GalleryView(leaf, this.store));
    this.registerView(GOALS_VIEW_ID, (leaf) => new GoalsView(leaf, this.store));
    this.registerView(STATS_VIEW_ID, (leaf) => new StatsView(leaf, this.store));
  }

  private async openView(type: string): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(type)[0];
    const leaf = existing ?? workspace.getLeaf(true);

    await leaf.setViewState({ type, active: true });
    workspace.revealLeaf(leaf);
  }

  private async openDayView(date: string): Promise<void> {
    try {
      await this.store.selectDate(date);
      await this.openView(DAY_VIEW_ID);
    } catch (error) {
      new Notice(errorMessage(error), 8_000);
    }
  }
}
