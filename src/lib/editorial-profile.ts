import { z } from "zod";
import { safeEditorialImageUrl } from "./editorial-media";

const profileSchema = z.object({
  displayName: z.string().trim().max(80).nullable(),
  bio: z.string().trim().max(1000).nullable(),
  avatarUrl: z.string().trim().max(2048).nullable(),
}).superRefine((data, ctx) => {
  if (data.avatarUrl && !safeEditorialImageUrl(data.avatarUrl)) {
    ctx.addIssue({ code: "custom", message: "Avatar must be an approved HTTPS image URL." });
  }
});

export function parseEditorialProfile(form: FormData) {
  const optional = (key: string) => typeof form.get(key) === "string" && String(form.get(key)).trim() ? String(form.get(key)).trim() : null;
  return profileSchema.safeParse({ displayName: optional("displayName"), bio: optional("bio"), avatarUrl: optional("avatarUrl") });
}
