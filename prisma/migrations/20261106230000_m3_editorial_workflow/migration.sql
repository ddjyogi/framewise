-- M3 is additive. Existing movie, review, rating and watchlist keys stay intact.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'CONTRIBUTOR';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'EDITOR';

CREATE TYPE "EditorialType" AS ENUM ('REVIEW', 'FEATURE');
CREATE TYPE "EditorialStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED');

CREATE TABLE "EditorialArticle" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "type" "EditorialType" NOT NULL DEFAULT 'REVIEW',
  "status" "EditorialStatus" NOT NULL DEFAULT 'DRAFT',
  "title" TEXT NOT NULL,
  "excerpt" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "containsSpoilers" BOOLEAN NOT NULL DEFAULT false,
  "score" INTEGER,
  "movieId" TEXT,
  "authorId" TEXT NOT NULL,
  "editorId" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "publishAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EditorialArticle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EditorialArticle_score_check" CHECK ("score" IS NULL OR ("score" BETWEEN 1 AND 10)),
  CONSTRAINT "EditorialArticle_review_check" CHECK (("type" = 'REVIEW' AND "movieId" IS NOT NULL AND "score" IS NOT NULL) OR ("type" = 'FEATURE' AND "score" IS NULL))
);
CREATE TABLE "EditorialRevision" (
  "id" TEXT NOT NULL,
  "articleId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "excerpt" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "score" INTEGER,
  "movieId" TEXT,
  "type" "EditorialType" NOT NULL,
  "containsSpoilers" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EditorialRevision_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EditorialEvent" (
  "id" TEXT NOT NULL,
  "articleId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "EditorialStatus",
  "toStatus" "EditorialStatus" NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EditorialEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EditorialArticle_slug_key" ON "EditorialArticle" ("slug");
CREATE INDEX "EditorialArticle_status_publishAt_idx" ON "EditorialArticle" ("status", "publishAt");
CREATE INDEX "EditorialArticle_movieId_status_publishAt_idx" ON "EditorialArticle" ("movieId", "status", "publishAt");
CREATE INDEX "EditorialArticle_authorId_status_idx" ON "EditorialArticle" ("authorId", "status");
CREATE UNIQUE INDEX "EditorialRevision_articleId_version_key" ON "EditorialRevision" ("articleId", "version");
CREATE INDEX "EditorialEvent_articleId_createdAt_idx" ON "EditorialEvent" ("articleId", "createdAt");
ALTER TABLE "EditorialArticle" ADD CONSTRAINT "EditorialArticle_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EditorialArticle" ADD CONSTRAINT "EditorialArticle_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EditorialArticle" ADD CONSTRAINT "EditorialArticle_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EditorialRevision" ADD CONSTRAINT "EditorialRevision_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "EditorialArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EditorialEvent" ADD CONSTRAINT "EditorialEvent_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "EditorialArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EditorialEvent" ADD CONSTRAINT "EditorialEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
