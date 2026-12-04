import {
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  normalizePath,
} from "obsidian";
import type {
  App,
  SettingDefinitionItem,
  SettingGroup,
} from "obsidian";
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

/** One row of the settings catalog: both renderers consume it —
 * Obsidian 1.13+ renders it declaratively (and feeds the settings
 * search) through getSettingDefinitions, older versions walk the same
 * rows from display(). Name/desc resolve at call time, so a language
 * switch is reflected on the next render. */
interface SettingRow {
  name: string;
  desc: string;
  render: (setting: Setting, group: SettingGroup) => void;
}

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

  private settingsCatalog(): SettingRow[] {
    const settings = this.store.getSnapshot().settings;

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

    return [
      {
        name: t("settings.language.name"),
        desc: t("settings.language.desc"),
        render: (setting) => {
          setting.addDropdown((dropdown) =>
            dropdown
              .addOption("auto", t("settings.language.auto"))
              .addOption("ru", "Русский")
              .addOption("en", "English")
              .setValue(settings.language)
              .onChange(async (value) => {
                await this.store.saveUiPreferences({
                  language: value as "auto" | "ru" | "en",
                });
              }),
          );
        },
      },
      {
        name: t("settings.timeFormat.name"),
        desc: t("settings.timeFormat.desc"),
        render: (setting) => {
          setting.addDropdown((dropdown) =>
            dropdown
              .addOption("24h", t("settings.timeFormat.24h"))
              .addOption("12h", t("settings.timeFormat.12h"))
              .setValue(settings.timeFormat)
              .onChange(async (value) => {
                try {
                  await this.store.saveUiPreferences({
                    timeFormat: value === "12h" ? "12h" : "24h",
                  });
                } catch (error) {
                  new Notice(errorMessage(error), 8_000);
                }
              }),
          );
        },
      },
      {
        name: t("settings.journalFolder.name"),
        desc: t("settings.journalFolder.desc"),
        render: (setting) => {
          setting.addText((text) =>
            text
              .setPlaceholder(DEFAULT_SETTINGS.journalFolder)
              .setValue(settings.journalFolder)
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
        },
      },
      {
        name: t("settings.attachmentsFolder.name"),
        desc: t("settings.attachmentsFolder.desc"),
        render: (setting) => {
          setting.addText((text) =>
            text
              .setPlaceholder(DEFAULT_SETTINGS.attachmentsFolder)
              .setValue(settings.attachmentsFolder)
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
        },
      },
      {
        name: t("settings.dayTemplate.name"),
        desc: t("settings.dayTemplate.desc"),
        render: (setting) => {
          setting.addText((text) =>
            text
              .setPlaceholder(t("settings.dayTemplate.placeholder"))
              .setValue(settings.dayTemplate)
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
        },
      },
      {
        name: t("settings.readableNotes.name"),
        desc: t("settings.readableNotes.desc"),
        render: (setting) => {
          setting.addToggle((toggle) =>
            toggle.setValue(settings.readableNotes).onChange(async (value) => {
              await this.store.saveSettings({ readableNotes: value });
            }),
          );
        },
      },
      {
        name: t("settings.accentColor.name"),
        desc: t("settings.accentColor.desc"),
        render: (setting) => {
          setting.addColorPicker((color) =>
            color
              .setValue(settings.accentColor)
              .onChange(async (value) => {
                try {
                  await this.store.saveSettings({ accentColor: value });
                } catch (error) {
                  new Notice(errorMessage(error), 6_000);
                }
              }),
          );
        },
      },
      {
        name: t("settings.haptics.name"),
        desc: t("settings.haptics.desc"),
        render: (setting) => {
          setting.addToggle((toggle) =>
            toggle
              .setValue(settings.hapticsEnabled)
              .onChange(async (value) => {
                await this.store.saveSettings({ hapticsEnabled: value });
              }),
          );
        },
      },
      {
        name: t("settings.reduceMotion.name"),
        desc: t("settings.reduceMotion.desc"),
        render: (setting) => {
          setting.addToggle((toggle) =>
            toggle.setValue(settings.reduceMotion).onChange(async (value) => {
              await this.store.saveSettings({ reduceMotion: value });
            }),
          );
        },
      },
      {
        name: t("settings.hideCompleted.name"),
        desc: t("settings.hideCompleted.desc"),
        render: (setting) => {
          setting.addToggle((toggle) =>
            toggle
              .setValue(settings.hideCompletedGoals)
              .onChange(async (value) => {
                await this.store.saveSettings({ hideCompletedGoals: value });
              }),
          );
        },
      },
      {
        name: t("settings.reloadConfig.name"),
        desc: t("settings.reloadConfig.desc"),
        render: (setting) => {
          setting.addButton((button) =>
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
        },
      },
      {
        name: t("settings.openGoals.name"),
        desc: t("settings.openGoals.desc"),
        render: (setting) => {
          setting.addButton((button) =>
            button
              .setButtonText(t("settings.open.button"))
              .onClick(async () => {
                await openFile(GOALS_FILE_NAME);
              }),
          );
        },
      },
      {
        name: t("settings.openStats.name"),
        desc: t("settings.openStats.desc"),
        render: (setting) => {
          setting.addButton((button) =>
            button
              .setButtonText(t("settings.open.button"))
              .onClick(async () => {
                await openFile(STATS_FILE_NAME);
              }),
          );
        },
      },
    ];
  }

  /** Declarative settings (1.13.0+): Obsidian renders from this catalog
   * and includes every row in the settings search. The group class keeps
   * the `.djp-settings` styling that display() applies on older apps. */
  override getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      {
        type: "group",
        cls: "djp-settings",
        items: this.settingsCatalog(),
      },
    ];
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("djp-settings");

    // Legacy renderer (<1.13.0): walk the same catalog imperatively.
    // The group stub satisfies the render signature; rows never touch it.
    const group = { listEl: containerEl } as SettingGroup;
    for (const row of this.settingsCatalog()) {
      row.render(new Setting(containerEl), group);
    }
  }

  /** Re-render and (on 1.13.0+) re-index the settings search after a
   * language switch. `update()` exists only on 1.13.0+; older apps
   * re-run display(). */
  refresh(): void {
    const withUpdate = this as unknown as { update?: () => void };
    if (typeof withUpdate.update === "function") {
      withUpdate.update();
      return;
    }
    this.display();
  }
}
