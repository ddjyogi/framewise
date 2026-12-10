-- M6.1 Shared Work foundation (data-preserving).
--
-- Films move from "Movie" into the shared "Work" table (mediaType = FILM) plus a
-- 1:1 "FilmDetails" table. Every film keeps its id, so ratings, reviews, report
-- and helpful-vote history, watchlist entries and critic articles carry over
-- unchanged; only the column name movieId becomes workId. The watchlist becomes
-- the media-neutral "LibraryEntry" (WANT_TO_WATCH -> WANT, WATCHED -> DONE).
-- Stored community aggregates are computed from existing data.
--
-- The resulting structure is identical to what `prisma migrate diff` produces
-- for schema.prisma; only the data handling differs (Prisma's own diff would
-- drop the film, rating, review and watchlist data).
--
-- Runs in one transaction: if any statement fails, nothing changes.

BEGIN;

-- Trigram search (catalogue search on Work.searchText). Available on standard
-- PostgreSQL and on mainstream managed PostgreSQL services.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "LibraryState" AS ENUM ('WANT', 'IN_PROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('FILM');

-- CreateTable
CREATE TABLE "Work" (
    "id" TEXT NOT NULL,
    "mediaType" "MediaType" NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "releaseYear" INTEGER,
    "releaseDate" DATE,
    "genres" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "originalLanguage" TEXT,
    "countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "imageUrl" TEXT,
    "backdropUrl" TEXT,
    "editorPick" BOOLEAN NOT NULL DEFAULT false,
    "searchText" TEXT NOT NULL DEFAULT '',
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "ratingSum" INTEGER NOT NULL DEFAULT 0,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Work_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilmDetails" (
    "workId" TEXT NOT NULL,
    "tmdbId" INTEGER,
    "director" TEXT NOT NULL,
    "runtimeMinutes" INTEGER,
    "tagline" TEXT,
    "castMembers" JSONB,
    "castSearchText" TEXT,
    "tmdbLastSyncedAt" TIMESTAMP(3),

    CONSTRAINT "FilmDetails_pkey" PRIMARY KEY ("workId")
);

-- CreateTable
CREATE TABLE "LibraryEntry" (
    "userId" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "state" "LibraryState" NOT NULL DEFAULT 'WANT',
    "finishedAt" TIMESTAMP(3),
    "note" VARCHAR(280),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryEntry_pkey" PRIMARY KEY ("userId","workId")
);

-- Copy films into Work + FilmDetails, keeping ids.
INSERT INTO "Work" (
    "id", "mediaType", "slug", "title", "summary", "releaseYear", "releaseDate",
    "genres", "originalLanguage", "countries", "imageUrl", "backdropUrl",
    "editorPick", "searchText", "createdAt", "updatedAt"
)
SELECT
    m."id", 'FILM', m."slug", m."title", m."synopsis", m."releaseYear", m."releaseDate",
    COALESCE(m."genres", ARRAY[]::TEXT[]), m."originalLanguage", COALESCE(m."originCountries", ARRAY[]::TEXT[]),
    m."posterUrl", m."backdropUrl", m."editorPick",
    lower(concat_ws(E'\n', m."title", m."synopsis", m."director", NULLIF(m."tagline", ''), NULLIF(m."castSearchText", ''))),
    m."createdAt", m."createdAt"
FROM "Movie" m;

INSERT INTO "FilmDetails" (
    "workId", "tmdbId", "director", "runtimeMinutes", "tagline", "castMembers", "castSearchText", "tmdbLastSyncedAt"
)
SELECT m."id", m."tmdbId", m."director", m."runtimeMinutes", m."tagline", m."castMembers", m."castSearchText", m."tmdbLastSyncedAt"
FROM "Movie" m;

-- Ratings: movieId -> workId (same values).
ALTER TABLE "Rating" DROP CONSTRAINT "Rating_movieId_fkey";
ALTER TABLE "Rating" RENAME COLUMN "movieId" TO "workId";
ALTER INDEX "Rating_movieId_idx" RENAME TO "Rating_workId_idx";
ALTER INDEX "Rating_userId_movieId_key" RENAME TO "Rating_userId_workId_key";

-- Reviews: movieId -> workId; index extended with createdAt for paginated lists.
ALTER TABLE "Review" DROP CONSTRAINT "Review_movieId_fkey";
ALTER TABLE "Review" RENAME COLUMN "movieId" TO "workId";
DROP INDEX "Review_movieId_status_idx";
ALTER INDEX "Review_userId_movieId_key" RENAME TO "Review_userId_workId_key";

-- Critic articles and their revisions: movieId -> workId.
ALTER TABLE "EditorialArticle" DROP CONSTRAINT "EditorialArticle_movieId_fkey";
ALTER TABLE "EditorialArticle" RENAME COLUMN "movieId" TO "workId";
DROP INDEX "EditorialArticle_movieId_status_publishAt_idx";
ALTER TABLE "EditorialRevision" RENAME COLUMN "movieId" TO "workId";

-- Watchlist -> LibraryEntry.
INSERT INTO "LibraryEntry" ("userId", "workId", "state", "finishedAt", "note", "createdAt", "updatedAt")
SELECT
    w."userId", w."movieId",
    CASE w."state" WHEN 'WATCHED' THEN 'DONE'::"LibraryState" ELSE 'WANT'::"LibraryState" END,
    w."watchedAt", w."note", w."createdAt", w."updatedAt"
FROM "WatchlistEntry" w;

DROP TABLE "WatchlistEntry";
DROP TYPE "WatchlistState";
DROP TABLE "Movie";

-- Stored community aggregates from existing data (same rule as the app:
-- a member's rating is excluded while their review of that work is hidden).
UPDATE "Work" w
SET "ratingCount" = s."count", "ratingSum" = s."total"
FROM (
    SELECT r."workId", COUNT(*)::INTEGER AS "count", SUM(r."score")::INTEGER AS "total"
    FROM "Rating" r
    WHERE NOT EXISTS (
        SELECT 1 FROM "Review" v
        WHERE v."workId" = r."workId" AND v."userId" = r."userId" AND v."status" = 'HIDDEN'
    )
    GROUP BY r."workId"
) s
WHERE w."id" = s."workId";

UPDATE "Work" w
SET "reviewCount" = s."count"
FROM (
    SELECT "workId", COUNT(*)::INTEGER AS "count"
    FROM "Review"
    WHERE "status" = 'VISIBLE'
    GROUP BY "workId"
) s
WHERE w."id" = s."workId";

-- CreateIndex
CREATE UNIQUE INDEX "Work_slug_key" ON "Work"("slug");

-- CreateIndex
CREATE INDEX "Work_mediaType_createdAt_idx" ON "Work"("mediaType", "createdAt");

-- CreateIndex
CREATE INDEX "Work_mediaType_title_idx" ON "Work"("mediaType", "title");

-- CreateIndex
CREATE INDEX "Work_mediaType_editorPick_idx" ON "Work"("mediaType", "editorPick");

-- CreateIndex
CREATE INDEX "Work_mediaType_releaseYear_idx" ON "Work"("mediaType", "releaseYear");

-- CreateIndex
CREATE INDEX "Work_mediaType_releaseDate_idx" ON "Work"("mediaType", "releaseDate");

-- CreateIndex
CREATE INDEX "Work_searchText_trgm_idx" ON "Work" USING GIN ("searchText" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "FilmDetails_tmdbId_key" ON "FilmDetails"("tmdbId");

-- CreateIndex
CREATE INDEX "LibraryEntry_userId_state_createdAt_idx" ON "LibraryEntry"("userId", "state", "createdAt");

-- CreateIndex
CREATE INDEX "LibraryEntry_workId_idx" ON "LibraryEntry"("workId");

-- CreateIndex
CREATE INDEX "Review_workId_status_createdAt_idx" ON "Review"("workId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "EditorialArticle_workId_status_publishAt_idx" ON "EditorialArticle"("workId", "status", "publishAt");

-- AddForeignKey
ALTER TABLE "FilmDetails" ADD CONSTRAINT "FilmDetails_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryEntry" ADD CONSTRAINT "LibraryEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryEntry" ADD CONSTRAINT "LibraryEntry_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorialArticle" ADD CONSTRAINT "EditorialArticle_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep Work.ratingCount / ratingSum / reviewCount correct whatever changes a
-- rating or review (app actions, moderation, tests, cascading account deletes).
-- Prisma does not manage functions or triggers, so they cause no schema drift.
CREATE FUNCTION framewise_refresh_work_aggregates(target TEXT) RETURNS void AS $$
BEGIN
    IF target IS NULL THEN
        RETURN;
    END IF;
    -- Serialise concurrent writers for the same work: after the lock, the
    -- recount below runs with a fresh snapshot and sees every committed rating
    -- and review (READ COMMITTED). NO KEY UPDATE, not UPDATE: the foreign-key
    -- check on the Rating/Review insert already holds KEY SHARE on this row,
    -- and FOR UPDATE would conflict with other writers' KEY SHARE and deadlock.
    PERFORM 1 FROM "Work" WHERE "id" = target FOR NO KEY UPDATE;
    UPDATE "Work" w
    SET "ratingCount" = s."count",
        "ratingSum" = s."total",
        "reviewCount" = (
            SELECT COUNT(*)::INTEGER FROM "Review" v
            WHERE v."workId" = target AND v."status" = 'VISIBLE'
        )
    FROM (
        SELECT COUNT(*)::INTEGER AS "count", COALESCE(SUM(r."score"), 0)::INTEGER AS "total"
        FROM "Rating" r
        WHERE r."workId" = target
          AND NOT EXISTS (
              SELECT 1 FROM "Review" v
              WHERE v."workId" = r."workId" AND v."userId" = r."userId" AND v."status" = 'HIDDEN'
          )
    ) s
    WHERE w."id" = target;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION framewise_work_aggregates_trigger() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM framewise_refresh_work_aggregates(NEW."workId");
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM framewise_refresh_work_aggregates(OLD."workId");
    ELSE
        PERFORM framewise_refresh_work_aggregates(OLD."workId");
        IF NEW."workId" IS DISTINCT FROM OLD."workId" THEN
            PERFORM framewise_refresh_work_aggregates(NEW."workId");
        END IF;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Rating_work_aggregates"
    AFTER INSERT OR DELETE OR UPDATE OF "score", "workId", "userId" ON "Rating"
    FOR EACH ROW EXECUTE FUNCTION framewise_work_aggregates_trigger();

CREATE TRIGGER "Review_work_aggregates"
    AFTER INSERT OR DELETE OR UPDATE OF "status", "workId", "userId" ON "Review"
    FOR EACH ROW EXECUTE FUNCTION framewise_work_aggregates_trigger();

-- Keep Work.searchText (lower-cased title, summary and film credits, indexed with
-- pg_trgm) in step with every edit, whichever code path makes it. Same formula
-- as the backfill above. Later media types extend framewise_work_search_text.
CREATE FUNCTION framewise_work_search_text(work_id TEXT, work_title TEXT, work_summary TEXT)
RETURNS TEXT AS $$
    SELECT lower(concat_ws(E'\n', work_title, work_summary, f."director",
        NULLIF(f."tagline", ''), NULLIF(f."castSearchText", '')))
    FROM (SELECT 1) AS one
    LEFT JOIN "FilmDetails" f ON f."workId" = work_id;
$$ LANGUAGE sql STABLE;

CREATE FUNCTION framewise_work_search_text_trigger() RETURNS trigger AS $$
BEGIN
    NEW."searchText" := framewise_work_search_text(NEW."id", NEW."title", NEW."summary");
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Work_search_text"
    BEFORE INSERT OR UPDATE OF "title", "summary", "searchText" ON "Work"
    FOR EACH ROW EXECUTE FUNCTION framewise_work_search_text_trigger();

CREATE FUNCTION framewise_film_search_text_trigger() RETURNS trigger AS $$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        UPDATE "Work" w SET "searchText" = framewise_work_search_text(w."id", w."title", w."summary")
        WHERE w."id" = OLD."workId";
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW."workId" IS DISTINCT FROM OLD."workId") THEN
        UPDATE "Work" w SET "searchText" = framewise_work_search_text(w."id", w."title", w."summary")
        WHERE w."id" = NEW."workId";
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "FilmDetails_search_text"
    AFTER INSERT OR DELETE OR UPDATE OF "director", "tagline", "castSearchText", "workId" ON "FilmDetails"
    FOR EACH ROW EXECUTE FUNCTION framewise_film_search_text_trigger();

COMMIT;
