// Translation accessor: t() for plain strings, forms() for plural
// triples. Module-level by design — settings tab, command names, modal
// titles and Notices live outside the React tree.

import { getLocale } from "./locale";
import { en, enForms } from "./en";
import { ru, type TranslationKey } from "./ru";
import { ruForms, type PluralKey } from "./ru-forms";

function dict(): Record<TranslationKey, string> {
  return getLocale() === "en" ? en : ru;
}

/** Translate a key; `{name}` placeholders are replaced from params. */
export function t(
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  let value: string = dict()[key] ?? key;
  if (params) {
    for (const [name, param] of Object.entries(params)) {
      value = value.replaceAll(`{${name}}`, String(param));
    }
  }
  return value;
}

/** Plural form triple for the current locale. */
export function forms(key: PluralKey): [string, string, string] {
  return getLocale() === "en" ? enForms[key] : ruForms[key];
}

export {
  setLocale,
  getLocale,
  resolveLocale,
  intlLocale,
  compareLocale,
  type AppLocale,
  type LanguagePreference,
} from "./locale";

export type { TranslationKey, PluralKey };
