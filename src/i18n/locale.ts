// Locale singleton for the whole plugin — no Obsidian imports, so it is
// usable from pure modules and tests. The app language resolves once at
// onload and again on every language-settings change; React surfaces re-
// render through the settings snapshot, non-React surfaces call t() at
// use time.

export type AppLocale = "ru" | "en";
export type LanguagePreference = "auto" | "ru" | "en";

let currentLocale: AppLocale = "ru";

export function setLocale(locale: AppLocale): void {
  currentLocale = locale;
}

export function getLocale(): AppLocale {
  return currentLocale;
}

/**
 * Pure resolution: `auto` maps the Obsidian-detected language to a
 * supported locale (ru → ru, everything else → en). The Obsidian
 * `getLanguage()` call itself happens in main.ts — this stays pure for
 * tests.
 */
export function resolveLocale(
  preference: LanguagePreference,
  detected: string,
): AppLocale {
  if (preference === "ru") {
    return "ru";
  }
  if (preference === "en") {
    return "en";
  }
  return detected.toLowerCase().startsWith("ru") ? "ru" : "en";
}

/** BCP-47 tag for Intl formatting, derived from the current locale. */
export function intlLocale(): string {
  return currentLocale === "ru" ? "ru-RU" : "en-US";
}

/** Locale tag for String.prototype.localeCompare. */
export function compareLocale(): string {
  return currentLocale === "ru" ? "ru" : "en";
}
