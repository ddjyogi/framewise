/** M5.4: pure validation and rendering helpers. Never pass these inputs to raw SQL. */
export type RecommendationMode = "PERSONALIZED" | "RECENT";
export type GoalInput = { valid: true; target: number | null } | { valid: false };
export type GenreExclusions = { valid: true; genres: string[] } | { valid: false };

const MAX_GOAL = 500;

/** Empty input removes this year's goal, not completion history. */
export function parseAnnualGoal(raw: FormDataEntryValue | null): GoalInput {
  if (typeof raw !== "string") return { valid: false };
  const value = raw.trim();
  if (value === "") return { valid: true, target: null };
  if (!/^[1-9]\d{0,2}$/.test(value)) return { valid: false };
  const target = Number(value);
  return target <= MAX_GOAL ? { valid: true, target } : { valid: false };
}

export function parseRecommendationMode(raw: FormDataEntryValue | null): RecommendationMode | null {
  return raw === "PERSONALIZED" || raw === "RECENT" ? raw : null;
}

/** One comma- or newline-separated genre name per token, at most twelve. */
export function parseExcludedGenres(raw: FormDataEntryValue | null): GenreExclusions {
  if (typeof raw !== "string" || raw.length > 600) return { valid: false };
  const names = raw.split(/[,\n\r]+/).map((name) => name.trim()).filter(Boolean);
  if (names.length > 12 || names.some((name) => name.length > 40)) return { valid: false };
  const distinct = new Map<string, string>();
  for (const name of names) {
    const key = name.toLocaleLowerCase("en");
    if (!distinct.has(key)) distinct.set(key, name);
  }
  return { valid: true, genres: [...distinct.values()] };
}

export function readingGoalProgress(completed: number, target: number) {
  const count = Math.max(0, Math.trunc(completed));
  const goal = Math.max(1, Math.trunc(target));
  return { count, goal, remaining: Math.max(0, goal - count), progressValue: Math.min(count, goal), reached: count >= goal };
}

/** Exclusion applies to *any* listed genre (case-insensitive), regardless of rank mode. */
export function excludeRecommendationGenres<T extends { genres: readonly string[] }>(
  books: readonly T[], excludedGenres: readonly string[],
): T[] {
  const excluded = new Set(excludedGenres.map((genre) => genre.trim().toLocaleLowerCase("en")).filter(Boolean));
  if (!excluded.size) return [...books];
  return books.filter((book) => !book.genres.some((genre) => excluded.has(genre.trim().toLocaleLowerCase("en"))));
}
