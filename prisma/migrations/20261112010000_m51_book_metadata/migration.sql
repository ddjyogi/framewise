-- M5.1: Optional, source-attributed book enrichment. No existing records are changed.
ALTER TABLE "Book" ADD COLUMN "coverId" INTEGER;
ALTER TABLE "BookEdition" ADD COLUMN "publicationDate" TEXT;
ALTER TABLE "BookEdition" ADD COLUMN "pageCount" INTEGER;
ALTER TABLE "BookEdition" ADD COLUMN "metadataSource" TEXT;
