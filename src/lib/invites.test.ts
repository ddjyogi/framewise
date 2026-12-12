import { describe, expect, it } from "vitest";
import { INVITE_ALPHABET, generateInviteCode, inviteLink, inviteState, normalizeInviteCode, parseInviteForm, signupModeFrom } from "./invites";

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

describe("invite codes", () => {
  it("are FW- plus ten characters without look-alikes", () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generateInviteCode();
      expect(code).toMatch(/^FW-[A-Z2-9]{5}-[A-Z2-9]{5}$/);
      expect(code.slice(3)).not.toMatch(/[01OIL]/);
    }
    expect(INVITE_ALPHABET).toHaveLength(31);
  });

  it("uses the random source for every character", () => {
    let n = 0;
    expect(generateInviteCode(() => n++ % 31)).toBe("FW-ABCDE-FGHJK");
  });

  it("accepts pasted and typed forms of the same code", () => {
    for (const typed of ["FW-7KQ2M-X9TRB", "fw-7kq2m-x9trb", " FW 7KQ2M X9TRB ", "7KQ2MX9TRB", "fw7kq2mx9trb"]) {
      expect(normalizeInviteCode(typed)).toBe("FW-7KQ2M-X9TRB");
    }
  });

  it("rejects what cannot be a code", () => {
    for (const bad of ["", "FW-7KQ2M", "FW-7KQ2M-X9TRB1", "FW-0KQ2M-X9TRB", "FW-IKQ2M-X9TRB", "x".repeat(61), null, 42]) {
      expect(normalizeInviteCode(bad)).toBeNull();
    }
  });
});

describe("sign-up mode", () => {
  it("follows the administrator's saved choice", () => {
    expect(signupModeFrom("open", "production")).toBe("open");
    expect(signupModeFrom("invite", "development")).toBe("invite");
  });

  it("defaults to invite-only on the live site and open in development", () => {
    expect(signupModeFrom(null, "production")).toBe("invite");
    expect(signupModeFrom(undefined, "development")).toBe("open");
    expect(signupModeFrom("something else", "production")).toBe("invite");
  });
});

describe("invite state", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const base = { maxUses: 3, usedCount: 1, expiresAt: null, revokedAt: null };
  it("is active until used up, expired or revoked", () => {
    expect(inviteState(base, now)).toBe("active");
    expect(inviteState({ ...base, usedCount: 3 }, now)).toBe("used-up");
    expect(inviteState({ ...base, expiresAt: now }, now)).toBe("expired");
    expect(inviteState({ ...base, expiresAt: new Date(now.getTime() + 1) }, now)).toBe("active");
    expect(inviteState({ ...base, usedCount: 3, revokedAt: now }, now)).toBe("revoked");
  });
});

describe("new invite form", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  it("reads a label, number of uses and how long it stays valid", () => {
    expect(parseInviteForm(form({ label: "  Film   club ", uses: "5", validFor: "30" }), now)).toEqual({
      label: "Film club",
      maxUses: 5,
      expiresAt: new Date("2027-01-10T12:00:00Z"),
    });
    expect(parseInviteForm(form({ label: "Priya", uses: "1", validFor: "none" }), now)?.expiresAt).toBeNull();
  });

  it("rejects out-of-range values", () => {
    const ok = { label: "Film club", uses: "5", validFor: "30" };
    for (const bad of [
      { ...ok, label: "   " },
      { ...ok, label: "x".repeat(81) },
      { ...ok, uses: "0" },
      { ...ok, uses: "501" },
      { ...ok, uses: "2.5" },
      { ...ok, uses: "-1" },
      { ...ok, validFor: "365" },
    ]) {
      expect(parseInviteForm(form(bad), now)).toBeNull();
    }
    expect(parseInviteForm(new FormData(), now)).toBeNull();
  });
});

describe("invite link", () => {
  it("is the sign-up page with the code, on the site's address when known", () => {
    expect(inviteLink("FW-7KQ2M-X9TRB", "https://framewise.ca")).toBe("https://framewise.ca/signup?invite=FW-7KQ2M-X9TRB");
    expect(inviteLink("FW-7KQ2M-X9TRB", null)).toBe("/signup?invite=FW-7KQ2M-X9TRB");
  });
});
