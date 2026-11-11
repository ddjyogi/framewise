-- M5.0: Add book works, editions, community reviews, ratings, and private reading shelves.
-- Entirely additive: does not modify or remove movie, user, or editorial data.
CREATE TYPE "ReadingState" AS ENUM ('WANT_TO_READ', 'READING', 'READ');

CREATE TABLE "Book" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "workKey" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "authorNames" TEXT[],
  "authorSearchText" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "genres" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "firstPublishedYear" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Book_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Book_slug_key" ON "Book"("slug");
CREATE UNIQUE INDEX "Book_workKey_key" ON "Book"("workKey");
CREATE INDEX "Book_title_idx" ON "Book"("title");
CREATE INDEX "Book_createdAt_idx" ON "Book"("createdAt");

CREATE TABLE "BookEdition" (
  "id" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "isbn13" TEXT,
  "publisher" TEXT,
  "publicationYear" INTEGER,
  "languageCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BookEdition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BookEdition_isbn13_key" ON "BookEdition"("isbn13");
CREATE INDEX "BookEdition_bookId_idx" ON "BookEdition"("bookId");
ALTER TABLE "BookEdition" ADD CONSTRAINT "BookEdition_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BookRating" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BookRating_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BookRating_userId_bookId_key" ON "BookRating"("userId", "bookId");
CREATE INDEX "BookRating_bookId_idx" ON "BookRating"("bookId");
ALTER TABLE "BookRating" ADD CONSTRAINT "BookRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookRating" ADD CONSTRAINT "BookRating_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BookReview" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "containsSpoilers" BOOLEAN NOT NULL DEFAULT false,
  "status" "ReviewStatus" NOT NULL DEFAULT 'VISIBLE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BookReview_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BookReview_userId_bookId_key" ON "BookReview"("userId", "bookId");
CREATE INDEX "BookReview_bookId_status_idx" ON "BookReview"("bookId", "status");
ALTER TABLE "BookReview" ADD CONSTRAINT "BookReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookReview" ADD CONSTRAINT "BookReview_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BookshelfEntry" (
  "userId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "state" "ReadingState" NOT NULL DEFAULT 'WANT_TO_READ',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BookshelfEntry_pkey" PRIMARY KEY ("userId", "bookId")
);
CREATE INDEX "BookshelfEntry_userId_state_createdAt_idx" ON "BookshelfEntry"("userId", "state", "createdAt");
ALTER TABLE "BookshelfEntry" ADD CONSTRAINT "BookshelfEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookshelfEntry" ADD CONSTRAINT "BookshelfEntry_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BookModerationAction" (
  "id" TEXT NOT NULL,
  "reviewId" TEXT NOT NULL,
  "moderatorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BookModerationAction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BookModerationAction_reviewId_createdAt_idx" ON "BookModerationAction"("reviewId", "createdAt");
ALTER TABLE "BookModerationAction" ADD CONSTRAINT "BookModerationAction_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "BookReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookModerationAction" ADD CONSTRAINT "BookModerationAction_moderatorId_fkey" FOREIGN KEY ("moderatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
