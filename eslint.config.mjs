// Official Obsidian plugin guidelines checks — the same rules the community
// directory's automated review runs. Run from the repo root: `npm run lint`.
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  // Build output, dev scripts and non-plugin assets are not plugin source.
  globalIgnores([
    "node_modules",
    "dist",
    "main.js",
    "esbuild.config.mjs",
    "vitest.config.mjs",
    ".zcode",
    "mockups",
  ]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["eslint.config.*", "src/components/day/streak-painter.mjs"],
        },
      },
    },
  },
]);
