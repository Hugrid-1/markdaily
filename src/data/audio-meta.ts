// Pure normalization for audio metadata (title/tags). No obsidian imports
// so the functions stay unit-testable in isolation.

export const AUDIO_TITLE_MAX_LENGTH = 80;
export const AUDIO_TAGS_LIMIT = 12;
export const AUDIO_TAG_MAX_LENGTH = 32;

export function normalizeAudioTitle(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw
    .trim()
    .slice(0, AUDIO_TITLE_MAX_LENGTH)
    .trimEnd();

  return trimmed || null;
}

export function normalizeAudioTag(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const tag = raw
    .trim()
    .replace(/^#+/, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, AUDIO_TAG_MAX_LENGTH)
    .replace(/-+$/u, "")
    .trim();

  return tag || null;
}

export function normalizeAudioTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of raw) {
    const tag = normalizeAudioTag(item);
    if (!tag) {
      continue;
    }

    const key = tag.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(tag);

    if (result.length >= AUDIO_TAGS_LIMIT) {
      break;
    }
  }

  return result;
}
