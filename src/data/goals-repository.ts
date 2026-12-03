import { App } from "obsidian";
import { GOALS_FILE_NAME, SCHEMA_VERSION } from "../constants";
import type { Goal, JournalSettings } from "../types";
import { normalizeGoals } from "../goals/normalize";
import {
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "./markdown";
import { ensureConfigFiles, getConfigFile, goalsConfigBody } from "./config-files";

import { t } from "../i18n";
export class GoalsRepository {
  constructor(
    private readonly app: App,
    private readonly getSettings: () => JournalSettings,
  ) {}

  async load(): Promise<Goal[]> {
    await ensureConfigFiles(this.app, this.getSettings);
    const file = await getConfigFile(
      this.app,
      this.getSettings,
      GOALS_FILE_NAME,
    );
    const content = await this.app.vault.cachedRead(file);
    const parsed = parseMarkdownDocument(content);

    if (parsed.parseError) {
      throw new Error(
        t("config.readFailed", { path: file.path }),
      );
    }

    return normalizeGoals(parsed.frontmatter.djp_goals ?? []);
  }

  async save(goals: Goal[]): Promise<Goal[]> {
    await ensureConfigFiles(this.app, this.getSettings);
    const file = await getConfigFile(
      this.app,
      this.getSettings,
      GOALS_FILE_NAME,
    );
    const normalized = normalizeGoals(goals);

    await this.app.vault.process(file, (content) => {
      const parsed = parseMarkdownDocument(content);

      if (parsed.parseError) {
        throw new Error(
          t("config.badYamlManual", { path: file.path }),
        );
      }

      const frontmatter = { ...parsed.frontmatter };
      frontmatter.djp_version = SCHEMA_VERSION;
      // A real save means the config is no longer a pristine template:
      // an intentionally emptied config must never be "healed" from the
      // legacy copy afterwards.
      delete frontmatter.djp_template;
      frontmatter.djp_goals = normalized.map((goal) => ({ ...goal }));

      return serializeMarkdownDocument({
        frontmatter,
        body: parsed.body || goalsConfigBody(),
        rawFrontmatter: parsed.rawFrontmatter,
        hasFrontmatter: true,
        parseError: null,
      });
    });

    return normalized;
  }
}
