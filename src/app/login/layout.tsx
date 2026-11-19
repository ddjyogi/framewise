import type { Metadata } from "next";

// Authenticated, editorial workflow and account pages are never indexable.
export const metadata: Metadata = { title: "Sign in | FRAMEWISE", robots: { index: false, follow: false } };

export default function PrivatePageLayout({ children }: { children: React.ReactNode }) {
  return children;
}
