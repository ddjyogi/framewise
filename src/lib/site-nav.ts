// M6.0 site header: navigation model shared by the server header and client links.
// Pure data and functions only, so role rules and active-state matching are unit-tested.
import { canModerateRole } from "./permissions";

export type IconName =
  | "search" | "chevron" | "film" | "book" | "compass" | "pen" | "bookmark" | "shelf"
  | "star" | "chart" | "user" | "settings" | "logout" | "shield" | "flag" | "import"
  | "award" | "home" | "grid" | "sparkle" | "library"
  | "heart" | "split" | "thumb" | "thumbDown" | "bolt" | "play" | "arrow" | "check" | "eye" | "close";

export type NavItem = {
  href: string;
  label: string;
  /** Path prefixes that make this item the current section. */
  match: string[];
  /** Match the first prefix exactly instead of as a prefix. */
  exact?: boolean;
  icon?: IconName;
};

const FILMS_NAV: NavItem = {
  href: "/movies",
  label: "Films",
  match: ["/movies", "/discover", "/genres", "/compare", "/people"],
  icon: "film",
};

const CRITICS_NAV: NavItem = {
  href: "/reviews",
  label: "Critic reviews",
  match: ["/reviews", "/authors"],
  icon: "pen",
};

const BOOKS_NAV: NavItem = {
  href: "/books",
  label: "Books",
  match: ["/books"],
  icon: "book",
};

const LIBRARY_NAV: NavItem = {
  href: "/library",
  label: "Library",
  match: ["/library", "/watchlist", "/bookshelf", "/me"],
  icon: "library",
};

/** Step 2.3 header: films first, then critics. Books join only while they are switched on. */
export const PRIMARY_NAV: NavItem[] = [FILMS_NAV, CRITICS_NAV];

export function primaryNav(signedIn: boolean, books = false): NavItem[] {
  return [...PRIMARY_NAV, ...(books ? [BOOKS_NAV] : []), ...(signedIn ? [LIBRARY_NAV] : [])];
}

/** Phone tabs keep account creation discoverable instead of hiding it with the desktop button. */
export function tabNav(signedIn: boolean): NavItem[] {
  return [
    { href: "/", label: "Home", match: ["/"], exact: true, icon: "home" },
    FILMS_NAV,
    { ...CRITICS_NAV, label: "Critics" },
    signedIn
      ? LIBRARY_NAV
      : { href: "/signup", label: "Join", match: ["/signup"], exact: true, icon: "user" },
  ];
}

export function isActivePath(pathname: string, item: Pick<NavItem, "match" | "exact">): boolean {
  if (item.exact) return pathname === item.match[0];
  return item.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export type MenuItem = { href: string; label: string; icon: IconName; hint?: string; count?: number };
export type MenuSection = { label: string; items: MenuItem[] };

/** Book items appear only while books are switched on (see lib/features.ts). */
export function accountSections(books: boolean): MenuSection[] {
  return [
    {
      label: "Library",
      items: [
        { href: "/watchlist", label: "Watchlist", icon: "bookmark", hint: "Films" },
        ...(books ? [{ href: "/bookshelf", label: "Bookshelf", icon: "shelf", hint: "Books" } satisfies MenuItem] : []),
        { href: "/me/ratings", label: "Ratings", icon: "star", hint: "Films" },
        { href: "/me/reviews", label: "Reviews", icon: "pen", hint: "Films" },
      ],
    },
    {
      label: "For you",
      items: [
        { href: "/me", label: "Film activity", icon: "chart" },
        ...(books
          ? [
              { href: "/me/reading", label: "Reading insights", icon: "chart" } satisfies MenuItem,
              { href: "/discover/for-you", label: "Recommendations", icon: "sparkle" } satisfies MenuItem,
            ]
          : []),
      ],
    },
  ];
}

export type WorkspaceQueues = { filmReports: number; bookReports: number; articlesInReview: number };
export const EMPTY_QUEUES: WorkspaceQueues = { filmReports: 0, bookReports: 0, articlesInReview: 0 };

const writesEditorial = (role: string) => role === "CONTRIBUTOR" || role === "EDITOR" || role === "ADMIN";
const editsEditorial = (role: string) => role === "EDITOR" || role === "ADMIN";

/** Staff tools, filtered to exactly what each role may open today. Empty for members. */
export function workspaceSections(role: string, queues: WorkspaceQueues = EMPTY_QUEUES, books = false): MenuSection[] {
  const sections: MenuSection[] = [];
  if (writesEditorial(role)) {
    sections.push({
      label: "Editorial",
      items: [
        {
          href: "/studio",
          label: "Studio",
          icon: "pen",
          hint: editsEditorial(role) ? "Review queue" : "Your drafts",
          count: editsEditorial(role) ? queues.articlesInReview : undefined,
        },
        { href: "/studio/profile", label: "Writer profile", icon: "user" },
      ],
    });
  }
  if (canModerateRole(role)) {
    sections.push({
      label: "Moderation",
      items: [
        { href: "/admin/moderation", label: "Film review reports", icon: "flag", count: queues.filmReports },
        ...(books ? [{ href: "/admin/books#book-reports", label: "Book review reports", icon: "flag", count: queues.bookReports } satisfies MenuItem] : []),
      ],
    });
    const catalogue: MenuItem[] = [];
    if (role === "ADMIN") catalogue.push({ href: "/admin/catalog", label: "Import films", icon: "import", hint: "TMDB" });
    if (books) catalogue.push({ href: "/admin/books", label: "Manage books", icon: "book" });
    if (role === "ADMIN") catalogue.push({ href: "/admin/curation", label: "Editor's picks", icon: "award" });
    if (catalogue.length) sections.push({ label: "Catalogue", items: catalogue });
    if (role === "ADMIN") sections.push({ label: "Members", items: [{ href: "/admin/invites", label: "Invites", icon: "user", hint: "Closed test" }] });
  }
  return sections;
}

export const hasWorkspace = (role: string) => workspaceSections(role).length > 0;
export const hasAdminHome = (role: string) => role === "ADMIN";

/** Total items waiting for this role: drives the dot on the Workspace button. */
export function waitingCount(role: string, queues: WorkspaceQueues, books = false): number {
  return workspaceSections(role, queues, books)
    .flatMap((section) => section.items)
    .reduce((sum, item) => sum + (item.count ?? 0), 0);
}
