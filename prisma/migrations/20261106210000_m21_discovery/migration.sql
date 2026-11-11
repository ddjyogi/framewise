-- FRAMEWISE M2.1: additive metadata, local cast search and editorial curation.
-- Existing movie IDs and member relationships are left untouched.
ALTER TABLE "Movie"
    ADD COLUMN "castSearchText" TEXT,
    ADD COLUMN "castMembers" JSONB,
    ADD COLUMN "originCountries" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "releaseDate" DATE,
    ADD COLUMN "editorPick" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Movie_editorPick_idx" ON "Movie" ("editorPick");
