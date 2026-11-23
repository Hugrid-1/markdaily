import { App } from "obsidian";
import { GOALS_FILE_NAME, SCHEMA_VERSION } from "../constants";
import type { Goal, JournalSettings } from "../types";
import { normalizeGoals } from "../goals/normalize";
import {
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "./markdown";
import { ensureConfigFiles, getConfigFile } from "./config-files";

const GOALS_CONFIG_BODY =
  "# Цели и трекеры\n\nНастройки хранятся во frontmatter этого файла и остаются читаемыми Markdown-документом даже после удаления плагина.\n";

export class GoalsRepository {
  constructor(
    private readonly app: App,
    private readonly getSettings: () => JournalSettings,
  ) {}

  async load(): Promise<Goal[]> {
    await ensureConfigFiles(this.app, this.getSettings);
    const file = getConfigFile(
      this.app,
      this.getSettings,
      GOALS_FILE_NAME,
    );
    const content = await this.app.vault.cachedRead(file);
    const parsed = parseMarkdownDocument(content);

    if (parsed.parseError) {
      throw new Error(
        `Не удалось прочитать ${file.path}: некорректный YAML frontmatter`,
      );
    }

    return normalizeGoals(parsed.frontmatter.djp_goals ?? []);
  }

  async save(goals: Goal[]): Promise<Goal[]> {
    await ensureConfigFiles(this.app, this.getSettings);
    const file = getConfigFile(
      this.app,
      this.getSettings,
      GOALS_FILE_NAME,
    );
    const normalized = normalizeGoals(goals);

    await this.app.vault.process(file, (content) => {
      const parsed = parseMarkdownDocument(content);

      if (parsed.parseError) {
        throw new Error(
          `${file.path} содержит некорректный YAML. Исправьте его вручную перед сохранением.`,
        );
      }

      const frontmatter = { ...parsed.frontmatter };
      frontmatter.djp_version = SCHEMA_VERSION;
      frontmatter.djp_goals = normalized.map((goal) => ({ ...goal }));

      return serializeMarkdownDocument({
        frontmatter,
        body: parsed.body || GOALS_CONFIG_BODY,
        rawFrontmatter: null,
        hasFrontmatter: true,
        parseError: null,
      });
    });

    return normalized;
  }
}
