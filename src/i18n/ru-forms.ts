// Plural form triples for the Russian three-form rule (one / few / many).
// English triples repeat the plural in slots two and three, which makes
// plural() in utils/date.ts pick correctly without locale branching.

export type PluralKey =
  | "plural.goal"
  | "plural.goalGenitive"
  | "plural.day"
  | "plural.timesWeek"
  | "plural.photo"
  | "plural.audio";

export const ruForms: Record<PluralKey, [string, string, string]> = {
  "plural.goal": ["цель", "цели", "целей"],
  "plural.goalGenitive": ["цели", "целей", "целей"],
  "plural.day": ["день", "дня", "дней"],
  "plural.timesWeek": ["раз в нед.", "раза в нед.", "раз в нед."],
  "plural.photo": ["фото", "фото", "фото"],
  "plural.audio": ["аудио", "аудио", "аудио"],
};
