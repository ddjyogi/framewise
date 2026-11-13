-- M5.2: Book review helpful votes and private moderation reports.
-- Additive only: preserve all books, existing reviews, ratings, private shelves and film records.
CREATE TABLE "BookReviewHelpfulVote" (
  "reviewId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BookReviewHelpfulVote_pkey" PRIMARY KEY ("reviewId", "userId")
);
CREATE INDEX "BookReviewHelpfulVote_userId_idx" ON "BookReviewHelpfulVote" ("userId");
ALTER TABLE "BookReviewHelpfulVote" ADD CONSTRAINT "BookReviewHelpfulVote_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "BookReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookReviewHelpfulVote" ADD CONSTRAINT "BookReviewHelpfulVote_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BookReviewReport" (
  "id" TEXT NOT NULL,
  "reviewId" TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "reason" "ReviewReportReason" NOT NULL,
  "details" VARCHAR(500),
  "status" "ReviewReportStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "moderatorNote" VARCHAR(500),
  CONSTRAINT "BookReviewReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BookReviewReport_reviewId_reporterId_key" ON "BookReviewReport" ("reviewId", "reporterId");
CREATE INDEX "BookReviewReport_status_createdAt_idx" ON "BookReviewReport" ("status", "createdAt");
CREATE INDEX "BookReviewReport_reporterId_idx" ON "BookReviewReport" ("reporterId");
ALTER TABLE "BookReviewReport" ADD CONSTRAINT "BookReviewReport_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "BookReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookReviewReport" ADD CONSTRAINT "BookReviewReport_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookReviewReport" ADD CONSTRAINT "BookReviewReport_reviewedById_fkey"
  FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Accelerate public reader feed queries without indexing private shelf entries.
CREATE INDEX "BookReview_status_updatedAt_idx" ON "BookReview" ("status", "updatedAt");
