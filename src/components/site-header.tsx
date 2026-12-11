import Link from "next/link";
import { logout } from "@/app/actions";
import { db } from "@/lib/db";
import {
  accountSections,
  EMPTY_QUEUES,
  hasAdminHome,
  primaryNav,
  tabNav,
  waitingCount,
  workspaceSections,
  type MenuSection,
  type WorkspaceQueues,
} from "@/lib/site-nav";
import { HeaderEnhancer, NavLinks } from "./site-nav-client";
import { SiteIcon } from "./site-icons";
import { ThemeMenuChoice, ThemeToggle } from "./theme-controls";
import { booksEnabled, searchPath } from "@/lib/features";
import type { Theme } from "@/lib/theme";

type HeaderUser = { id: string; handle: string; role: string } | null;

// Counts are fetched only for staff, and only for queues their role can act on.
async function queuesFor(role: string, books: boolean): Promise<WorkspaceQueues> {
  const moderates = role === "MODERATOR" || role === "ADMIN";
  const editsEditorial = role === "EDITOR" || role === "ADMIN";
  if (!moderates && !editsEditorial) return EMPTY_QUEUES;
  const [filmReports, bookReports, articlesInReview] = await Promise.all([
    moderates ? db.reviewReport.count({ where: { status: "OPEN" } }) : 0,
    moderates && books ? db.bookReviewReport.count({ where: { status: "OPEN" } }) : 0,
    editsEditorial ? db.editorialArticle.count({ where: { status: "IN_REVIEW" } }) : 0,
  ]);
  return { filmReports, bookReports, articlesInReview };
}

function MenuSections({ sections, idPrefix }: { sections: MenuSection[]; idPrefix: string }) {
  return (
    <>
      {sections.map((section, index) => {
        const labelId = `${idPrefix}-${index}`;
        return (
          <div key={section.label} className="siteMenuSection">
            <p className="siteMenuLabel" id={labelId}>{section.label}</p>
            <ul aria-labelledby={labelId}>
              {section.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="siteMenuItem">
                    <SiteIcon name={item.icon} />
                    <span>{item.label}</span>
                    {item.count ? (
                      <span className="siteCount">
                        {item.count}
                        <span className="srOnly"> waiting</span>
                      </span>
                    ) : item.hint ? (
                      <span className="siteMenuHint">{item.hint}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}

function AdminHomeLink() {
  return (
    <Link href="/admin" className="siteMenuItem siteMenuItemAccent">
      <SiteIcon name="grid" />
      <span>Admin home</span>
      <span className="siteMenuHint">All queues</span>
    </Link>
  );
}

/** The FRAMEWISE mark: three lime frames leaning forward. */
function BrandMark() {
  return (
    <svg className="siteBrandMark" aria-hidden="true" focusable="false" width="24" height="22" viewBox="0 0 26 22">
      <path d="M6 0h5L5 22H0zM14 0h5l-6 22H8zM22 0h4l-6 22h-4z" fill="currentColor" />
    </svg>
  );
}

export async function SiteHeader({ user, theme }: { user: HeaderUser; theme: Theme }) {
  const books = booksEnabled();
  const search = searchPath(books);
  const searchLabel = books ? "Search films and books" : "Search films";
  const queues = user ? await queuesFor(user.role, books) : EMPTY_QUEUES;
  const workspace = user ? workspaceSections(user.role, queues, books) : [];
  const waiting = user ? waitingCount(user.role, queues, books) : 0;
  const initial = user ? user.handle.charAt(0).toUpperCase() : "";

  return (
    <header className="siteHeader">
      <HeaderEnhancer />
      <div className="siteHeaderInner">
        <Link className="siteBrand" href="/" aria-label="FRAMEWISE home">
          <BrandMark />
          <span className="siteBrandName">FRAMEWISE<span className="siteBrandDot">.</span></span>
        </Link>
        <NavLinks items={primaryNav(Boolean(user), books)} label="Main navigation" className="siteNav" />
        <div className="siteSpacer" />
        <form role="search" action={search} method="get" className="siteSearch">
          <label htmlFor="site-search" className="srOnly">Search FRAMEWISE</label>
          <SiteIcon name="search" size={16} />
          <input id="site-search" type="search" name="q" maxLength={80} placeholder={searchLabel} autoComplete="off" />
          <kbd aria-hidden="true">/</kbd>
        </form>
        <Link href={search} className="siteIconLink siteSearchIcon" aria-label={searchLabel}>
          <SiteIcon name="search" size={22} />
        </Link>
        {user && (
          <Link href="/rate" className="button siteRate">
            <SiteIcon name="star" size={16} />
            Rate a film
          </Link>
        )}
        <ThemeToggle theme={theme} />

        {!user && (
          <div className="siteAuth">
            <Link href="/login" className="siteSignIn">Sign in</Link>
            <Link href="/signup" className="button siteJoin">Join FRAMEWISE</Link>
          </div>
        )}

        {user && workspace.length > 0 && (
          <details className="siteMenu siteWorkspace" data-header-menu="workspace">
            <summary className="siteMenuTrigger siteWorkspaceTrigger">
              <SiteIcon name="grid" size={16} />
              <span className="siteWorkspaceLabel">Workspace</span>
              {waiting > 0 && (
                <>
                  <span className="siteDot" aria-hidden="true" />
                  <span className="srOnly">({waiting} waiting)</span>
                </>
              )}
              <SiteIcon name="chevron" size={16} />
            </summary>
            <div className="siteMenuPanel siteMenuPanelWide">
              <MenuSections sections={workspace} idPrefix="ws" />
              {hasAdminHome(user.role) && (
                <>
                  <hr className="siteMenuDivider" />
                  <AdminHomeLink />
                </>
              )}
            </div>
          </details>
        )}

        {user && (
          <details className="siteMenu" data-header-menu="account" data-account-menu="">
            <summary className="siteMenuTrigger siteAccountTrigger">
              <span className="srOnly">Account menu for </span>
              <span className="siteAvatar" aria-hidden="true">{initial}</span>
              <span className="siteHandle">@{user.handle}</span>
              <SiteIcon name="chevron" size={16} />
            </summary>
            <div className="siteMenuPanel">
              <div className="siteMenuIdentity">
                <span className="siteAvatar siteAvatarLarge" aria-hidden="true">{initial}</span>
                <div>
                  <strong>@{user.handle}</strong>
                  <Link href={`/members/${user.handle}`}>View public profile</Link>
                </div>
              </div>
              <hr className="siteMenuDivider" />
              <ThemeMenuChoice theme={theme} />
              <hr className="siteMenuDivider" />
              <MenuSections sections={accountSections(books)} idPrefix="acct" />
              {workspace.length > 0 && (
                <div className="siteMobileOnly">
                  <hr className="siteMenuDivider" />
                  <MenuSections sections={[{ label: "Workspace", items: workspace.flatMap((s) => s.items) }]} idPrefix="acct-ws" />
                  {hasAdminHome(user.role) && <AdminHomeLink />}
                </div>
              )}
              <hr className="siteMenuDivider" />
              <Link href="/me/profile" className="siteMenuItem">
                <SiteIcon name="settings" />
                <span>Profile &amp; settings</span>
              </Link>
              <form action={logout}>
                <button type="submit" className="siteMenuItem">
                  <SiteIcon name="logout" />
                  <span>Sign out</span>
                </button>
              </form>
            </div>
          </details>
        )}
      </div>
      <NavLinks items={tabNav(Boolean(user))} label="Main navigation" className="siteTabs" withIcons />
    </header>
  );
}
