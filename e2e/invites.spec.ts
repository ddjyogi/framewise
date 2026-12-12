import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";

// M6.4 closed test: joining needs an invite code when an administrator turns that on.
// The sign-up mode is one site-wide setting, so these tests run in order and put it back afterwards
// (the suite runs with one worker).
const BASE = "http://127.0.0.1:3103";
const key = () => randomUUID().replaceAll("-", "").slice(0, 10);
const SETTING = "signup.mode";
// Codes for tests built here: FW- plus ten characters from the invite alphabet.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const testCode = () => {
  let raw = "";
  for (let i = 0; i < 10; i += 1) raw += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return `FW-${raw.slice(0, 5)}-${raw.slice(5)}`;
};

function newAccount(prefix = "inv") {
  const id = key();
  return { email: `${prefix}_${id}@example.invalid`, handle: `${prefix}_${id}`, password: `Framewise-Invite-${id}!` };
}

async function fillSignup(page: Page, account: ReturnType<typeof newAccount>) {
  await page.getByRole("textbox", { name: "Email" }).fill(account.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(account.handle);
  await page.getByLabel(/Password/).fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
}

test.describe.configure({ mode: "serial" });

test.describe("M6.4 invite-only sign-up", () => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const emails: string[] = [];
  const inviteIds: string[] = [];
  const setMode = (value: "invite" | "open") =>
    db.siteSetting.upsert({ where: { key: SETTING }, create: { key: SETTING, value }, update: { value } });
  const makeInvite = async (data: { maxUses?: number; usedCount?: number; expiresAt?: Date | null; revokedAt?: Date | null } = {}) => {
    const invite = await db.invite.create({ data: { code: testCode(), label: `Test invite ${key()}`, maxUses: 1, ...data } });
    inviteIds.push(invite.id);
    return invite;
  };

  async function admin(page: Page) {
    const account = newAccount("admin");
    emails.push(account.email);
    await setMode("open");
    await page.goto("/signup");
    await fillSignup(page, account);
    await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
    await db.user.update({ where: { email: account.email }, data: { role: "ADMIN" } });
    return account;
  }

  test.afterAll(async () => {
    // Back to "not chosen": open while developing, as every other test expects.
    await db.siteSetting.deleteMany({ where: { key: SETTING } });
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await db.invite.deleteMany({ where: { id: { in: inviteIds } } });
    await db.$disconnect();
  });

  test("an admin turns invites on, creates one, and a tester joins with its link", async ({ page, browser }) => {
    await admin(page);
    await page.goto("/admin/invites");
    await page.getByRole("radio", { name: "Invite code needed" }).check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toHaveText("Saved: joining now needs an invite code.");
    expect((await db.siteSetting.findUniqueOrThrow({ where: { key: SETTING } })).value).toBe("invite");

    const label = `Film club ${key()}`;
    await page.getByRole("textbox", { name: "Who it's for" }).fill(label);
    await page.getByRole("spinbutton", { name: "How many people can use it" }).fill("2");
    await page.getByRole("combobox", { name: "Valid for" }).selectOption("7");
    await page.getByRole("button", { name: "Create invite" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Invite created" })).toBeVisible();
    const invite = await db.invite.findFirstOrThrow({ where: { label } });
    inviteIds.push(invite.id);
    expect(invite.maxUses).toBe(2);
    expect(invite.expiresAt!.getTime() - Date.now()).toBeGreaterThan(6.9 * 24 * 3600_000);
    const link = await page.getByRole("textbox", { name: `Invite link for ${label}` }).inputValue();
    expect(link).toBe(`${BASE}/signup?invite=${invite.code}`);

    const testerContext = await browser.newContext();
    const tester = await testerContext.newPage();
    const account = newAccount();
    emails.push(account.email);
    await tester.goto(link);
    await expect(tester.getByText("FRAMEWISE is in a closed test, so joining needs an invite code.")).toBeVisible();
    await expect(tester.getByRole("textbox", { name: "Invite code" })).toHaveValue(invite.code);
    await fillSignup(tester, account);
    await expect(tester).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
    await testerContext.close();

    const joined = await db.user.findUniqueOrThrow({ where: { email: account.email } });
    expect(joined.inviteId).toBe(invite.id);
    await page.goto("/admin/invites");
    const row = page.getByRole("listitem", { name: label });
    await expect(row).toContainText(`${invite.code} · Used 1 of 2`);
    await expect(row.getByRole("link", { name: `@${account.handle}` })).toBeVisible();

    await row.getByRole("button", { name: `Revoke the invite for ${label}` }).click();
    await expect(page.getByRole("status").filter({ hasText: "Invite revoked" })).toBeVisible();
    await expect(page.getByRole("listitem", { name: label })).toContainText("Revoked");
    await expect(page.getByRole("textbox", { name: `Invite link for ${label}` })).toHaveCount(0);
  });

  test("a wrong code is refused, and a code stays filled in when another field needs fixing", async ({ page }) => {
    await setMode("invite");
    await page.goto("/signup");
    await expect(page.getByRole("textbox", { name: "Invite code" })).toHaveAttribute("required", "");
    await page.getByRole("textbox", { name: "Invite code" }).fill(testCode());
    const stranger = newAccount();
    emails.push(stranger.email);
    await fillSignup(page, stranger);
    await expect(page.locator("#auth-error")).toContainText("That invite code didn't work.");
    await expect(page.getByRole("textbox", { name: "Invite code" })).toHaveAttribute("aria-invalid", "true");
    expect(await db.user.count({ where: { email: stranger.email } })).toBe(0);

    // A taken email: the account isn't made, the invite's use is given back, and the code stays.
    const invite = await makeInvite({ maxUses: 1 });
    const taken = newAccount();
    emails.push(taken.email);
    await db.user.create({ data: { email: taken.email, handle: taken.handle, passwordHash: "x" } });
    await page.goto(`/signup?invite=${invite.code.toLowerCase()}`);
    await expect(page.getByRole("textbox", { name: "Invite code" })).toHaveValue(invite.code);
    await fillSignup(page, { ...newAccount(), email: taken.email });
    await expect(page.locator("#auth-error")).toHaveText("Email or handle is already registered.");
    await expect(page.getByRole("textbox", { name: "Invite code" })).toHaveValue(invite.code);
    expect((await db.invite.findUniqueOrThrow({ where: { id: invite.id } })).usedCount).toBe(0);
  });

  test("used-up, expired and revoked codes are refused; open sign-up asks for none", async ({ page }) => {
    await setMode("invite");
    const refused = [
      await makeInvite({ maxUses: 1, usedCount: 1 }),
      await makeInvite({ maxUses: 5, expiresAt: new Date(Date.now() - 60_000) }),
      await makeInvite({ maxUses: 5, revokedAt: new Date() }),
    ];
    for (const invite of refused) {
      const account = newAccount();
      emails.push(account.email);
      await page.goto(`/signup?invite=${invite.code}`);
      await fillSignup(page, account);
      await expect(page.locator("#auth-error")).toContainText("That invite code didn't work.");
      expect(await db.user.count({ where: { email: account.email } })).toBe(0);
    }
    expect((await db.invite.findUniqueOrThrow({ where: { id: refused[0].id } })).usedCount).toBe(1);

    await setMode("open");
    await page.goto("/signup");
    await expect(page.getByRole("heading", { level: 1, name: "Join FRAMEWISE" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Invite code" })).toHaveCount(0);
  });

  test("only administrators can open the invites page", async ({ page }) => {
    await setMode("open");
    expect((await page.goto("/admin/invites"))?.status()).toBe(404);
    const member = newAccount();
    emails.push(member.email);
    await page.goto("/signup");
    await fillSignup(page, member);
    await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
    expect((await page.goto("/admin/invites"))?.status()).toBe(404);
  });

  for (const theme of ["dark", "light"] as const) {
    test(`invites and invite sign-up pass WCAG A/AA checks in ${theme}`, async ({ page, context, browser }, testInfo: TestInfo) => {
      await context.addCookies([{ name: "fw_theme", value: theme, url: BASE }]);
      await admin(page);
      await makeInvite({ maxUses: 3 });
      await makeInvite({ maxUses: 1, revokedAt: new Date() });
      await setMode("invite");
      const visitorContext = await browser.newContext();
      await visitorContext.addCookies([{ name: "fw_theme", value: theme, url: BASE }]);
      const visitor = await visitorContext.newPage();
      for (const width of [1280, 360]) {
        for (const [who, route] of [[page, "/admin/invites"], [visitor, "/signup?error=invite"]] as const) {
          await who.setViewportSize({ width, height: 900 });
          expect((await who.goto(route))?.status()).toBe(200);
          const result = await new AxeBuilder({ page: who }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
          await testInfo.attach(`invites-${theme}-${width}-${route.replace(/\W+/g, "-")}.json`, { body: Buffer.from(JSON.stringify(result.violations, null, 2)), contentType: "application/json" });
          expect(result.violations, `${route} at ${width}px`).toEqual([]);
        }
      }
      await visitorContext.close();
    });
  }
});
