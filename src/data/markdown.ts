import { parseYaml, stringifyYaml } from "obsidian";

export type YamlRecord = Record<string, unknown>;

export interface MarkdownDocument {
  frontmatter: YamlRecord;
  body: string;
  rawFrontmatter: string | null;
  hasFrontmatter: boolean;
  parseError: string | null;
}

function isRecord(value: unknown): value is YamlRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function yamlToText(value: YamlRecord): string {
  if (Object.keys(value).length === 0) {
    return "";
  }

  const raw = stringifyYaml(value);
  if (!raw) {
    return "";
  }

  return raw.endsWith("\n") ? raw : `${raw}\n`;
}

export function parseMarkdownDocument(content: string): MarkdownDocument {
  const normalized = content.replace(/^\uFEFF/, "");

  if (!normalized.startsWith("---")) {
    return {
      frontmatter: {},
      body: normalized,
      rawFrontmatter: null,
      hasFrontmatter: false,
      parseError: null,
    };
  }

  const firstLineEnd = normalized.indexOf("\n");
  if (
    firstLineEnd < 0 ||
    normalized.slice(0, firstLineEnd).trim() !== "---"
  ) {
    return {
      frontmatter: {},
      body: normalized,
      rawFrontmatter: null,
      hasFrontmatter: false,
      parseError: null,
    };
  }

  let cursor = firstLineEnd + 1;
  let closingEnd = -1;
  let candidateRaw = "";
  let parseError: string | null = null;
  let parsed: unknown = null;

  while (cursor <= normalized.length) {
    const lineEnd = normalized.indexOf("\n", cursor);
    const line = normalized.slice(cursor, lineEnd < 0 ? undefined : lineEnd);

    if (/^---\s*$/.test(line) || /^\.\.\.\s*$/.test(line)) {
      candidateRaw = normalized.slice(firstLineEnd + 1, cursor);
      closingEnd = lineEnd < 0 ? normalized.length : lineEnd + 1;

      try {
        parsed = parseYaml(candidateRaw);
        parseError = null;
        break;
      } catch {
        // Continue searching: a YAML block scalar may legitimately contain
        // a line starting with three dashes. The first parseable closing
        // marker is the safest available heuristic in the plugin process hook.
        parseError = "frontmatter-unparsed";
        cursor = lineEnd < 0 ? normalized.length : lineEnd + 1;
        continue;
      }
    }

    if (lineEnd < 0) {
      break;
    }

    cursor = lineEnd + 1;
  }

  if (closingEnd < 0) {
    return {
      frontmatter: {},
      body: normalized,
      rawFrontmatter: null,
      hasFrontmatter: false,
      parseError: null,
    };
  }

  const body = normalized.slice(closingEnd);

  if (parseError || !isRecord(parsed)) {
    return {
      frontmatter: {},
      body,
      rawFrontmatter: candidateRaw,
      hasFrontmatter: true,
      parseError:
        parseError ?? "frontmatter has a non-object YAML shape",
    };
  }

  return {
    frontmatter: parsed,
    body,
    rawFrontmatter: candidateRaw,
    hasFrontmatter: true,
    parseError: null,
  };
}

export function serializeMarkdownDocument(document: MarkdownDocument): string {
  const body = document.body.replace(/^\r?\n/, "");

  if (!document.hasFrontmatter) {
    return body;
  }

  if (document.parseError && document.rawFrontmatter !== null) {
    return `---\n${document.rawFrontmatter}---\n${body}`;
  }

  const yaml = yamlToText(document.frontmatter);
  if (!yaml) {
    return body;
  }

  return `---\n${yaml}---\n${body}`;
}

export function ensureFrontmatterObject(document: MarkdownDocument): YamlRecord {
  if (document.parseError) {
    throw new Error(
      "Заметка содержит некорректный YAML frontmatter. Исправьте его вручную, чтобы плагин мог безопасно обновлять данные.",
    );
  }

  return document.frontmatter;
}

export function cloneRecord(value: YamlRecord): YamlRecord {
  return JSON.parse(JSON.stringify(value)) as YamlRecord;
}
