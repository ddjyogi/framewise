import { requireBooks } from "@/lib/features-server";

// Books are switched off until Phase 2 (FRAMEWISE_BOOKS_ENABLED=1 turns them on).
export default function BooksSwitch({ children }: { children: React.ReactNode }) {
  requireBooks();
  return children;
}
