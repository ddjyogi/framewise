-- M4.0: additive watchlist organization. Existing saves stay WANT_TO_WATCH.
-- No account, rating, review or editorial data is deleted or rewritten.
CREATE TYPE "WatchlistState" AS ENUM ('WANT_TO_WATCH', 'WATCHED');

ALTER TABLE "WatchlistEntry"
  ADD COLUMN "state" "WatchlistState" NOT NULL DEFAULT 'WANT_TO_WATCH',
  ADD COLUMN "watchedAt" TIMESTAMP(3),
  ADD COLUMN "note" VARCHAR(280),
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "WatchlistEntry_userId_state_createdAt_idx"
  ON "WatchlistEntry" ("userId", "state", "createdAt");
