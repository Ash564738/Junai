CREATE TABLE "SheetSyncRun" (
  "id" TEXT NOT NULL,
  "spreadsheetId" TEXT NOT NULL,
  "sheetId" INTEGER NOT NULL,
  "sheetName" TEXT NOT NULL,
  "generation" INTEGER NOT NULL,
  "snapshotFingerprint" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'running',
  "expectedRows" INTEGER NOT NULL DEFAULT 0,
  "processedRows" INTEGER NOT NULL DEFAULT 0,
  "savedRows" INTEGER NOT NULL DEFAULT 0,
  "reviewRows" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "source" TEXT NOT NULL DEFAULT 'apps-script',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "SheetSyncRun_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SheetSyncRun_spreadsheetId_sheetId_generation_key"
  ON "SheetSyncRun"("spreadsheetId", "sheetId", "generation");
CREATE INDEX "SheetSyncRun_spreadsheetId_sheetId_startedAt_idx"
  ON "SheetSyncRun"("spreadsheetId", "sheetId", "startedAt");
CREATE INDEX "SheetSyncRun_status_startedAt_idx" ON "SheetSyncRun"("status", "startedAt");

CREATE TABLE "SheetRowSnapshot" (
  "id" TEXT NOT NULL,
  "syncRunId" TEXT NOT NULL,
  "spreadsheetId" TEXT NOT NULL,
  "sheetId" INTEGER NOT NULL,
  "sheetName" TEXT NOT NULL,
  "sourceRow" INTEGER NOT NULL,
  "rowFingerprint" TEXT NOT NULL,
  "metadataFingerprint" TEXT NOT NULL,
  "imageFingerprint" TEXT,
  "rawData" JSONB NOT NULL,
  "normalizedData" JSONB NOT NULL,
  "imageData" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'staged',
  "contentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SheetRowSnapshot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SheetRowSnapshot_syncRunId_fkey" FOREIGN KEY ("syncRunId")
    REFERENCES "SheetSyncRun"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SheetRowSnapshot_syncRunId_sourceRow_key" ON "SheetRowSnapshot"("syncRunId", "sourceRow");
CREATE INDEX "SheetRowSnapshot_spreadsheetId_sheetId_rowFingerprint_idx"
  ON "SheetRowSnapshot"("spreadsheetId", "sheetId", "rowFingerprint");
CREATE INDEX "SheetRowSnapshot_spreadsheetId_sheetId_metadataFingerprint_idx"
  ON "SheetRowSnapshot"("spreadsheetId", "sheetId", "metadataFingerprint");
CREATE INDEX "SheetRowSnapshot_contentId_createdAt_idx" ON "SheetRowSnapshot"("contentId", "createdAt");
CREATE INDEX "SheetRowSnapshot_status_createdAt_idx" ON "SheetRowSnapshot"("status", "createdAt");

CREATE TABLE "SheetIdentityRegistry" (
  "id" TEXT NOT NULL,
  "spreadsheetId" TEXT NOT NULL,
  "sheetId" INTEGER NOT NULL,
  "sheetName" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "rowFingerprint" TEXT NOT NULL,
  "metadataFingerprint" TEXT NOT NULL,
  "imageFingerprint" TEXT,
  "latestSnapshotId" TEXT,
  "latestGeneration" INTEGER NOT NULL DEFAULT 0,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SheetIdentityRegistry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SheetIdentityRegistry_contentId_fkey" FOREIGN KEY ("contentId")
    REFERENCES "Content"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SheetIdentityRegistry_spreadsheetId_sheetId_contentId_key"
  ON "SheetIdentityRegistry"("spreadsheetId", "sheetId", "contentId");
CREATE INDEX "SheetIdentityRegistry_spreadsheetId_sheetId_rowFingerprint_idx"
  ON "SheetIdentityRegistry"("spreadsheetId", "sheetId", "rowFingerprint");
CREATE INDEX "SheetIdentityRegistry_spreadsheetId_sheetId_metadataFingerprint_idx"
  ON "SheetIdentityRegistry"("spreadsheetId", "sheetId", "metadataFingerprint");
CREATE INDEX "SheetIdentityRegistry_contentId_idx" ON "SheetIdentityRegistry"("contentId");

CREATE TABLE "SheetSyncReview" (
  "id" TEXT NOT NULL,
  "snapshotId" TEXT NOT NULL,
  "spreadsheetId" TEXT NOT NULL,
  "sheetId" INTEGER NOT NULL,
  "identityKey" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "reason" TEXT NOT NULL,
  "candidateContentIds" JSONB NOT NULL,
  "resolution" TEXT,
  "resolvedContentId" TEXT,
  "resolvedBy" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SheetSyncReview_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SheetSyncReview_snapshotId_fkey" FOREIGN KEY ("snapshotId")
    REFERENCES "SheetRowSnapshot"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SheetSyncReview_snapshotId_key" ON "SheetSyncReview"("snapshotId");
CREATE INDEX "SheetSyncReview_status_createdAt_idx" ON "SheetSyncReview"("status", "createdAt");
CREATE UNIQUE INDEX "SheetSyncReview_spreadsheetId_sheetId_identityKey_key"
  ON "SheetSyncReview"("spreadsheetId", "sheetId", "identityKey");

CREATE TABLE "ContentImageHistory" (
  "id" TEXT NOT NULL,
  "contentId" TEXT NOT NULL,
  "previousImageUrl" TEXT,
  "nextImageUrl" TEXT,
  "previousSourceUrl" TEXT,
  "nextSourceUrl" TEXT,
  "imageFingerprint" TEXT,
  "snapshotId" TEXT,
  "actorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContentImageHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ContentImageHistory_contentId_fkey" FOREIGN KEY ("contentId")
    REFERENCES "Content"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ContentImageHistory_contentId_createdAt_idx" ON "ContentImageHistory"("contentId", "createdAt");

CREATE TABLE "SheetSyncError" (
  "id" TEXT NOT NULL,
  "syncRunId" TEXT NOT NULL,
  "sourceRow" INTEGER,
  "code" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SheetSyncError_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SheetSyncError_syncRunId_fkey" FOREIGN KEY ("syncRunId")
    REFERENCES "SheetSyncRun"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SheetSyncError_syncRunId_sourceRow_idx" ON "SheetSyncError"("syncRunId", "sourceRow");
CREATE INDEX "SheetSyncError_code_createdAt_idx" ON "SheetSyncError"("code", "createdAt");
CREATE UNIQUE INDEX "SheetSyncError_syncRunId_sourceRow_code_key"
  ON "SheetSyncError"("syncRunId", "sourceRow", "code");

CREATE TABLE "SheetSyncAuditLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "reviewId" TEXT,
  "contentId" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SheetSyncAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SheetSyncAuditLog_reviewId_createdAt_idx" ON "SheetSyncAuditLog"("reviewId", "createdAt");
CREATE INDEX "SheetSyncAuditLog_contentId_createdAt_idx" ON "SheetSyncAuditLog"("contentId", "createdAt");
CREATE INDEX "SheetSyncAuditLog_actorId_createdAt_idx" ON "SheetSyncAuditLog"("actorId", "createdAt");
