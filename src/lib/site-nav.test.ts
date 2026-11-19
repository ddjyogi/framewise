import { describe, expect, it } from "vitest";
import { PRIMARY_NAV, hasAdminHome, hasWorkspace, isActivePath, primaryNav, tabNav, waitingCount, workspaceSections } from "./site-nav";

const labels = (role: string) => workspaceSections(role).flatMap((section) => section.items.map((item) => item.label));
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
});

describe("waiting count", () => {
  const queues = { filmReports: 2, bookReports: 1, articlesInReview: 3 };
  it("counts only queues the role can act on", () => {
    expect(waitingCount("ADMIN", queues)).toBe(6);
    expect(waitingCount("MODERATOR", queues)).toBe(3);
    expect(waitingCount("EDITOR", queues)).toBe(3);
    expect(waitingCount("CONTRIBUTOR", queues)).toBe(0);
    expect(waitingCount("MEMBER", queues)).toBe(0);
  });
});
