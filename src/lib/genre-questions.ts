/**
 * Genre questions: the few one-tap questions a film is judged on, chosen by genre.
 *
 * Each film is rated under one "lens" (its first TMDB genre by default; the member can
 * switch to another of the film's genres). A lens asks at most six questions: usually four
 * that fit the genre plus Story and Performances. Aspect keys are global, so a topic such
 * as "ending" or "villain" adds up across lenses for the same film.
 *
 * Keys are stored in the database: never rename one. Add new keys instead.
 */

export const MAX_ASPECTS_PER_LENS = 6;

export type Aspect = {
  key: string;
  /** Topic name on the film page, e.g. "Action scenes". */
  label: string;
  /** Short phrase for the summary sentence, e.g. "the action". */
  phrase: string;
  /** The one-tap question in the rating flow. */
  question: string;
  hint: string;
  /** Example one-line note, shown as the input placeholder. */
  example: string;
};

const aspect = (key: string, label: string, phrase: string, question: string, hint: string, example: string): Aspect =>
  ({ key, label, phrase, question, hint, example });

export const ASPECTS: Record<string, Aspect> = Object.fromEntries(
  [
    // Shared by most lenses
    aspect("story", "Story", "the story", "Did the story hold together?", "Plot, twists, length, ending", "An hour too long"),
    aspect("performances", "Performances", "the performances", "How were the performances?", "Did the cast make you care?", "The lead carries it"),
    // Action
    aspect("action-scenes", "Action scenes", "the action", "How were the action scenes?", "The big set pieces: exciting, memorable?", "The chase is the highlight"),
    aspect("fights-stunts", "Fights and stunts", "the fights", "Could you follow the fights and stunts?", "Clear staging, or a blur of cuts?", "The alley fight is cut too fast"),
    aspect("tension", "Tension and stakes", "the tension", "Did you feel the tension?", "Real stakes and danger?", "Every meeting could go wrong"),
    aspect("villain", "Villain", "the villain", "How was the villain?", "A threat worth fearing?", "Menacing in every scene"),
    // Comedy
    aspect("laughs", "Laughs", "the laughs", "How funny was it?", "Did the jokes land?", "Laughed out loud three times"),
    aspect("timing", "Comic timing", "the timing", "How was the comic timing?", "Delivery, pace of the jokes", "The pauses are perfect"),
    aspect("characters", "Characters", "the characters", "Did you like spending time with the characters?", "Memorable, believable, fun?", "I'd watch a sequel just for them"),
    aspect("heart", "Heart", "the heart", "Did it have heart?", "Something to care about beyond the jokes", "Sweeter than I expected"),
    // Horror
    aspect("scares", "Scares", "the scares", "How scary was it?", "Real dread, or cheap jump scares?", "I watched through my fingers"),
    aspect("atmosphere", "Atmosphere", "the atmosphere", "How was the atmosphere?", "Mood, sound, setting", "The house itself is the monster"),
    aspect("creature", "Villain or creature", "the villain or creature", "How was the villain or creature?", "Frightening and well made?", "Less is more, and they knew it"),
    aspect("ending", "Ending", "the ending", "How was the ending?", "Satisfying, surprising, earned?", "The last shot stays with you"),
    // Thriller, crime, mystery
    aspect("suspense", "Suspense", "the suspense", "Did it keep you in suspense?", "On the edge of your seat?", "Couldn't look away"),
    aspect("twists", "Twists", "the twists", "How were the twists?", "Surprising and fair, or cheap?", "Didn't see it coming, but it fits"),
    aspect("plausibility", "Plausibility", "the plausibility", "Was it believable?", "Did the plot hold up to thought?", "Falls apart if you think about it"),
    // Drama
    aspect("emotional-impact", "Emotional impact", "the emotional impact", "Did it move you?", "Did it make you feel something?", "Still thinking about it"),
    aspect("dialogue", "Writing and dialogue", "the writing", "How was the writing?", "Dialogue, scenes, structure", "Every line sounds real"),
    aspect("pacing", "Pacing", "the pacing", "How was the pacing?", "Too slow, too rushed, or just right?", "The middle drags"),
    // Romance
    aspect("chemistry", "Chemistry", "the chemistry", "Did the couple have chemistry?", "Did you believe they belong together?", "You can feel it from the first scene"),
    aspect("emotional-payoff", "Emotional payoff", "the payoff", "Did the romance pay off?", "Was it worth the wait?", "Earned every tear"),
    // Science fiction and fantasy
    aspect("world-building", "World-building", "the world", "How was the world it built?", "Rich, consistent, convincing?", "I want to live there"),
    aspect("ideas", "Ideas", "the ideas", "How were the ideas?", "Thought-provoking, original?", "Big ideas, clearly told"),
    aspect("visual-effects", "Visual effects", "the effects", "How were the visual effects?", "Did they serve the story?", "Seamless, never showy"),
    aspect("clarity", "Story clarity", "the clarity", "Could you follow it?", "Clear, or confusing?", "Needed a second watch"),
    // Animation and family
    aspect("animation", "Animation", "the animation", "How was the animation?", "Style, detail, movement", "Every frame is a painting"),
    aspect("all-ages", "Fun for all ages", "the family appeal", "Was it fun for all ages?", "Would kids and adults both enjoy it?", "My kids and I both loved it"),
    aspect("message", "Message", "the message", "How was the message?", "Meaningful, or preachy?", "Gentle and never preachy"),
    // Documentary
    aspect("subject", "Subject", "the subject", "How interesting was the subject?", "Worth a whole film?", "I knew nothing, now I'm hooked"),
    aspect("insight", "Insight", "the insight", "Did you learn something?", "New facts, new angles?", "Changed my mind"),
    aspect("storytelling", "Storytelling", "the storytelling", "How was the storytelling?", "Shape, pace, editing", "Plays like a thriller"),
    aspect("fairness", "Fairness", "the fairness", "Did it feel fair?", "Balanced, honest about its view?", "One-sided, but open about it"),
    // General fallback
    aspect("visuals", "Visuals", "the visuals", "How did it look?", "Images, camera, design", "Gorgeous on a big screen"),
  ].map((a) => [a.key, a]),
);

export type LensKey =
  | "action" | "comedy" | "horror" | "thriller" | "drama" | "romance"
  | "scifi" | "animation" | "documentary" | "general";

export type Lens = { key: LensKey; label: string; aspects: readonly string[] };

export const LENSES: Record<LensKey, Lens> = {
  action: { key: "action", label: "Action", aspects: ["action-scenes", "fights-stunts", "tension", "villain", "story", "performances"] },
  comedy: { key: "comedy", label: "Comedy", aspects: ["laughs", "timing", "characters", "heart", "story", "performances"] },
  horror: { key: "horror", label: "Horror", aspects: ["scares", "atmosphere", "creature", "ending", "story", "performances"] },
  thriller: { key: "thriller", label: "Thriller", aspects: ["suspense", "twists", "plausibility", "ending", "story", "performances"] },
  drama: { key: "drama", label: "Drama", aspects: ["emotional-impact", "dialogue", "pacing", "characters", "story", "performances"] },
  romance: { key: "romance", label: "Romance", aspects: ["chemistry", "emotional-payoff", "dialogue", "ending", "story", "performances"] },
  scifi: { key: "scifi", label: "Sci-fi and fantasy", aspects: ["world-building", "ideas", "visual-effects", "clarity", "story", "performances"] },
  animation: { key: "animation", label: "Animation and family", aspects: ["animation", "laughs", "message", "all-ages", "story", "performances"] },
  documentary: { key: "documentary", label: "Documentary", aspects: ["subject", "insight", "storytelling", "fairness"] },
  general: { key: "general", label: "General", aspects: ["story", "performances", "pacing", "ending", "visuals"] },
};

/** TMDB film genre names (English) → lens. Genres not listed fall back to "general". */
export const TMDB_GENRE_LENS: Record<string, LensKey> = {
  Action: "action",
  Adventure: "action",
  Comedy: "comedy",
  Horror: "horror",
  Thriller: "thriller",
  Crime: "thriller",
  Mystery: "thriller",
  Drama: "drama",
  History: "drama",
  War: "drama",
  Western: "drama",
  Music: "drama",
  "TV Movie": "drama",
  Romance: "romance",
  "Science Fiction": "scifi",
  Fantasy: "scifi",
  Animation: "animation",
  Family: "animation",
  Documentary: "documentary",
};

export function isLensKey(value: unknown): value is LensKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(LENSES, value);
}

export function isAspectKey(value: unknown): value is string {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(ASPECTS, value);
}

/** The lenses a film can be rated under, its first genre's lens first, without repeats. */
export function lensesForGenres(genres: readonly string[]): LensKey[] {
  const out: LensKey[] = [];
  for (const genre of genres) {
    const lens = TMDB_GENRE_LENS[genre];
    if (lens && !out.includes(lens)) out.push(lens);
  }
  return out.length ? out : ["general"];
}

/** The lens a film is rated under by default: its first genre's. */
export function defaultLens(genres: readonly string[]): LensKey {
  return lensesForGenres(genres)[0];
}

/** The lens to use: the member's choice when it fits the film, else the film's default. */
export function resolveLens(genres: readonly string[], chosen?: string | null): LensKey {
  const allowed = lensesForGenres(genres);
  return chosen && isLensKey(chosen) && allowed.includes(chosen) ? chosen : allowed[0];
}

export function aspectsForLens(lens: LensKey): Aspect[] {
  return LENSES[lens].aspects.map((key) => ASPECTS[key]);
}

/** Every aspect key a film can be answered on, across all of its lenses. */
export function aspectKeysForGenres(genres: readonly string[]): Set<string> {
  return new Set(lensesForGenres(genres).flatMap((lens) => LENSES[lens].aspects));
}
