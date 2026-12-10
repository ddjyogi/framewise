"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { enforceUserWriteLimit } from "@/lib/rate-limit";
import { parseAnnualGoal, parseExcludedGenres, parseRecommendationMode } from "@/lib/reading-goal-controls";
import { requireBooks } from "@/lib/features-server";

export async function saveAnnualReadingGoal(form: FormData) {
  requireBooks();
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const parsed = parseAnnualGoal(form.get("target"));
  if (!parsed.valid) redirect("/me/reading?notice=goal-invalid");
  const year = new Date().getUTCFullYear();
  if (parsed.target === null) {
    await db.annualReadingGoal.deleteMany({ where: { userId: user.id, year } });
  } else {
    await db.annualReadingGoal.upsert({
      where: { userId_year: { userId: user.id, year } },
      create: { userId: user.id, year, target: parsed.target },
      update: { target: parsed.target },
    });
  }
  revalidatePath("/me/reading");
  redirect("/me/reading?notice=goal-saved");
}

export async function saveBookRecommendationSettings(form: FormData) {
  requireBooks();
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const mode = parseRecommendationMode(form.get("mode"));
  const exclusions = parseExcludedGenres(form.get("excludedGenres"));
  if (!mode || !exclusions.valid) redirect("/me/reading/preferences?notice=invalid");
  await db.bookRecommendationSetting.upsert({
    where: { userId: user.id },
    create: { userId: user.id, mode, excludedGenres: exclusions.genres },
    update: { mode, excludedGenres: exclusions.genres },
  });
  revalidatePath("/books/for-you");
  revalidatePath("/discover/for-you");
  revalidatePath("/me/reading/preferences");
  redirect("/me/reading/preferences?notice=saved");
}
