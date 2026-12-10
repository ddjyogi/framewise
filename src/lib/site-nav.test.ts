import { describe, expect, it } from "vitest";
import { PRIMARY_NAV, accountSections, hasAdminHome, hasWorkspace, isActivePath, primaryNav, tabNav, waitingCount, workspaceSections } from "./site-nav";

const labels = (role: string, books = true) => workspaceSections(role, undefined, books).flatMap((section) => section.items.map((item) => item.label));
const explore = PRIMARY_NAV[0];
const reviews = PRIMARY_NAV[1];

describe("site navigation active state", () => {
  it("marks a section active on its own pages and children", () => {
    expect(isActivePath("/movies", explore)).toBe(true);
    expect(isActivePath("/movies/arrival-2016", explore)).toBe(true);
    expect(isActivePath("/compare", explore)).toBe(true);
    expect(isActivePath("/books/community", explore)).toBe(true);
  });
  it("does not confuse /bookshelf with /books", () => {
    expect(isActivePath("/bookshelf", explore)).toBe(false);
    expect(isActivePath("/authors", reviews)).toBe(true);
  });
  it("matches Home exactly", () => {
    const home = tabNav(false)[0];
    expect(isActivePath("/", home)).toBe(true);
    expect(isActivePath("/movies", home)).toBe(false);
  });
  it("keeps account creation visible for guests and Library visible for members", () => {
    expect(tabNav(false).map((t) => t.label)).toEqual(["Home", "Explore", "Reviews", "Join"]);
    expect(tabNav(true).map((t) => t.label)).toEqual(["Home", "Explore", "Reviews", "Library"]);
    expect(primaryNav(false).map((t) => t.label)).toEqual(["Explore", "Reviews"]);
    expect(primaryNav(true).map((t) => t.label)).toEqual(["Explore", "Reviews", "Library"]);
    expect(isActivePath("/watchlist", tabNav(true)[3])).toBe(true);
  });
});

describe("workspace menu follows existing permissions", () => {
  it("is empty for members", () => {
    expect(workspaceSections("MEMBER")).toEqual([]);
    expect(hasWorkspace("MEMBER")).toBe(false);
  });
  it("gives contributors and editors editorial tools only", () => {
    expect(labels("CONTRIBUTOR")).toEqual(["Studio", "Writer profile"]);
    expect(labels("EDITOR")).toEqual(["Studio", "Writer profile"]);
  });
  it("gives moderators moderation and book management, not film import or picks", () => {
    expect(labels("MODERATOR")).toEqual(["Film review reports", "Book review reports", "Manage books"]);
  });
  it("gives admins everything and the admin home", () => {
    expect(labels("ADMIN")).toEqual([
      "Studio", "Writer profile", "Film review reports", "Book review reports", "Import films", "Manage books", "Editor's picks",
    ]);
    expect(hasAdminHome("ADMIN")).toBe(true);
    expect(hasAdminHome("MODERATOR")).toBe(false);
  });
  it("leaves out every book tool while books are switched off", () => {
    expect(labels("MODERATOR", false)).toEqual(["Film review reports"]);
    expect(labels("ADMIN", false)).toEqual(["Studio", "Writer profile", "Film review reports", "Import films", "Editor's picks"]);
    expect(hasWorkspace("MODERATOR")).toBe(true);
  });
});

describe("account menu", () => {
  const hrefs = (books: boolean) => accountSections(books).flatMap((section) => section.items.map((item) => item.href));
  it("links only to film pages while books are off", () => {
    expect(hrefs(false)).toEqual(["/watchlist", "/me/ratings", "/me/reviews", "/me"]);
  });
  it("adds the bookshelf, reading insights and cross-media picks when books are on", () => {
    expect(hrefs(true)).toEqual(["/watchlist", "/bookshelf", "/me/ratings", "/me/reviews", "/me", "/me/reading", "/discover/for-you"]);
  });
});

describe("waiting count", () => {
  const queues = { filmReports: 2, bookReports: 1, articlesInReview: 3 };
  it("counts only queues the role can act on", () => {
    expect(waitingCount("ADMIN", queues, true)).toBe(6);
    expect(waitingCount("MODERATOR", queues, true)).toBe(3);
    expect(waitingCount("EDITOR", queues, true)).toBe(3);
    expect(waitingCount("CONTRIBUTOR", queues, true)).toBe(0);
    expect(waitingCount("MEMBER", queues, true)).toBe(0);
  });
  it("ignores book reports while books are off", () => {
    expect(waitingCount("ADMIN", queues)).toBe(5);
    expect(waitingCount("MODERATOR", queues)).toBe(2);
  });
});
