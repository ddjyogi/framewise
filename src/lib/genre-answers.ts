/** Input rules for genre answers, expectations, lenses and the theme choice. */
import { z } from "zod";
import { aspectKeysForGenres, isAspectKey, LENSES, lensesForGenres, type LensKey } from "./genre-questions";

export const NOTE_MAX = 140;
export const VERDICTS = ["LOVED", "MIXED", "DIDNT_WORK"] as const;
export const EXPECTATIONS = ["BEAT", "MET", "FELL_SHORT"] as const;

/** Trimmed one-line note; blank becomes null. Line breaks and runs of spaces collapse. */
export const noteSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(z.string().max(NOTE_MAX))
  .transform((s) => (s === "" ? null : s));

export const answerSchema = z.object({
  aspect: z.string().refine(isAspectKey, "Unknown question"),
  /** null clears an earlier answer. */
  verdict: z.enum(VERDICTS).nullable(),
  note: z.union([noteSchema, z.null()]).default(null),
  noteSpoiler: z.boolean().default(false),
});
export type AnswerInput = z.infer<typeof answerSchema>;

export const expectationSchema = z.enum(EXPECTATIONS).nullable();

export const lensSchema = z.string().refine((v): v is LensKey => Object.prototype.hasOwnProperty.call(LENSES, v), "Unknown genre");

/** Is this question one the film can be judged on (any of its genres)? */
export function aspectFitsFilm(aspect: string, genres: readonly string[]) {
  return aspectKeysForGenres(genres).has(aspect);
}

export function lensFitsFilm(lens: string, genres: readonly string[]) {
  return (lensesForGenres(genres) as string[]).includes(lens);
}

export type CriticAnswer = { aspect: string; verdict: (typeof VERDICTS)[number]; note: string | null };

/**
 * Studio form: one `verdict:<aspect>` (LOVED / MIXED / DIDNT_WORK, or empty to leave
 * out) and optional `note:<aspect>` per question of the chosen lens. Returns null when
 * anything is invalid.
 */
export function parseCriticAnswersForm(form: FormData, genres: readonly string[]): { lens: LensKey; answers: CriticAnswer[] } | null {
  const lens = lensSchema.safeParse(String(form.get("lens") ?? ""));
  if (!lens.success || !lensFitsFilm(lens.data, genres)) return null;
  const answers: CriticAnswer[] = [];
  for (const aspect of LENSES[lens.data as LensKey].aspects) {
    const raw = String(form.get(`verdict:${aspect}`) ?? "");
    if (raw === "") continue;
    const verdict = z.enum(VERDICTS).safeParse(raw);
    const note = noteSchema.safeParse(String(form.get(`note:${aspect}`) ?? ""));
    if (!verdict.success || !note.success) return null;
    answers.push({ aspect, verdict: verdict.data, note: note.data });
  }
  return { lens: lens.data as LensKey, answers };
}
