-- FRAMEWISE M2: additive, nullable metadata columns. No changes to movie IDs or relations.
ALTER TABLE "Movie"
    ADD COLUMN "backdropUrl" TEXT,
    ADD COLUMN "tmdbId" INTEGER,
    ADD COLUMN "runtimeMinutes" INTEGER,
    ADD COLUMN "tagline" TEXT,
    ADD COLUMN "originalLanguage" TEXT,
    ADD COLUMN "tmdbLastSyncedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Movie_tmdbId_key" ON "Movie"("tmdbId");
