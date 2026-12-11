import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

function isbn13FromNine(nine: string) {
  const prefix = `978${nine}`;
  const sum = prefix.split("").reduce((value, digit, i) => value + Number(digit) * (i % 2 ? 3 : 1), 0);
  return `${prefix}${(10 - sum % 10) % 10}`;
}
function isbn10FromNine(nine: string) {
  const sum = nine.split("").reduce((value, digit, i) => value + Number(digit) * (10 - i), 0);
  const check = (11 - sum % 11) % 11;
  return `${nine}${check === 10 ? "X" : check}`;
}

test("M5.1: lookup avoids duplicate editions, and manual ISBN-10 creates one attributed-safe edition", async ({ page }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const suffix = randomUUID().slice(0, 8);
  const email = `m51_${suffix}@example.invalid`;
  const handle = `m51_${suffix}`;
  const password = `Framewise-Test-${suffix}!`;
  const existingIsbn = isbn13FromNine(String(randomInt(0, 1e9)).padStart(9, "0"));
  const newNine = String(randomInt(0, 1e9)).padStart(9, "0");
  const newIsbn10 = isbn10FromNine(newNine);
  const newIsbn13 = isbn13FromNine(newNine);
  const existing = await prisma.book.create({ data: {
    slug: `m51-existing-${suffix}`, workKey: randomUUID(), title: `M5.1 Existing ${suffix}`, authorNames: ["Original author"],
    authorSearchText: "Original author", summary: "A book entered before the ISBN lookup feature was added.", editions: { create: { isbn13: existingIsbn } },
  } });
  let createdId: string | undefined;
  try {
    await page.goto("/signup");
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await page.getByRole("textbox", { name: "Handle" }).fill(handle);
    await page.getByLabel(/Password/).fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
    await prisma.user.update({ where: { email }, data: { role: "ADMIN" } });

    await page.goto(`/admin/books?isbn=${existingIsbn}`);
    await expect(page.getByRole("status").filter({ hasText: "already linked" })).toBeVisible();
    await expect(page.getByRole("link", { name: existing.title })).toBeVisible();
    await page.goto("/admin/books?isbn=definitely-not-an-isbn");
    await expect(page.getByRole("status").filter({ hasText: "valid ISBN" })).toBeVisible();

    await page.goto("/admin/books");
    const title = `M5.1 Imported Manually ${suffix}`;
    await page.getByLabel("Title").fill(title);
    await page.getByLabel(/Authors \(comma-separated\)/).fill("Independent writer");
    await page.getByLabel(/Summary \(20/).fill("An original editorial description that is sufficiently long for validation.");
    await page.getByLabel(/ISBN-13 or ISBN-10/).fill(newIsbn10);
    await page.getByLabel("Publisher").fill("Example Publisher");
    await page.getByLabel("Publication date").fill("September 2024");
    await page.getByLabel("Publication year").fill("2024");
    await page.getByLabel(/Language code/).fill("eng");
    await page.getByLabel("Page count").fill("240");
    await page.getByRole("button", { name: "Add book to catalogue" }).click();
    await expect(page).toHaveURL(/\/books\/[^/?]+\?notice=added/);
    const created = await prisma.book.findFirstOrThrow({ where: { title }, include: { editions: true } });
    createdId = created.id;
    expect(created.editions).toHaveLength(1);
    expect(created.editions[0]).toMatchObject({ isbn13: newIsbn13, publisher: "Example Publisher", publicationDate: "September 2024",
      publicationYear: 2024, languageCode: "eng", pageCount: 240, metadataSource: null });
    expect(created.coverId).toBeNull();
    await page.goto(`/books?q=${newIsbn10}`);
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await page.goto(`/books/${created.slug}`);
    await page.getByText("Edition details").click();
    await expect(page.getByText(`ISBN-13 ${newIsbn13}`, { exact: false })).toBeVisible();
    // Changing the work title may not claim an ISBN already attached to this book.
    await page.goto("/admin/books");
    await page.getByLabel("Title").fill(`M5.1 Duplicate Attempt ${suffix}`);
    await page.getByLabel(/Authors \(comma-separated\)/).fill("Another writer");
    await page.getByLabel(/Summary \(20/).fill("Another independent summary that must not create a duplicate edition.");
    await page.getByLabel(/ISBN-13 or ISBN-10/).fill(newIsbn13);
    await page.getByRole("button", { name: "Add book to catalogue" }).click();
    await expect(page).toHaveURL(/\/admin\/books\?notice=duplicate/);
    expect(await prisma.bookEdition.count({ where: { isbn13: newIsbn13 } })).toBe(1);
  } finally {
    if (createdId) await prisma.book.delete({ where: { id: createdId } });
    await prisma.book.delete({ where: { id: existing.id } });
    await prisma.$disconnect();
  }
});
