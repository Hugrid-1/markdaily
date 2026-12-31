import type { DayData, Goal } from "../types";
import { normalizeWikiLink } from "../utils/wiki";
import { goalIsCompleted, goalValueDisplay } from "../goals/normalize";
import {
  energyFace,
  energyLabel,
  moodFace,
  moodLabel,
} from "../components/day/day-faces";

import { t } from "../i18n";

// Readable day-note bodies: the body on disk is a composition of the
// user's text zone and generated sections, each introduced by an
// invisible one-line marker. The final `readable` marker doubles as the
// presence flag — notes without it are read and written exactly as
// before, so pre-1.0.6 days never change shape.

export const READABLE_FLAG = "<!-- markdaily:readable -->";

const MARKER_PATTERN = /^<!--\s*markdaily:([a-z-]+)\s*-->\s*$/;

/** Marker tags whose whole section is regenerated on every save. */
const GENERATED_TAGS = new Set(["highlight", "media", "goals", "wellbeing"]);

function trimBlankLines(text: string): string {
  return text.replace(/^\s*\n/, "").replace(/\n\s*$/, "");
}

export interface StrippedBody {
  /** Text owned by the user: everything outside generated sections. */
  userBody: string;
  /** The note carries the readable-body flag. */
  readable: boolean;
}

/** Splits a raw note body into the user zone and the generated sections.
 * Legacy bodies (no flag) pass through untouched. */
export function stripReadableBody(raw: string): StrippedBody {
  const lines = raw.split(/\r?\n/);
  const readable = lines.some(
    (line) => MARKER_PATTERN.exec(line)?.[1] === "readable",
  );

  if (!readable) {
    return { userBody: raw, readable: false };
  }

  const userLines: string[] = [];
  let skipping = false;
  for (const line of lines) {
    const match = MARKER_PATTERN.exec(line);
    if (match) {
      skipping = GENERATED_TAGS.has(match[1] ?? "");
      continue;
    }
    if (skipping) {
      // A generated section is one contiguous block; the first blank
      // line ends it and hands the rest back to the user zone.
      if (line.trim() === "") {
        skipping = false;
      }
      continue;
    }
    userLines.push(line);
  }

  return { userBody: trimBlankLines(userLines.join("\n")), readable: true };
}

export interface ReadableBodyInput {
  /** The user's text zone; placed above the generated sections. */
  userBody: string;
  /** «Главный момент дня» — rendered as a quote at the very top. */
  highlight: string | null;
  day: DayData;
  /** All known goals; rows appear for values and skips of this day. */
  goals: Goal[];
}

/** Builds the full on-disk body: highlight quote → user text → media →
 * goals → wellbeing → flag. Empty sections are skipped entirely, so a
 * plain text day stays a plain text note. */
export function composeReadableBody(input: ReadableBodyInput): string {
  const sections: string[] = [];

  const highlight = input.highlight?.trim();
  if (highlight) {
    sections.push(`<!-- markdaily:highlight -->\n> 💡 «${highlight}»`);
  }

  const userBody = trimBlankLines(input.userBody);
  if (userBody) {
    sections.push(userBody);
  }

  const media = mediaSection(input.day);
  if (media) {
    sections.push(media);
  }

  const goals = goalsSection(input.day, input.goals);
  if (goals) {
    sections.push(goals);
  }

  const wellbeing = wellbeingSection(input.day);
  if (wellbeing) {
    sections.push(wellbeing);
  }

  sections.push(READABLE_FLAG);
  return `${sections.join("\n\n")}\n`;
}

function mediaSection(day: DayData): string {
  const embeds = [...day.photos, ...day.audio.map((entry) => entry.link)];
  if (embeds.length === 0) {
    return "";
  }

  const lines = [...new Set(embeds.map(normalizeWikiLink).filter(Boolean))];
  return `<!-- markdaily:media -->\n## ${t("dayBody.media")}\n${lines.join("\n")}`;
}

function goalsSection(day: DayData, goals: Goal[]): string {
  const rows = goals
    .filter(
      (goal) =>
        !goal.system &&
        (day.goals[goal.id] !== undefined || day.skips.includes(goal.id)),
    )
    .map((goal) => goalRow(goal, day));

  if (rows.length === 0) {
    return "";
  }

  return `<!-- markdaily:goals -->\n## ${t("dayBody.goals")}\n${rows.join("\n")}`;
}

function goalRow(goal: Goal, day: DayData): string {
  if (day.skips.includes(goal.id)) {
    return `- ⊘ ${goal.icon} ${goal.name} — ${t("dayBody.skipped")}`;
  }

  const done = goalIsCompleted(goal, day.goals[goal.id]);
  const checkbox = done ? "- [x]" : "- [ ]";
  // A plain toggle's «done» adds nothing the checkbox does not say;
  // every other kind reads better with its value spelled out.
  const plainToggle = goal.type === "binary" && goal.input === "toggle";
  const detail = plainToggle ? "" : ` — ${goalValueDisplay(goal, day.goals[goal.id])}`;

  return `${checkbox} ${goal.icon} ${goal.name}${detail}`;
}

function wellbeingSection(day: DayData): string {
  if (day.mood === null && day.energy === null) {
    return "";
  }

  const parts: string[] = [];
  if (day.mood !== null) {
    parts.push(`${t("dayBody.mood")}: ${moodFace(day.mood)} ${moodLabel(day.mood)}`);
  }
  if (day.energy !== null) {
    parts.push(
      `${t("dayBody.energy")}: ${energyFace(day.energy)} ${energyLabel(day.energy)}`,
    );
  }

  return `<!-- markdaily:wellbeing -->\n## ${t("dayBody.wellbeing")}\n${parts.join(" · ")}`;
}
