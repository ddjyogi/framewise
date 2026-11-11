"use server";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { enforceUserWriteLimit } from "@/lib/rate-limit";

export async function setEditorPick(form: FormData) {
  const user = await currentUser();
  if (!user || user.role !== "ADMIN") notFound();
  await enforceUserWriteLimit(user.id, "editor-write");
  const id = form.get("movieId");
  const desired = form.get("desired");
  if (typeof id !== "string" || id.length < 4 || id.length > 100 || (desired !== "ADD" && desired !== "REMOVE")) redirect("/admin/curation?notice=invalid");
  if (desired === "ADD" && await db.movie.count({ where: { editorPick: true } }) >= 12) redirect("/admin/curation?notice=limit");
  const result = await db.movie.updateMany({ where: { id }, data: { editorPick: desired === "ADD" } });
  if (!result.count) redirect("/admin/curation?notice=missing");
  revalidatePath("/");
  revalidatePath("/discover");
  revalidatePath("/admin/curation");
  redirect("/admin/curation?notice=saved");
}
