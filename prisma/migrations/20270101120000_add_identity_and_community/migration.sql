-- Add optional Sheet identity and normalized keys for existing content rows.
ALTER TABLE "Content" ADD COLUMN IF NOT EXISTS "stableKey" TEXT;
ALTER TABLE "Content" ADD COLUMN IF NOT EXISTS "sheetRecordId" TEXT;

UPDATE "Content"
SET "stableKey" = lower(regexp_replace(btrim("sheetName"), '\s+', ' ', 'g'))
  || '::' || lower(regexp_replace(btrim("title"), '\s+', ' ', 'g'))
  || '::' || lower(regexp_replace(btrim(COALESCE("author", '')), '\s+', ' ', 'g'))
WHERE "stableKey" IS NULL OR "stableKey" = '';

ALTER TABLE "Content" ALTER COLUMN "stableKey" SET NOT NULL;
DROP INDEX IF EXISTS "Content_contentKey_key";
DROP INDEX IF EXISTS "Content_stableKey_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Content_sheetRecordId_key" ON "Content"("sheetRecordId");
CREATE INDEX IF NOT EXISTS "Content_contentKey_idx" ON "Content"("contentKey");
CREATE INDEX IF NOT EXISTS "Content_stableKey_idx" ON "Content"("stableKey");

-- A user's reading state is unique per content item.
CREATE TABLE "ReadingStatus" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReadingStatus_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReadingStatus_contentId_userId_key" ON "ReadingStatus"("contentId", "userId");
CREATE INDEX "ReadingStatus_userId_status_idx" ON "ReadingStatus"("userId", "status");
CREATE INDEX "ReadingStatus_contentId_idx" ON "ReadingStatus"("contentId");
ALTER TABLE "ReadingStatus" ADD CONSTRAINT "ReadingStatus_contentId_fkey"
FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
