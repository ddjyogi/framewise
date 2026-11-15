// M6.0 site header: navigation model shared by the server header and client links.
// Pure data and functions only, so role rules and active-state matching are unit-tested.
import { canModerateRole } from "./permissions";

export type IconName =
  | "search" | "chevron" | "film" | "book" | "compass" | "pen" | "bookmark" | "shelf"
  | "star" | "chart" | "user" | "settings" | "logout" | "shield" | "flag" | "import"
  | "award" | "home" | "grid" | "sparkle" | "library";

export type NavItem = {
  href: string;
  label: string;
  /** Path prefixes that make this item the current section. */
  match: string[];
  /** Match the first prefix exactly instead of as a prefix. */
  exact?: boolean;
  icon?: IconName;
};

export const PRIMARY_NAV: NavItem[] = [
  { href: "/movies", label: "Films", match: ["/movies", "/compare", "/people"], icon: "film" },
  { href: "/books", label: "Books", match: ["/books"], icon: "book" },
  { href: "/discover", label: "Discover", match: ["/discover", "/genres"], icon: "compass" },
  { href: "/reviews", label: "Critics", match: ["/reviews", "/authors"], icon: "pen" },
];

/** Phone bottom tabs. Guests get Critics in place of Library (which needs an account). */
export function tabNav(signedIn: boolean): NavItem[] {
  const [films, books, discover, critics] = PRIMARY_NAV;
  return [
    { href: "/", label: "Home", match: ["/"], exact: true, icon: "home" },
    films,
    books,
    discover,
    signedIn
      ? { href: "/library", label: "Library", match: ["/library", "/watchlist", "/bookshelf", "/me"], icon: "library" }
      : critics,
  ];
}

export function isActivePath(pathname: string, item: Pick<NavItem, "match" | "exact">): boolean {
  if (item.exact) return pathname === item.match[0];
  return item.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export type MenuItem = { href: string; label: string; icon: IconName; hint?: string; count?: number };
export type MenuSection = { label: string; items: MenuItem[] };

export const ACCOUNT_SECTIONS: MenuSection[] = [
  {
    label: "Library",
    items: [
      { href: "/watchlist", label: "Watchlist", icon: "bookmark", hint: "Films" },
      { href: "/bookshelf", label: "Bookshelf", icon: "shelf", hint: "Books" },
      { href: "/me/ratings", label: "Ratings", icon: "star", hint: "Films" },
      { href: "/me/reviews", label: "Reviews", icon: "pen", hint: "Films" },
    ],
  },
  {
    label: "For you",
    items: [
      { href: "/me", label: "Film activity", icon: "chart" },
      { href: "/me/reading", label: "Reading insights", icon: "chart" },
      { href: "/discover/for-you", label: "Recommendations", icon: "sparkle" },
    ],
  },
];

export type WorkspaceQueues = { filmReports: number; bookReports: number; articlesInReview: number };
export const EMPTY_QUEUES: WorkspaceQueues = { filmReports: 0, bookReports: 0, articlesInReview: 0 };

const writesEditorial = (role: string) => role === "CONTRIBUTOR" || role === "EDITOR" || role === "ADMIN";
const editsEditorial = (role: string) => role === "EDITOR" || role === "ADMIN";

/** Staff tools, filtered to exactly what each role may open today. Empty for members. */
export function workspaceSections(role: string, queues: WorkspaceQueues = EMPTY_QUEUES): MenuSection[] {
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
        { href: "/admin/books#book-reports", label: "Book review reports", icon: "flag", count: queues.bookReports },
      ],
    });
    const catalogue: MenuItem[] = [];
    if (role === "ADMIN") catalogue.push({ href: "/admin/catalog", label: "Import films", icon: "import", hint: "TMDB" });
    catalogue.push({ href: "/admin/books", label: "Manage books", icon: "book" });
    if (role === "ADMIN") catalogue.push({ href: "/admin/curation", label: "Editor's picks", icon: "award" });
    sections.push({ label: "Catalogue", items: catalogue });
  }
  return sections;
}

export const hasWorkspace = (role: string) => workspaceSections(role).length > 0;
export const hasAdminHome = (role: string) => role === "ADMIN";

/** Total items waiting for this role: drives the dot on the Workspace button. */
export function waitingCount(role: string, queues: WorkspaceQueues): number {
  return workspaceSections(role, queues)
    .flatMap((section) => section.items)
    .reduce((sum, item) => sum + (item.count ?? 0), 0);
}
