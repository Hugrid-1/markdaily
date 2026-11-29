const CODE_BLOCK_PATTERN = /```[\s\S]*?```|~~~[\s\S]*?~~~/g;
const INLINE_CODE_PATTERN = /`([^`]*)`/g;
const IMAGE_PATTERN = /!?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]|!\[([^\]]*)\]\([^)]*\)/g;
const LINK_PATTERN = /\[([^\]]+)\]\([^)]*\)/g;
const MARKDOWN_PATTERN =
  /^(?:>\s?|[-+*]\s+|\d+\.\s+|#{1,6}\s+|[^|]+\|\s*:?-{3,}:?\s*\||^\|\s*$)/;

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function stripMarkdown(body: string): string {
  const withoutCode = body
    .replace(CODE_BLOCK_PATTERN, " ")
    .replace(INLINE_CODE_PATTERN, "$1")
    .replace(IMAGE_PATTERN, " ")
    .replace(LINK_PATTERN, "$1")
    .replace(/^\s*---\s*$/gmu, " ")
    .replace(/^\s*===+\s*$/gmu, " ")
    .replace(/[*_~`]+/g, "")
    .replace(/^>\s?/gmu, "");

  const lines = withoutCode
    .split(/\r?\n/)
    .map((line) => line.replace(MARKDOWN_PATTERN, "").trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !/^\|?[\s:.-]*\|?$/.test(line) &&
        !/^\[[ !xX]?\]$/.test(line),
    );

  return collapse(lines.join(" "));
}

/** The excerpt and the 10-word preview share one stripMarkdown pass. */
export function bodyCardFields(
  body: string,
  maxLength = 180,
  previewWords = 10,
): { excerpt: string; preview: string } {
  const plain = stripMarkdown(body);
  return {
    excerpt: truncateWords(plain, maxLength, "…"),
    preview: firstWordsOf(plain, previewWords),
  };
}

function truncateWords(plain: string, maxLength: number, suffix: string): string {
  if (plain.length <= maxLength) {
    return plain;
  }

  const truncated = plain.slice(0, maxLength);
  const lastSpace = truncated.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? truncated.slice(0, lastSpace) : truncated).trimEnd()}${suffix}`;
}

function firstWordsOf(plain: string, count: number): string {
  const words = plain.split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return "";
  }

  if (words.length <= count) {
    return words.join(" ");
  }

  return `${words.slice(0, count).join(" ")}…`;
}

export function excerptFromBody(
  body: string,
  maxLength = 180,
): string {
  const plain = stripMarkdown(body);

  if (plain.length <= maxLength) {
    return plain;
  }

  const truncated = plain.slice(0, maxLength);
  const lastSpace = truncated.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? truncated.slice(0, lastSpace) : truncated).trimEnd()}…`;
}

export function containsSearch(text: string, query: string): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) {
    return true;
  }

  return stripMarkdown(text)
    .toLocaleLowerCase()
    .includes(normalizedQuery);
}

export function firstWords(body: string, count = 10): string {
  const words = stripMarkdown(body).split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return "";
  }

  if (words.length <= count) {
    return words.join(" ");
  }

  return `${words.slice(0, count).join(" ")}…`;
}
