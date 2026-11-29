// Pure day-template rendering — no Obsidian imports, covered by unit
// tests. Supports the {{placeholder}} set of the core Daily Notes
// plugin: {{date}}, {{date:FORMAT}}, {{time}}, {{title}}, {{weekday}},
// {{month}}, {{year}}.

export interface DayTemplateContext {
  /** ISO date of the note. */
  date: string;
  /** Note title — the ISO date by default. */
  title: string;
  /** Localized long weekday name. */
  weekday: string;
  /** Localized long month name. */
  month: string;
  year: string;
  /** Current time, HH:mm. */
  time: string;
  /** Formats the day with a Daily Notes-style token string. */
  formatDate: (format: string) => string;
}

export interface TemplateDateNames {
  longMonths: readonly string[];
  shortMonths: readonly string[];
  longWeekdays: readonly string[];
  shortWeekdays: readonly string[];
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Formats a date with the common moment tokens used in daily-note
 * templates (YYYY, YY, MMMM, MMM, MM, DDDD, DDD, DD, HH, mm). Month and
 * weekday names come from the `names` parameter so the function stays
 * locale-agnostic and testable.
 */
export function formatDateToken(
  parsed: Date,
  format: string,
  names: TemplateDateNames,
): string {
  const monthIndex = parsed.getMonth();
  const weekdayIndex = (parsed.getDay() + 6) % 7;
  let out = format;
  out = out.replace(/YYYY/g, String(parsed.getFullYear()));
  out = out.replace(/YY/g, String(parsed.getFullYear()).slice(-2));
  out = out.replace(/MMMM/g, names.longMonths[monthIndex] ?? "");
  out = out.replace(/MMM/g, names.shortMonths[monthIndex] ?? "");
  out = out.replace(/MM/g, pad(monthIndex + 1));
  out = out.replace(/DDDD/g, names.longWeekdays[weekdayIndex] ?? "");
  out = out.replace(/DDD/g, names.shortWeekdays[weekdayIndex] ?? "");
  out = out.replace(/DD/g, pad(parsed.getDate()));
  out = out.replace(/HH/g, pad(parsed.getHours()));
  out = out.replace(/mm/g, pad(parsed.getMinutes()));
  return out;
}

export function renderDayTemplate(
  body: string,
  context: DayTemplateContext,
): string {
  // {{date:FORMAT}} first — a plain {{date}} replace would otherwise
  // clobber the nested token.
  let out = body.replace(/\{\{date:([^}]+)\}\}/g, (_, format: string) =>
    context.formatDate(format),
  );

  out = out
    .replaceAll("{{date}}", context.date)
    .replaceAll("{{title}}", context.title)
    .replaceAll("{{weekday}}", context.weekday)
    .replaceAll("{{month}}", context.month)
    .replaceAll("{{year}}", context.year)
    .replaceAll("{{time}}", context.time);

  return out;
}
