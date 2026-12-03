import { parseYaml, stringifyYaml } from "obsidian";

import { t } from "../i18n";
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

/** Canonical form for the patch verification below: key order must not
 * matter, nesting must match exactly. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(",")}]`;
  }
  if (isRecord(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function scalarToInlineYaml(value: unknown): string | null {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    const raw = stringifyYaml(value).replace(/\n+$/, "");
    // Multi-line strings would need block scalars — let the block path
    // (or the fallback) handle them.
    return raw.includes("\n") ? null : raw;
  }
  return null;
}

/** Ranges of top-level keys in a raw frontmatter block: `key:` at column
 * zero starts a block that runs until the next top-level key or the next
 * free-standing comment line — a comment between keys belongs to no key
 * and must survive plugin-key rewrites. */
function topLevelKeyRanges(raw: string): Array<{
  key: string;
  start: number;
  end: number;
}> {
  const lines = raw.split("\n");
  const ranges: Array<{ key: string; start: number; end: number }> = [];
  let currentKey: string | null = null;
  let start = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const match = /^([^:\s#][^:]*):(?:\s|$)/.exec(line);
    if (match) {
      if (currentKey !== null) {
        ranges.push({ key: currentKey, start, end: index });
      }
      currentKey = match[1] ?? "";
      start = index;
      continue;
    }
    if (currentKey !== null && /^#/.test(line)) {
      // A comment line ends the current key block; the comment itself
      // stays a free-standing line.
      ranges.push({ key: currentKey, start, end: index });
      currentKey = null;
    }
  }

  if (currentKey !== null) {
    ranges.push({ key: currentKey, start, end: lines.length });
  }

  return ranges;
}

function serializeKeyBlock(key: string, value: unknown): string[] | null {
  const inline = scalarToInlineYaml(value);
  if (inline !== null) {
    return [`${key}: ${inline}`];
  }

  const block = stringifyYaml({ [key]: value }).replace(/\n+$/, "");
  if (!block || block.includes("\n\n") || !block.startsWith(`${key}:`)) {
    return null;
  }
  return block.split("\n");
}

/**
 * Rewrite only the plugin-owned top-level keys (`djp_*`) in the raw
 * frontmatter text, leaving user keys, comments and formatting
 * byte-identical. Returns null when the result cannot be proven equal to
 * `frontmatter` — the caller then falls back to a full re-serialization
 * (comments lost, same as before this function existed).
 */
export function patchRawFrontmatter(
  raw: string,
  frontmatter: YamlRecord,
): string | null {
  try {
    const lines = raw.split("\n");
    const ranges = topLevelKeyRanges(raw);
    const startsAt = new Map<number, { key: string; start: number; end: number }>();
    for (const range of ranges) {
      if (!startsAt.has(range.start)) {
        startsAt.set(range.start, {
          key: range.key,
          start: range.start,
          end: range.end,
        });
      }
    }

    const handled = new Set<string>();
    const output: string[] = [];
    let index = 0;

    while (index < lines.length) {
      const range = startsAt.get(index);
      if (range) {
        const { key, start, end } = range;
        index = end;
        if (!key.startsWith("djp_")) {
          // User key block (including its comments and nested lines):
          // keep it byte-identical.
          output.push(...lines.slice(start, end));
          continue;
        }
        // Plugin key: replaced from the authoritative frontmatter object.
        handled.add(key);
        if (!(key in frontmatter)) {
          continue;
        }
        const blockLines = serializeKeyBlock(key, frontmatter[key]);
        if (blockLines === null) {
          return null;
        }
        output.push(...blockLines);
        continue;
      }
      // Free-standing line (comment, blank) between keys: keep it.
      output.push(lines[index] ?? "");
      index += 1;
    }

    // New plugin keys not present in the raw text go to the end.
    const additions: string[] = [];
    for (const key of Object.keys(frontmatter)) {
      if (!key.startsWith("djp_") || handled.has(key)) {
        continue;
      }
      const blockLines = serializeKeyBlock(key, frontmatter[key]);
      if (blockLines === null) {
        return null;
      }
      additions.push(...blockLines);
    }
    output.push(...additions);

    const patched = output.join("\n");
    const reparsed: unknown = parseYaml(patched);
    if (
      !isRecord(reparsed) ||
      canonical(reparsed) !== canonical(frontmatter)
    ) {
      return null;
    }

    // The closing --- marker is appended by the caller; without the
    // trailing newline it would glue to the last frontmatter line and
    // corrupt the block.
    return patched.endsWith("\n") ? patched : `${patched}\n`;
  } catch {
    return null;
  }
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

  // A cleanly parsed raw block lets the plugin touch only its own keys
  // and keep user comments and formatting byte-identical.
  if (!document.parseError && document.rawFrontmatter !== null) {
    const patched = patchRawFrontmatter(
      document.rawFrontmatter,
      document.frontmatter,
    );
    if (patched !== null) {
      return `---\n${patched}---\n${body}`;
    }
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
      t("markdown.badYaml"),
    );
  }

  return document.frontmatter;
}

export function cloneRecord(value: YamlRecord): YamlRecord {
  return JSON.parse(JSON.stringify(value)) as YamlRecord;
}
