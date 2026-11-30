import {
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  normalizePath,
} from "obsidian";
import type { App } from "obsidian";
import type { AppStore } from "../data/store";
import {
  DEFAULT_SETTINGS,
  GOALS_FILE_NAME,
  STATS_FILE_NAME,
} from "../constants";
import { validateSettings } from "../settings/settings-utils";
import { goalsConfigPath } from "../utils/paths";
import { errorMessage } from "../utils/errors";
import { t } from "../i18n";

export class JournalSettingTab extends PluginSettingTab {
  private pendingSaves = new Map<
    string,
    { timer: number; run: () => Promise<void> }
  >();

  constructor(
    app: App,
    plugin: Plugin,
    private readonly store: AppStore,
  ) {
    super(app, plugin);
  }

  /** Text inputs persist after a short pause instead of on every
   * keystroke — folder changes otherwise create a directory tree for
   * each typed prefix. */
  private queueSave(key: string, run: () => Promise<void>): void {
    const pending = this.pendingSaves.get(key);
    if (pending !== undefined) {
      window.clearTimeout(pending.timer);
    }
    const timer = window.setTimeout(() => {
      this.pendingSaves.delete(key);
      void run().catch((error) => {
        new Notice(errorMessage(error), 8_000);
      });
    }, 600);
    this.pendingSaves.set(key, { timer, run });
  }

  private flushSave(key: string): void {
    const pending = this.pendingSaves.get(key);
    if (pending === undefined) {
      return;
    }
    window.clearTimeout(pending.timer);
    this.pendingSaves.delete(key);
    void pending.run().catch((error) => {
      new Notice(errorMessage(error), 8_000);
    });
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("djp-settings");

    new Setting(containerEl)
      .setName(t("settings.language.name"))
      .setDesc(t("settings.language.desc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("auto", t("settings.language.auto"))
          .addOption("ru", "Русский")
          .addOption("en", "English")
          .setValue(this.store.getSnapshot().settings.language)
          .onChange(async (value) => {
            await this.store.saveUiPreferences({
              language: value as "auto" | "ru" | "en",
            });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.journalFolder.name"))
      .setDesc(t("settings.journalFolder.desc"))
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.journalFolder)
          .setValue(this.store.getSnapshot().settings.journalFolder)
          .onChange((value) => {
            this.queueSave("journalFolder", async () => {
              try {
                const next = validateSettings({
                  ...this.store.getSnapshot().settings,
                  journalFolder: value,
                });

                if (next.journalFolder !== value.trim()) {
                  new Notice(t("settings.pathNormalized"), 4_000);
                }

                await this.store.saveSettings({ journalFolder: value });
              } catch (error) {
                new Notice(errorMessage(error), 8_000);
              }
            });
          })
          .then((component) => {
            component.inputEl?.addEventListener("blur", () => {
              this.flushSave("journalFolder");
            });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.attachmentsFolder.name"))
      .setDesc(t("settings.attachmentsFolder.desc"))
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.attachmentsFolder)
          .setValue(this.store.getSnapshot().settings.attachmentsFolder)
          .onChange((value) => {
            this.queueSave("attachmentsFolder", async () => {
              try {
                await this.store.saveSettings({ attachmentsFolder: value });
              } catch (error) {
                new Notice(errorMessage(error), 8_000);
              }
            });
          })
          .then((component) => {
            component.inputEl?.addEventListener("blur", () => {
              this.flushSave("attachmentsFolder");
            });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.dayTemplate.name"))
      .setDesc(t("settings.dayTemplate.desc"))
      .addText((text) =>
        text
          .setPlaceholder(t("settings.dayTemplate.placeholder"))
          .setValue(this.store.getSnapshot().settings.dayTemplate)
          .onChange((value) => {
            this.queueSave("dayTemplate", async () => {
              await this.store.saveSettings({ dayTemplate: value });
            });
          })
          .then((component) => {
            component.inputEl?.addEventListener("blur", () => {
              this.flushSave("dayTemplate");
            });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.readableNotes.name"))
      .setDesc(t("settings.readableNotes.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.store.getSnapshot().settings.readableNotes)
          .onChange(async (value) => {
            await this.store.saveSettings({ readableNotes: value });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.accentColor.name"))
      .setDesc(t("settings.accentColor.desc"))
      .addColorPicker((color) =>
        color
          .setValue(this.store.getSnapshot().settings.accentColor)
          .onChange(async (value) => {
            try {
              await this.store.saveSettings({ accentColor: value });
            } catch (error) {
              new Notice(errorMessage(error), 6_000);
            }
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.haptics.name"))
      .setDesc(t("settings.haptics.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.store.getSnapshot().settings.hapticsEnabled)
          .onChange(async (value) => {
            await this.store.saveSettings({ hapticsEnabled: value });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.reduceMotion.name"))
      .setDesc(t("settings.reduceMotion.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.store.getSnapshot().settings.reduceMotion)
          .onChange(async (value) => {
            await this.store.saveSettings({ reduceMotion: value });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.hideCompleted.name"))
      .setDesc(t("settings.hideCompleted.desc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.store.getSnapshot().settings.hideCompletedGoals)
          .onChange(async (value) => {
            await this.store.saveSettings({ hideCompletedGoals: value });
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.reloadConfig.name"))
      .setDesc(t("settings.reloadConfig.desc"))
      .addButton((button) =>
        button
          .setButtonText(t("settings.reloadConfig.button"))
          .onClick(async () => {
            try {
              await Promise.all([
                this.store.reloadGoals(),
                this.store.reloadStats(),
                this.store.refreshGalleryIndex(),
              ]);

              new Notice(t("settings.configUpdated"), 3_000);
            } catch (error) {
              new Notice(errorMessage(error), 8_000);
            }
          }),
      );

    const openFile = async (fileName: string): Promise<void> => {
      const path = normalizePath(
        goalsConfigPath(this.store.getSnapshot().settings, fileName),
      );
      const file = this.app.vault.getAbstractFileByPath(path);

      if (!(file instanceof TFile)) {
        new Notice(t("settings.fileNotFound", { path }));
        return;
      }

      const leaf = this.app.workspace.getLeaf(true);
      await leaf.openFile(file);
    };

    new Setting(containerEl)
      .setName(t("settings.openGoals.name"))
      .setDesc(t("settings.openGoals.desc"))
      .addButton((button) =>
        button
          .setButtonText(t("settings.open.button"))
          .onClick(async () => {
            await openFile(GOALS_FILE_NAME);
          }),
      );

    new Setting(containerEl)
      .setName(t("settings.openStats.name"))
      .setDesc(t("settings.openStats.desc"))
      .addButton((button) =>
        button
          .setButtonText(t("settings.open.button"))
          .onClick(async () => {
            await openFile(STATS_FILE_NAME);
          }),
      );
  }
}
