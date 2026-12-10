/**
 * Feature switches read from the server environment at request time.
 *
 * Books return in Phase 2, rebuilt on the shared Work foundation. Until then every book
 * page, link and action is off unless FRAMEWISE_BOOKS_ENABLED=1. The browser tests turn
 * books on so the existing book code stays covered until it moves.
 */
export function booksEnabled(): boolean {
  return process.env.FRAMEWISE_BOOKS_ENABLED === "1";
}

/** Where site-wide search goes: the film catalogue while books are off. */
export function searchPath(books = booksEnabled()): "/discover/stories" | "/movies" {
  return books ? "/discover/stories" : "/movies";
}
