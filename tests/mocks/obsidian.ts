// Minimal stand-in for the `obsidian` module used only by Vitest, so pure
// data modules that transitively import it (day-schema → markdown) can be
// unit-tested. Only the symbols imported by those modules are provided.

export function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+/g, "/");
}

export function parseYaml(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

export function stringifyYaml(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export class Notice {
  constructor(
    public message: string,
    public timeout?: number,
  ) {}
}
