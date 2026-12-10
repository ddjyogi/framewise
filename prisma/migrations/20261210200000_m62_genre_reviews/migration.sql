-- M6.2 (Step 2.2): genre questions, answer totals, expectations, theme preference.
-- Data-preserving: only adds types, columns, tables, functions and triggers.


-- CreateEnum
CREATE TYPE "AspectVerdict" AS ENUM ('LOVED', 'MIXED', 'DIDNT_WORK');

-- CreateEnum
CREATE TYPE "Expectation" AS ENUM ('BEAT', 'MET', 'FELL_SHORT');

-- CreateEnum
CREATE TYPE "ThemePreference" AS ENUM ('DARK', 'LIGHT');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "theme" "ThemePreference";

-- AlterTable
ALTER TABLE "Work" ADD COLUMN     "expectBeat" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "expectFellShort" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "expectMet" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Rating" ADD COLUMN     "expectation" "Expectation",
ADD COLUMN     "lens" VARCHAR(20);

-- AlterTable
ALTER TABLE "EditorialArticle" ADD COLUMN     "lens" VARCHAR(20);

-- CreateTable
CREATE TABLE "AspectAnswer" (
    "userId" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "aspect" VARCHAR(40) NOT NULL,
    "verdict" "AspectVerdict" NOT NULL,
    "note" VARCHAR(140),
    "noteSpoiler" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AspectAnswer_pkey" PRIMARY KEY ("userId","workId","aspect")
);

-- CreateTable
CREATE TABLE "WorkAspectTotal" (
    "workId" TEXT NOT NULL,
    "aspect" VARCHAR(40) NOT NULL,
    "loved" INTEGER NOT NULL DEFAULT 0,
    "mixed" INTEGER NOT NULL DEFAULT 0,
    "didntWork" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkAspectTotal_pkey" PRIMARY KEY ("workId","aspect")
);

-- CreateTable
CREATE TABLE "EditorialAspectAnswer" (
    "articleId" TEXT NOT NULL,
    "aspect" VARCHAR(40) NOT NULL,
    "verdict" "AspectVerdict" NOT NULL,
    "note" VARCHAR(140),

    CONSTRAINT "EditorialAspectAnswer_pkey" PRIMARY KEY ("articleId","aspect")
);

-- CreateIndex
CREATE INDEX "AspectAnswer_workId_aspect_idx" ON "AspectAnswer"("workId", "aspect");

-- AddForeignKey
ALTER TABLE "AspectAnswer" ADD CONSTRAINT "AspectAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AspectAnswer" ADD CONSTRAINT "AspectAnswer_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkAspectTotal" ADD CONSTRAINT "WorkAspectTotal_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorialAspectAnswer" ADD CONSTRAINT "EditorialAspectAnswer_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "EditorialArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Expectation totals join the rating totals: same function, same lock, same rule
-- (ratings from members whose review of the work a moderator hid are left out).
CREATE OR REPLACE FUNCTION framewise_refresh_work_aggregates(target TEXT) RETURNS void AS $$
BEGIN
    IF target IS NULL THEN
        RETURN;
    END IF;
    -- See M6.1: NO KEY UPDATE serialises writers for one work without deadlocking
    -- against the KEY SHARE locks that foreign-key checks take on the same row.
    PERFORM 1 FROM "Work" WHERE "id" = target FOR NO KEY UPDATE;
    UPDATE "Work" w
    SET "ratingCount" = s."count",
        "ratingSum" = s."total",
        "expectBeat" = s."beat",
        "expectMet" = s."met",
        "expectFellShort" = s."fellShort",
        "reviewCount" = (
            SELECT COUNT(*)::INTEGER FROM "Review" v
            WHERE v."workId" = target AND v."status" = 'VISIBLE'
        )
    FROM (
        SELECT COUNT(*)::INTEGER AS "count",
               COALESCE(SUM(r."score"), 0)::INTEGER AS "total",
               COUNT(*) FILTER (WHERE r."expectation" = 'BEAT')::INTEGER AS "beat",
               COUNT(*) FILTER (WHERE r."expectation" = 'MET')::INTEGER AS "met",
               COUNT(*) FILTER (WHERE r."expectation" = 'FELL_SHORT')::INTEGER AS "fellShort"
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

DROP TRIGGER "Rating_work_aggregates" ON "Rating";
CREATE TRIGGER "Rating_work_aggregates"
    AFTER INSERT OR DELETE OR UPDATE OF "score", "expectation", "workId", "userId" ON "Rating"
    FOR EACH ROW EXECUTE FUNCTION framewise_work_aggregates_trigger();

-- Keep WorkAspectTotal (per work, per question: loved / mixed / didn't work) correct
-- for every write. only_aspect NULL recounts every question of the work.
CREATE FUNCTION framewise_refresh_work_aspects(target TEXT, only_aspect TEXT) RETURNS void AS $$
BEGIN
    IF target IS NULL THEN
        RETURN;
    END IF;
    PERFORM 1 FROM "Work" WHERE "id" = target FOR NO KEY UPDATE;
    IF NOT FOUND THEN
        -- The work itself is being deleted; its totals go with it.
        RETURN;
    END IF;
    DELETE FROM "WorkAspectTotal" t
    WHERE t."workId" = target AND (only_aspect IS NULL OR t."aspect" = only_aspect);
    INSERT INTO "WorkAspectTotal" ("workId", "aspect", "loved", "mixed", "didntWork")
    SELECT a."workId", a."aspect",
           COUNT(*) FILTER (WHERE a."verdict" = 'LOVED')::INTEGER,
           COUNT(*) FILTER (WHERE a."verdict" = 'MIXED')::INTEGER,
           COUNT(*) FILTER (WHERE a."verdict" = 'DIDNT_WORK')::INTEGER
    FROM "AspectAnswer" a
    WHERE a."workId" = target
      AND (only_aspect IS NULL OR a."aspect" = only_aspect)
      AND NOT EXISTS (
          SELECT 1 FROM "Review" v
          WHERE v."workId" = a."workId" AND v."userId" = a."userId" AND v."status" = 'HIDDEN'
      )
    GROUP BY a."workId", a."aspect";
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION framewise_aspect_answer_trigger() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM framewise_refresh_work_aspects(NEW."workId", NEW."aspect");
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM framewise_refresh_work_aspects(OLD."workId", OLD."aspect");
    ELSE
        PERFORM framewise_refresh_work_aspects(OLD."workId", OLD."aspect");
        IF NEW."workId" IS DISTINCT FROM OLD."workId" OR NEW."aspect" IS DISTINCT FROM OLD."aspect" THEN
            PERFORM framewise_refresh_work_aspects(NEW."workId", NEW."aspect");
        END IF;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AspectAnswer_work_totals"
    AFTER INSERT OR DELETE OR UPDATE OF "verdict", "aspect", "workId", "userId" ON "AspectAnswer"
    FOR EACH ROW EXECUTE FUNCTION framewise_aspect_answer_trigger();

-- Hiding or un-hiding a review changes whose answers count for that work.
CREATE FUNCTION framewise_review_aspects_trigger() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW."status" = 'HIDDEN' THEN
            PERFORM framewise_refresh_work_aspects(NEW."workId", NULL);
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        IF OLD."status" = 'HIDDEN' THEN
            PERFORM framewise_refresh_work_aspects(OLD."workId", NULL);
        END IF;
    ELSIF OLD."status" = 'HIDDEN' OR NEW."status" = 'HIDDEN' THEN
        PERFORM framewise_refresh_work_aspects(OLD."workId", NULL);
        IF NEW."workId" IS DISTINCT FROM OLD."workId" THEN
            PERFORM framewise_refresh_work_aspects(NEW."workId", NULL);
        END IF;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Review_work_aspect_totals"
    AFTER INSERT OR DELETE OR UPDATE OF "status", "workId", "userId" ON "Review"
    FOR EACH ROW EXECUTE FUNCTION framewise_review_aspects_trigger();
