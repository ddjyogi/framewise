"use server";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { enforceUserWriteLimit } from "@/lib/rate-limit";
import { SIGNUP_MODE_KEY, generateInviteCode, parseInviteForm } from "@/lib/invites";

async function requireAdmin() {
  const user = await currentUser();
  if (!user || user.role !== "ADMIN") notFound();
  await enforceUserWriteLimit(user.id, "editor-write");
  return user;
}

export async function createInvite(form: FormData) {
  const user = await requireAdmin();
  const input = parseInviteForm(form);
  if (!input) redirect("/admin/invites?notice=invalid");
  // A clash between two random codes is very unlikely; try a few times before giving up.
  let created = false;
  for (let attempt = 0; attempt < 3 && !created; attempt += 1) {
    try {
      await db.invite.create({ data: { ...input, code: generateInviteCode(), createdById: user.id } });
      created = true;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  if (!created) redirect("/admin/invites?notice=invalid");
  revalidatePath("/admin/invites");
  redirect("/admin/invites?notice=created");
}

export async function revokeInvite(inviteId: string) {
  await requireAdmin();
  const result = await db.invite.updateMany({ where: { id: inviteId, revokedAt: null }, data: { revokedAt: new Date() } });
  revalidatePath("/admin/invites");
  redirect(`/admin/invites?notice=${result.count ? "revoked" : "invalid"}`);
}

export async function setSignupMode(form: FormData) {
  const user = await requireAdmin();
  const mode = form.get("mode");
  if (mode !== "invite" && mode !== "open") redirect("/admin/invites?notice=invalid");
  await db.siteSetting.upsert({
    where: { key: SIGNUP_MODE_KEY },
    create: { key: SIGNUP_MODE_KEY, value: mode, updatedById: user.id },
    update: { value: mode, updatedById: user.id },
  });
  revalidatePath("/admin/invites");
  revalidatePath("/signup");
  redirect(`/admin/invites?notice=${mode === "invite" ? "mode-invite" : "mode-open"}`);
}
