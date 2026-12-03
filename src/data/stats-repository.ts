import { App } from "obsidian";
import { SCHEMA_VERSION, STATS_FILE_NAME } from "../constants";
import type { Chart, ChartLayout, JournalSettings } from "../types";
import {
  normalizeCharts,
  normalizeLayouts,
  sortAndRenumberStats,
} from "../stats/normalize";
import {
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "./markdown";
import { ensureConfigFiles, getConfigFile, statsConfigBody } from "./config-files";

import { t } from "../i18n";
export interface StatsFileContents {
  charts: Chart[];
  layouts: ChartLayout[];
}

export class StatsRepository {
  constructor(
    private readonly app: App,
    private readonly getSettings: () => JournalSettings,
  ) {}

  async load(): Promise<StatsFileContents> {
    await ensureConfigFiles(this.app, this.getSettings);
    const file = await getConfigFile(
      this.app,
      this.getSettings,
      STATS_FILE_NAME,
    );
    const content = await this.app.vault.cachedRead(file);
    const parsed = parseMarkdownDocument(content);

    if (parsed.parseError) {
      throw new Error(
        t("config.readFailed", { path: file.path }),
      );
    }

    const charts = normalizeCharts(parsed.frontmatter.djp_charts ?? []);
    const layouts = normalizeLayouts(parsed.frontmatter.djp_layout ?? [], charts);
    return sortAndRenumberStats(charts, layouts);
  }

  async save(
    charts: Chart[],
    layouts: ChartLayout[],
  ): Promise<StatsFileContents> {
    await ensureConfigFiles(this.app, this.getSettings);
    const file = await getConfigFile(
      this.app,
      this.getSettings,
      STATS_FILE_NAME,
    );
    const normalizedCharts = normalizeCharts(charts);
    const rawLayouts = normalizeLayouts(layouts, normalizedCharts);
    const normalized = sortAndRenumberStats(normalizedCharts, rawLayouts);

    await this.app.vault.process(file, (content) => {
      const parsed = parseMarkdownDocument(content);

      if (parsed.parseError) {
        throw new Error(
          t("config.badYamlManual", { path: file.path }),
        );
      }

      const frontmatter = { ...parsed.frontmatter };
      frontmatter.djp_version = SCHEMA_VERSION;
      // See GoalsRepository.save: a real save clears the template marker.
      delete frontmatter.djp_template;
      frontmatter.djp_charts = normalized.charts.map((chart) => ({ ...chart }));
      frontmatter.djp_layout = normalized.layouts.map((layout) => ({
        chartId: layout.chartId,
        desktop: { ...layout.desktop },
        mobileOrder: layout.mobileOrder,
      }));

      return serializeMarkdownDocument({
        frontmatter,
        body: parsed.body || statsConfigBody(),
        rawFrontmatter: parsed.rawFrontmatter,
        hasFrontmatter: true,
        parseError: null,
      });
    });

    return normalized;
  }
}
