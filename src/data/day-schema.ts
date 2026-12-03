import { SCHEMA_VERSION } from "../constants";
import type { AudioEntry, DayData, GoalValue, GoalValues } from "../types";
import { isValidGoalId } from "../utils/id";
import { isFiniteNumber } from "../utils/numbers";
import { normalizeWikiLink } from "../utils/wiki";
import {
  normalizeAudioTags,
  normalizeAudioTitle,
} from "./audio-meta";
import { READABLE_FLAG } from "./day-body";
import {
  ensureFrontmatterObject,
  serializeMarkdownDocument,
} from "./markdown";
import type { MarkdownDocument, YamlRecord } from "./markdown";

function isRecord(value: unknown): value is YamlRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value: unknown, fallback = ""): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return fallback;
}

function normalizeGoalValue(value: unknown): GoalValue | null {
  if (typeof value === "boolean") {
    return value;
  }

  if (isFiniteNumber(value)) {
    return value;
  }

  if (typeof value === "string") {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  return null;
}

export function normalizeGoalValues(raw: unknown): GoalValues {
  if (!isRecord(raw)) {
    return {};
  }

  const values: GoalValues = {};

  for (const [key, value] of Object.entries(raw)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      continue;
    }

    if (!isValidGoalId(key)) {
      continue;
    }

    const normalized = normalizeGoalValue(value);
    if (normalized !== null) {
      values[key] = normalized;
    }
  }

  return values;
}

export function normalizePhotos(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const result: string[] = [];
  for (const value of raw) {
    const link = normalizeWikiLink(value);
    if (link && !result.includes(link)) {
      result.push(link);
    }
  }

  return result;
}

export function normalizeAudioEntries(raw: unknown): AudioEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const result: AudioEntry[] = [];

  for (const value of raw) {
    if (typeof value === "string") {
      const link = normalizeWikiLink(value);
      if (link) {
        result.push({
          link,
          duration: null,
          createdAt: "",
          title: null,
          tags: [],
        });
      }
      continue;
    }

    if (!isRecord(value)) {
      continue;
    }

    const link = normalizeWikiLink(value.link ?? value.path ?? value.file);
    if (!link) {
      continue;
    }

    const duration = isFiniteNumber(value.duration)
      ? Math.max(0, Math.round(value.duration))
      : null;

    result.push({
      link,
      duration,
      createdAt: asText(value.createdAt ?? value.created),
      title: normalizeAudioTitle(value.title),
      tags: normalizeAudioTags(value.tags),
    });
  }

  return result;
}

/** Maximum length of the «Главный момент дня» text. */
export const HIGHLIGHT_MAX_LENGTH = 240;

/** Normalize the highlight: trim, cap length, empty → null. */
export function normalizeHighlight(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim().slice(0, HIGHLIGHT_MAX_LENGTH);
  return trimmed.length > 0 ? trimmed : null;
}

/** Normalize the «Не сегодня» skip list: valid goal ids, deduped. */
export function normalizeSkips(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      continue;
    }
    const id = item.trim().slice(0, 64);
    if (id && isValidGoalId(id) && !result.includes(id)) {
      result.push(id);
    }
    if (result.length >= 100) {
      break;
    }
  }
  return result;
}

export function dayFromFrontmatter(
  date: string,
  frontmatter: YamlRecord,
  body: string,
): DayData {
  const mediaValue = frontmatter.djp_media ?? frontmatter.djp_attachments;
  const media = isRecord(mediaValue) ? mediaValue : {};
  const meta = isRecord(frontmatter.djp_meta) ? frontmatter.djp_meta : {};
  const goals = normalizeGoalValues(frontmatter.djp_goals);

  return {
    date,
    body,
    goals,
    photos: normalizePhotos(
      media.photos ?? media.images ?? frontmatter.djp_photos,
    ),
    audio: normalizeAudioEntries(
      media.audio ?? media.voice ?? frontmatter.djp_audio,
    ),
    closedAt: asText(meta.closedAt, "") || null,
    mood: scaleValue(goals.djp_mood),
    energy: scaleValue(goals.djp_energy),
    // Days written before this field get null — additive, no migration.
    highlight: normalizeHighlight(meta.highlight),
    // Days written before skips get an empty list — additive.
    skips: normalizeSkips(meta.skips),
    createdAt: asText(meta.createdAt ?? meta.created, new Date().toISOString()),
    updatedAt: asText(meta.updatedAt ?? meta.updated, new Date().toISOString()),
  };
}

function scaleValue(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= 5 ? rounded : null;
}

/** Mood/energy mirror the system goal values; re-derive them whenever
 * the goals map is mutated so compose sees the current wellbeing. */
export function refreshDerivedDayFields(day: DayData): void {
  day.mood = scaleValue(day.goals.djp_mood);
  day.energy = scaleValue(day.goals.djp_energy);
}

export function emptyDay(date: string): DayData {
  const timestamp = new Date().toISOString();
  return {
    date,
    body: "",
    goals: {},
    photos: [],
    audio: [],
    closedAt: null,
    mood: null,
    energy: null,
    highlight: null,
    skips: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function cloneAudioEntry(entry: AudioEntry): AudioEntry {
  return { ...entry, tags: [...entry.tags] };
}

export function cloneDay(day: DayData): DayData {
  return {
    date: day.date,
    body: day.body,
    goals: { ...day.goals },
    photos: [...day.photos],
    audio: day.audio.map(cloneAudioEntry),
    closedAt: day.closedAt,
    mood: day.mood,
    energy: day.energy,
    highlight: day.highlight,
    skips: [...day.skips],
    createdAt: day.createdAt,
    updatedAt: day.updatedAt,
  };
}

export function applyDayToDocument(
  document: MarkdownDocument,
  date: string,
  day: DayData,
): MarkdownDocument {
  const sourceFrontmatter = ensureFrontmatterObject(document);
  const frontmatter = { ...sourceFrontmatter };

  frontmatter.djp_version = SCHEMA_VERSION;
  frontmatter.djp_date = date;
  frontmatter.djp_goals = { ...day.goals };
  frontmatter.djp_media = {
    photos: [...day.photos],
    // title/tags are additive and omitted while empty, so notes written
    // before this iteration stay byte-compatible.
    audio: day.audio.map((entry) => ({
      link: entry.link,
      duration: entry.duration,
      createdAt: entry.createdAt,
      ...(entry.title !== null ? { title: entry.title } : {}),
      ...(entry.tags.length > 0 ? { tags: [...entry.tags] } : {}),
    })),
  };

  const existingMeta = isRecord(frontmatter.djp_meta)
    ? { ...frontmatter.djp_meta }
    : {};

  existingMeta.createdAt = day.createdAt;
  existingMeta.updatedAt = day.updatedAt;

  if (day.closedAt) {
    existingMeta.closedAt = day.closedAt;
  } else {
    delete existingMeta.closedAt;
  }

  // Write the highlight only when non-empty, so notes untouched by this
  // feature stay byte-compatible (same approach as audio title/tags).
  const highlight = normalizeHighlight(day.highlight);
  if (highlight !== null) {
    existingMeta.highlight = highlight;
  } else {
    delete existingMeta.highlight;
  }

  // Same additive policy for the «Не сегодня» skip list.
  const skips = normalizeSkips(day.skips);
  if (skips.length > 0) {
    existingMeta.skips = skips;
  } else {
    delete existingMeta.skips;
  }

  frontmatter.djp_meta = existingMeta;

  return {
    frontmatter,
    body: day.body,
    // Keep the raw block so serialization can patch only djp_* keys and
    // preserve user frontmatter comments; null here (no frontmatter
    // before) means a fresh full dump is fine.
    rawFrontmatter: document.rawFrontmatter,
    hasFrontmatter: true,
    parseError: null,
  };
}

export function initialDayMarkdown(
  date: string,
  body = "",
  readable = false,
): string {
  // The serialized body comes from the DayData draft, so the template
  // text has to land there, not in the source document.
  const day = emptyDay(date);
  day.body = readable
    ? `${body}\n\n${READABLE_FLAG}`
    : body;

  const document = applyDayToDocument(
    {
      frontmatter: {},
      body,
      rawFrontmatter: null,
      hasFrontmatter: false,
      parseError: null,
    },
    date,
    day,
  );

  return serializeMarkdownDocument(document);
}
