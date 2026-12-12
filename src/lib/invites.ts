import { randomInt } from "node:crypto";

/**
 * Closed-test invites. Pure rules here; the database work lives in invite-data.ts and the actions.
 *
 * Codes look like FW-7KQ2M-X9TRB: ten characters from an alphabet without look-alikes
 * (no 0/O, 1/I/L), about 49 bits, on top of the sign-up rate limits.
 */
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 10;

export function generateInviteCode(pick: (max: number) => number = randomInt): string {
  let raw = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) raw += INVITE_ALPHABET[pick(INVITE_ALPHABET.length)];
  return `FW-${raw.slice(0, 5)}-${raw.slice(5)}`;
}

/** Accepts what people paste or type (lower case, spaces, missing dashes or prefix); null if it can't be a code. */
export function normalizeInviteCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 60) return null;
  let raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (raw.length === CODE_LENGTH + 2 && raw.startsWith("FW")) raw = raw.slice(2);
  if (raw.length !== CODE_LENGTH || [...raw].some((c) => !INVITE_ALPHABET.includes(c))) return null;
  return `FW-${raw.slice(0, 5)}-${raw.slice(5)}`;
}

export type SignupMode = "invite" | "open";
export const SIGNUP_MODE_KEY = "signup.mode";

/** The administrator's choice wins; with none saved, the live site is invite-only and development is open. */
export function signupModeFrom(saved: string | null | undefined, nodeEnv = process.env.NODE_ENV): SignupMode {
  if (saved === "invite" || saved === "open") return saved;
  return nodeEnv === "production" ? "invite" : "open";
}

export type InviteState = "active" | "used-up" | "expired" | "revoked";
type InviteLike = { maxUses: number; usedCount: number; expiresAt: Date | null; revokedAt: Date | null };

export function inviteState(invite: InviteLike, now = new Date()): InviteState {
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt && invite.expiresAt <= now) return "expired";
  if (invite.usedCount >= invite.maxUses) return "used-up";
  return "active";
}

export const INVITE_STATE_LABEL: Record<InviteState, string> = {
  active: "Active",
  "used-up": "Used up",
  expired: "Expired",
  revoked: "Revoked",
};

export const VALIDITY_OPTIONS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "none", label: "No end date" },
] as const;
export const MAX_INVITE_USES = 500;

export type InviteInput = { label: string; maxUses: number; expiresAt: Date | null };

/** Reads the "New invite" form. Null when anything is out of range. */
export function parseInviteForm(form: FormData, now = new Date()): InviteInput | null {
  const label = form.get("label");
  const uses = form.get("uses");
  const validFor = form.get("validFor");
  if (typeof label !== "string" || typeof uses !== "string" || typeof validFor !== "string") return null;
  const cleanLabel = label.replace(/\s+/g, " ").trim();
  if (cleanLabel.length < 1 || cleanLabel.length > 80) return null;
  if (!/^\d{1,3}$/.test(uses.trim())) return null;
  const maxUses = Number(uses.trim());
  if (maxUses < 1 || maxUses > MAX_INVITE_USES) return null;
  if (!VALIDITY_OPTIONS.some((o) => o.value === validFor)) return null;
  const expiresAt = validFor === "none" ? null : new Date(now.getTime() + Number(validFor) * 24 * 60 * 60 * 1000);
  return { label: cleanLabel, maxUses, expiresAt };
}

/** The share link for a code: /signup?invite=… on the site's own address when it is set. */
export function inviteLink(code: string, origin: string | null): string {
  const path = `/signup?invite=${encodeURIComponent(code)}`;
  return origin ? `${origin}${path}` : path;
}
