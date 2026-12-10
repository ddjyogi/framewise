import "server-only";
import { notFound } from "next/navigation";
import { booksEnabled } from "@/lib/features";

/** Book pages and actions answer 404 while books are switched off. */
export function requireBooks(): void {
  if (!booksEnabled()) notFound();
}
