import { moment, Plugin } from "obsidian";
import {
  DAY_VIEW_ID,
  DASHBOARD_VIEW_ID,
  DJP_ICON,
  GALLERY_VIEW_ID,
  GOAL_DETAIL_VIEW_ID,
  GOALS_VIEW_ID,
  STATS_VIEW_ID,
} from "./constants";
import { AppStore } from "./data/store";
import { PluginNavigator } from "./navigation/navigator";
import { validateSettings } from "./settings/settings-utils";
import { JournalSettingTab } from "./settings/setting-tab";
import { DashboardView } from "./views/dashboard-view";
import { DayView } from "./views/day-view";
import { GalleryView } from "./views/gallery-view";
import { GoalDetailView } from "./views/goal-detail-view";
import { GoalsView } from "./views/goals-view";
import { StatsView } from "./views/stats-view";
import { openGoalEditor } from "./components/goals/GoalsEditorModal";
import { todayIso } from "./utils/date";
import type { JournalSettings } from "./types";
import { resolveLocale, setLocale, t } from "./i18n";

/** moment's locale mirrors the app interface language and is available
 * in every app version the manifest allows (getLanguage is 1.8.7+,
 * moment.locale() works everywhere). */
function detectedAppLanguage(): string {
  return moment.locale() || "en";
}

/** Tab/view types the plugin owns — remounted on a language switch so
 * their titles come back in the new language. */
const OWNED_VIEW_TYPES = [
  DASHBOARD_VIEW_ID,
  DAY_VIEW_ID,
  GALLERY_VIEW_ID,
  GOALS_VIEW_ID,
  GOAL_DETAIL_VIEW_ID,
  STATS_VIEW_ID,
];

export default class Markdaily extends Plugin {
  store!: AppStore;
  navigator!: PluginNavigator;
  private settingTab: JournalSettingTab | null = null;
  private ribbonEl: HTMLElement | null = null;

  override async onload(): Promise<void> {
    const rawSettings: unknown = await this.loadData();
    const settings = validateSettings(rawSettings);

    await this.saveData(settings);

    setLocale(resolveLocale(settings.language, detectedAppLanguage()));

    this.store = new AppStore({
      app: this.app,
      rawSettings: settings,
      persistSettings: async (next) => {
        await this.saveData(next);
      },
      registerEvent: (ref) => this.registerEvent(ref),
      onUiPreferenceChange: (next) => this.onUiPreferenceChange(next),
    });
    this.navigator = new PluginNavigator(this.app, this.store);
    this.store.navigator = this.navigator;

    this.registerViews();

    this.ribbonEl = this.addRibbonIcon(DJP_ICON, t("main.ribbon"), () => {
      void this.navigator.open({ screen: "dashboard" });
    });

    this.registerCommands();

    this.settingTab = new JournalSettingTab(this.app, this, this.store);
    this.addSettingTab(this.settingTab);

    // Heavy reads (config files, gallery index) need the vault tree,
    // which is still being built while onload runs — defer to layout
    // ready. onload must stay fast (Obsidian kills slow plugins), so
    // initialize runs fire-and-forget with its own error handling.
    if (this.app.workspace.layoutReady) {
      void this.store.initialize();
    } else {
      this.app.workspace.onLayoutReady(() => {
        void this.store.initialize();
      });
    }
  }

  override onunload(): void {
    void this.store.flushAll().finally(() => this.store.dispose());
  }

  /** Live response to a language switch: re-resolve the locale, re-read
   * command names and ribbon tooltip, rebuild the settings tab and
   * remount open screens so their titles follow. React screens redraw
   * themselves through the settings snapshot. */
  private onUiPreferenceChange(next: JournalSettings): void {
    setLocale(resolveLocale(next.language, detectedAppLanguage()));
    this.refreshChrome();
  }

  private refreshChrome(): void {
    for (const id of [
      "open-dashboard",
      "open-today",
      "open-gallery",
      "open-stats",
      "open-goals",
      "configure-goals",
    ]) {
      this.removeCommand(id);
    }
    this.registerCommands();

    // The ribbon label doubles as the accessible name; Obsidian renders
    // its tooltip from it.
    this.ribbonEl?.setAttribute("aria-label", t("main.ribbon"));

    // Remount owned leaves so their titles come back in the new
    // language, but keep the user's current tab active: remounting
    // everything with active: false stole the focus.
    const mostRecent = this.app.workspace.getMostRecentLeaf();
    for (const type of OWNED_VIEW_TYPES) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) {
        void leaf.setViewState({ type, active: leaf === mostRecent });
      }
    }

    // Settings labels follow the language too; on 1.13.0+ this also
    // re-indexes the declarative settings search.
    this.settingTab?.refresh();
  }

  private registerCommands(): void {
    this.addCommand({
      id: "open-dashboard",
      name: t("commands.openDashboard"),
      callback: () => {
        void this.navigator.open({ screen: "dashboard" });
      },
    });

    this.addCommand({
      id: "open-today",
      name: t("commands.openToday"),
      callback: () => {
        void this.navigator.open({ screen: "day", selectedDate: todayIso() });
      },
    });

    this.addCommand({
      id: "open-gallery",
      name: t("commands.openGallery"),
      callback: () => {
        void this.navigator.open({ screen: "gallery" });
      },
    });

    this.addCommand({
      id: "open-stats",
      name: t("commands.openStats"),
      callback: () => {
        void this.navigator.open({ screen: "stats" });
      },
    });

    this.addCommand({
      id: "open-goals",
      name: t("commands.openGoals"),
      callback: () => {
        void this.navigator.open({ screen: "goals" });
      },
    });

    this.addCommand({
      id: "configure-goals",
      name: t("commands.configureGoals"),
      callback: () => {
        openGoalEditor(this.store);
      },
    });
  }

  private registerViews(): void {
    this.registerView(
      DASHBOARD_VIEW_ID,
      (leaf) => new DashboardView(leaf, this.store),
    );
    this.registerView(DAY_VIEW_ID, (leaf) => new DayView(leaf, this.store));
    this.registerView(GALLERY_VIEW_ID, (leaf) => new GalleryView(leaf, this.store));
    this.registerView(GOALS_VIEW_ID, (leaf) => new GoalsView(leaf, this.store));
    this.registerView(GOAL_DETAIL_VIEW_ID, (leaf) =>
      new GoalDetailView(leaf, this.store),
    );
    this.registerView(STATS_VIEW_ID, (leaf) => new StatsView(leaf, this.store));
  }
}
