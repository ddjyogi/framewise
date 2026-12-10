import { describe, expect, it } from "vitest";
import { answerSchema, aspectFitsFilm, expectationSchema, lensFitsFilm, NOTE_MAX, parseCriticAnswersForm } from "./genre-answers";

describe("genre answers input", () => {
  it("accepts a verdict with a tidy one-line note", () => {
    const parsed = answerSchema.parse({ aspect: "action-scenes", verdict: "LOVED", note: "  The chase\n is   the highlight ", noteSpoiler: false });
    expect(parsed).toEqual({ aspect: "action-scenes", verdict: "LOVED", note: "The chase is the highlight", noteSpoiler: false });
  });

  it("treats a blank note as none and allows clearing an answer", () => {
    expect(answerSchema.parse({ aspect: "story", verdict: "MIXED", note: "   " }).note).toBeNull();
    expect(answerSchema.parse({ aspect: "story", verdict: null }).verdict).toBeNull();
  });

  it("rejects unknown questions, verdicts and notes over the limit", () => {
    expect(answerSchema.safeParse({ aspect: "box-office", verdict: "LOVED" }).success).toBe(false);
    expect(answerSchema.safeParse({ aspect: "story", verdict: "MEH" }).success).toBe(false);
    expect(answerSchema.safeParse({ aspect: "story", verdict: "LOVED", note: "x".repeat(NOTE_MAX + 1) }).success).toBe(false);
    expect(answerSchema.safeParse({ aspect: "story", verdict: "LOVED", note: "x".repeat(NOTE_MAX) }).success).toBe(true);
  });

  it("only takes questions and genres the film has", () => {
    const genres = ["Action", "Crime", "Thriller"];
    expect(aspectFitsFilm("twists", genres)).toBe(true);
    expect(aspectFitsFilm("laughs", genres)).toBe(false);
    expect(lensFitsFilm("thriller", genres)).toBe(true);
    expect(lensFitsFilm("comedy", genres)).toBe(false);
    expect(expectationSchema.safeParse("MET").success).toBe(true);
    expect(expectationSchema.safeParse("GREAT").success).toBe(false);
  });

  it("reads the critic's Studio form", () => {
    const form = new FormData();
    form.set("lens", "action");
    form.set("verdict:action-scenes", "LOVED");
    form.set("note:action-scenes", " Brutal and clear ");
    form.set("verdict:story", "MIXED");
    form.set("verdict:villain", "");
    form.set("verdict:laughs", "LOVED");
    expect(parseCriticAnswersForm(form, ["Action"])).toEqual({
      lens: "action",
      answers: [
        { aspect: "action-scenes", verdict: "LOVED", note: "Brutal and clear" },
        { aspect: "story", verdict: "MIXED", note: null },
      ],
    });
  });

  it("refuses a Studio form for a genre the film lacks or a bad verdict", () => {
    const wrongLens = new FormData();
    wrongLens.set("lens", "comedy");
    expect(parseCriticAnswersForm(wrongLens, ["Action"])).toBeNull();
    const badVerdict = new FormData();
    badVerdict.set("lens", "action");
    badVerdict.set("verdict:story", "AMAZING");
    expect(parseCriticAnswersForm(badVerdict, ["Action"])).toBeNull();
  });
});
