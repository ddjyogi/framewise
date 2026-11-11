import { z } from "zod";
export const signupSchema = z.object({ email:z.email().max(254).transform(v=>v.toLowerCase()), handle:z.string().regex(/^[a-zA-Z0-9_]{3,24}$/).transform(v=>v.toLowerCase()), password:z.string().min(12).max(128) });
export const loginSchema = z.object({ email:z.email().transform(v=>v.toLowerCase()), password:z.string().min(1) });
export const ratingSchema = z.number().int().min(1).max(10);
export const reviewSchema = z.object({ body:z.string().trim().min(20).max(5000), containsSpoilers:z.boolean() });
export function parseScore(raw: FormDataEntryValue | null) { return ratingSchema.parse(Number(raw)); }
