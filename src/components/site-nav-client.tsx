"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isActivePath, type NavItem } from "@/lib/site-nav";
import { SiteIcon } from "./site-icons";

/** Section links with aria-current on the section the visitor is in. */
export function NavLinks({ items, label, className, withIcons = false }: {
  items: NavItem[];
  label: string;
  className: string;
  withIcons?: boolean;
}) {
  const pathname = usePathname() ?? "/";
  return (
    <nav aria-label={label} className={className}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={isActivePath(pathname, item) ? "page" : undefined}>
          {withIcons && item.icon ? <SiteIcon name={item.icon} size={22} /> : null}
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

const MENU_SELECTOR = "details[data-header-menu]";

function openMenus(): HTMLDetailsElement[] {
  return Array.from(document.querySelectorAll<HTMLDetailsElement>(`${MENU_SELECTOR}[open]`));
}

/**
 * Progressive enhancement for the header's <details> menus (they open and close without JavaScript):
 * one menu open at a time, close on outside click, Escape, link click or navigation,
 * and "/" focuses the header search.
 */
export function HeaderEnhancer() {
  const pathname = usePathname();

  useEffect(() => {
    for (const menu of openMenus()) menu.open = false;
  }, [pathname]);

  useEffect(() => {
    function onToggle(event: Event) {
      const target = event.target;
      if (!(target instanceof HTMLDetailsElement) || !target.matches(MENU_SELECTOR) || !target.open) return;
      for (const menu of openMenus()) if (menu !== target) menu.open = false;
    }
    function onClick(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target : null;
      for (const menu of openMenus()) {
        if (!target || !menu.contains(target)) menu.open = false;
        else if (target.closest("a")) menu.open = false;
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        for (const menu of openMenus()) {
          menu.open = false;
          menu.querySelector<HTMLElement>("summary")?.focus();
        }
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) return;
      const search = document.getElementById("site-search");
      if (search instanceof HTMLInputElement && search.offsetParent !== null) {
        event.preventDefault();
        search.focus();
      }
    }
    document.addEventListener("toggle", onToggle, true);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("toggle", onToggle, true);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return null;
}
