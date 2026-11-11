import { describe, expect, it } from "vitest";
import { parseEditorialProfile } from "./editorial-profile";

describe("public author profile input", () => {
  it("accepts a small profile without an avatar", () => {
    const form = new FormData(); form.set("displayName", "Film Critic"); form.set("bio", "Original essays about cinema."); form.set("avatarUrl", "");
    expect(parseEditorialProfile(form).success).toBe(true);
  });
  it("rejects oversized biographies and untrusted avatar domains", () => {
    const form = new FormData(); form.set("bio", "x".repeat(1001));
    expect(parseEditorialProfile(form).success).toBe(false);
    form.set("bio", "A brief biography"); form.set("avatarUrl", "https://evil.example/portrait.png");
    expect(parseEditorialProfile(form).success).toBe(false);
  });
});
