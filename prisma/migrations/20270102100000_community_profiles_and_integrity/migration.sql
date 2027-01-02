ALTER TABLE "Content" ADD COLUMN "rawData" JSONB;

-- Keep old duplicate ratings in an archive, then retain the latest review as
-- the user's active one before enforcing the new unique key.
CREATE TABLE "ReviewArchive" (
  "id" TEXT NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" TEXT,
  "userId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL,
  "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReviewArchive_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ReviewArchive_contentId_userId_idx" ON "ReviewArchive"("contentId", "userId");
WITH ranked AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "contentId", "userId" ORDER BY "createdAt" DESC, "id" DESC) AS position
  FROM "Review"
)
INSERT INTO "ReviewArchive" ("id", "rating", "comment", "userId", "contentId", "createdAt")
SELECT review."id", review."rating", review."comment", review."userId", review."contentId", review."createdAt"
FROM "Review" AS review JOIN ranked ON ranked."id" = review."id"
WHERE ranked.position > 1;
WITH ranked AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "contentId", "userId" ORDER BY "createdAt" DESC, "id" DESC) AS position
  FROM "Review"
)
DELETE FROM "Review" AS review USING ranked WHERE review."id" = ranked."id" AND ranked.position > 1;

ALTER TABLE "Review" ADD COLUMN "updatedAt" TIMESTAMP(3);
ALTER TABLE "Review" ADD COLUMN "isHidden" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Review" SET "updatedAt" = "createdAt" WHERE "updatedAt" IS NULL;
ALTER TABLE "Review" ALTER COLUMN "updatedAt" SET NOT NULL;
CREATE UNIQUE INDEX "Review_contentId_userId_key" ON "Review"("contentId", "userId");

ALTER TABLE "ReadingStatus" ADD COLUMN "note" TEXT;
ALTER TABLE "ReadingStatus" ADD COLUMN "progress" INTEGER;

ALTER TABLE "Message" ADD COLUMN "parentId" TEXT;
ALTER TABLE "Message" ADD COLUMN "updatedAt" TIMESTAMP(3);
ALTER TABLE "Message" ADD COLUMN "edited" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Message" ADD COLUMN "isHidden" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Message" SET "updatedAt" = "createdAt" WHERE "updatedAt" IS NULL;
ALTER TABLE "Message" ALTER COLUMN "updatedAt" SET NOT NULL;
CREATE INDEX "Message_parentId_idx" ON "Message"("parentId");
ALTER TABLE "Message" ADD CONSTRAINT "Message_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Profile" (
  "userId" TEXT NOT NULL,
  "username" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "bio" VARCHAR(500),
  "avatarUrl" TEXT,
  "coverUrl" TEXT,
  "isPublic" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Profile_pkey" PRIMARY KEY ("userId")
);
CREATE UNIQUE INDEX "Profile_username_key" ON "Profile"("username");

CREATE TABLE "MessageLike" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MessageLike_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MessageLike_messageId_userId_key" ON "MessageLike"("messageId", "userId");
CREATE INDEX "MessageLike_userId_idx" ON "MessageLike"("userId");
ALTER TABLE "MessageLike" ADD CONSTRAINT "MessageLike_messageId_fkey"
  FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CommunityReport" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "reason" VARCHAR(1000) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CommunityReport_targetType_targetId_idx" ON "CommunityReport"("targetType", "targetId");
CREATE INDEX "CommunityReport_userId_createdAt_idx" ON "CommunityReport"("userId", "createdAt");

CREATE TABLE "Notification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'reply',
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_contentId_fkey"
  FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_messageId_fkey"
  FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;
