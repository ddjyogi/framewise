-- M5.4: Additive personal reading goals and recommendation controls.
-- No data backfill: historical READ states lack reliable completion dates.
CREATE TYPE "BookRecommendationMode" AS ENUM ('PERSONALIZED', 'RECENT');

CREATE TABLE "AnnualReadingGoal" (
  "userId" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "target" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AnnualReadingGoal_pkey" PRIMARY KEY ("userId", "year"),
  CONSTRAINT "AnnualReadingGoal_target_check" CHECK ("target" BETWEEN 1 AND 500),
  CONSTRAINT "AnnualReadingGoal_year_check" CHECK ("year" BETWEEN 2000 AND 2100)
);
ALTER TABLE "AnnualReadingGoal" ADD CONSTRAINT "AnnualReadingGoal_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BookReadingCompletion" (
  "userId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BookReadingCompletion_pkey" PRIMARY KEY ("userId", "bookId", "year"),
  CONSTRAINT "BookReadingCompletion_year_check" CHECK ("year" BETWEEN 2000 AND 2100)
);
CREATE INDEX "BookReadingCompletion_userId_year_completedAt_idx"
  ON "BookReadingCompletion" ("userId", "year", "completedAt");
ALTER TABLE "BookReadingCompletion" ADD CONSTRAINT "BookReadingCompletion_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookReadingCompletion" ADD CONSTRAINT "BookReadingCompletion_bookId_fkey"
  FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BookRecommendationSetting" (
  "userId" TEXT NOT NULL,
  "mode" "BookRecommendationMode" NOT NULL DEFAULT 'PERSONALIZED',
  "excludedGenres" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BookRecommendationSetting_pkey" PRIMARY KEY ("userId")
);
ALTER TABLE "BookRecommendationSetting" ADD CONSTRAINT "BookRecommendationSetting_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
