// Minimal stand-in for the `obsidian` module used only by Vitest, so pure
// data modules that transitively import it (day-schema → markdown) can be
// unit-tested. Only the symbols imported by those modules are provided.
// parseYaml/stringifyYaml back onto the real `yaml` package with the same
// defaults Obsidian uses (yaml v2, core schema), so frontmatter round-trips
// behave like the app: bare dates stay strings, keys are not re-quoted.
import { parse, stringify } from "yaml";

export function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+/g, "/");
}

export function parseYaml(input: string): unknown {
  return parse(input);
}

export function stringifyYaml(value: unknown): string {
  return stringify(value, {
    nullStr: "",
    lineWidth: 0,
    aliasDuplicateObjects: false,
  });
}

export class Notice {
  constructor(
    public message: string,
    public timeout?: number,
  ) {}
}
