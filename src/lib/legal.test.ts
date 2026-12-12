import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LEGAL, contactEmail } from "./legal";
import { THEME_COOKIE_MAX_AGE } from "./theme";

describe("privacy and terms settings", () => {
  it("reads the contact address only when it looks like one", () => {
    expect(contactEmail({ FRAMEWISE_CONTACT_EMAIL: " hello@framewise.films " })).toBe("hello@framewise.films");
    for (const bad of [undefined, "", "hello", "hello@framewise", "<x>@y.com", `${"a".repeat(250)}@b.com`]) {
      expect(contactEmail({ FRAMEWISE_CONTACT_EMAIL: bad })).toBeNull();
    }
  });

  it("states cookie lifetimes that match the code", () => {
    expect(LEGAL.themeCookieDays * 24 * 60 * 60).toBe(THEME_COOKIE_MAX_AGE);
    const auth = readFileSync(new URL("./auth.ts", import.meta.url), "utf8");
    const session = /const lifetimeSeconds = (\d+) \* 24 \* 60 \* 60;/.exec(auth);
    expect(Number(session?.[1])).toBe(LEGAL.sessionDays);
  });
});
