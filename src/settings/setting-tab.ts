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

export class JournalSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    plugin: Plugin,
    private readonly store: AppStore,
  ) {
    super(app, plugin);
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("djp-settings");

    new Setting(containerEl)
      .setName("Папка дневника")
      .setDesc(
        "Заметки создаются как Journal/YYYY/MM/YYYY-MM-DD.md. Смена пути не переносит старые файлы автоматически.",
      )
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.journalFolder)
          .setValue(this.store.getSnapshot().settings.journalFolder)
          .onChange(async (value) => {
            try {
              const next = validateSettings({
                ...this.store.getSnapshot().settings,
                journalFolder: value,
              });

              if (next.journalFolder !== value.trim()) {
                new Notice("Путь нормализован автоматически", 4_000);
              }

              await this.store.saveSettings({ journalFolder: value });
            } catch (error) {
              new Notice(errorMessage(error), 8_000);
            }
          }),
      );

    new Setting(containerEl)
      .setName("Папка вложений")
      .setDesc(
        "Фото и аудио копируются в attachments/YYYY/MM/. Старые ссылки при смене имени не переписываются.",
      )
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.attachmentsFolder)
          .setValue(this.store.getSnapshot().settings.attachmentsFolder)
          .onChange(async (value) => {
            try {
              await this.store.saveSettings({ attachmentsFolder: value });
            } catch (error) {
              new Notice(errorMessage(error), 8_000);
            }
          }),
      );

    new Setting(containerEl)
      .setName("Акцентный цвет")
      .setDesc("Используется интерфейсом плагина и темами Obsidian.")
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
      .setName("Виброотклик")
      .setDesc("Быстрое заполнение целей, если платформа поддерживает вибрацию.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.store.getSnapshot().settings.hapticsEnabled)
          .onChange(async (value) => {
            await this.store.saveSettings({ hapticsEnabled: value });
          }),
      );

    new Setting(containerEl)
      .setName("Меньше движения")
      .setDesc("Отключает декоративные переходы для слабой чувствительности к движению.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.store.getSnapshot().settings.reduceMotion)
          .onChange(async (value) => {
            await this.store.saveSettings({ reduceMotion: value });
          }),
      );

    new Setting(containerEl)
      .setName("Скрывать выполненные цели")
      .setDesc("В редактируемом дне выполненные цели не показываются. Закрытый день всегда показывает весь список.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.store.getSnapshot().settings.hideCompletedGoals)
          .onChange(async (value) => {
            await this.store.saveSettings({ hideCompletedGoals: value });
          }),
      );

    new Setting(containerEl)
      .setName("Обновить конфигурацию")
      .setDesc("Перечитать goals.md и stats.md после ручной правки.")
      .addButton((button) =>
        button
          .setButtonText("Перезагрузить")
          .onClick(async () => {
            try {
              await Promise.all([
                this.store.reloadGoals(),
                this.store.reloadStats(),
                this.store.refreshGalleryIndex(),
              ]);

              new Notice("Конфигурация обновлена", 3_000);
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
        new Notice(`Файл не найден: ${path}`);
        return;
      }

      const leaf = this.app.workspace.getLeaf(true);
      await leaf.openFile(file);
    };

    new Setting(containerEl)
      .setName("Открыть goals.md")
      .setDesc("Настройки целей и трекеров в читаемом frontmatter.")
      .addButton((button) =>
        button
          .setButtonText("Открыть")
          .onClick(async () => {
            await openFile(GOALS_FILE_NAME);
          }),
      );

    new Setting(containerEl)
      .setName("Открыть stats.md")
      .setDesc("Описания графиков и сохранённая раскладка дашборда.")
      .addButton((button) =>
        button
          .setButtonText("Открыть")
          .onClick(async () => {
            await openFile(STATS_FILE_NAME);
          }),
      );
  }
}
