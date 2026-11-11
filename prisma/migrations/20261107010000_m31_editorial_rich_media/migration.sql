-- FRAMEWISE M3.1: additive author profiles, safe media references, SEO and covers.
-- Existing editorial articles, revisions, member activity, and IDs remain unchanged.
CREATE TYPE "EditorialMediaKind" AS ENUM ('IMAGE', 'VIDEO');

ALTER TABLE "User"
  ADD COLUMN "displayName" TEXT,
  ADD COLUMN "bio" TEXT,
  ADD COLUMN "avatarUrl" TEXT;

ALTER TABLE "EditorialArticle"
  ADD COLUMN "seoTitle" TEXT,
  ADD COLUMN "seoDescription" TEXT,
  ADD COLUMN "coverUrl" TEXT,
  ADD COLUMN "coverAlt" TEXT,
  ADD COLUMN "coverCredit" TEXT;

ALTER TABLE "EditorialRevision"
  ADD COLUMN "seoTitle" TEXT,
  ADD COLUMN "seoDescription" TEXT,
  ADD COLUMN "coverUrl" TEXT,
  ADD COLUMN "coverAlt" TEXT,
  ADD COLUMN "coverCredit" TEXT;

CREATE TABLE "EditorialMedia" (
  "id" TEXT NOT NULL,
  "articleId" TEXT NOT NULL,
  "kind" "EditorialMediaKind" NOT NULL,
  "url" TEXT NOT NULL,
  "altText" TEXT NOT NULL,
  "caption" TEXT,
  "credit" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EditorialMedia_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EditorialMedia_articleId_createdAt_idx" ON "EditorialMedia" ("articleId", "createdAt");
ALTER TABLE "EditorialMedia" ADD CONSTRAINT "EditorialMedia_articleId_fkey"
  FOREIGN KEY ("articleId") REFERENCES "EditorialArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
