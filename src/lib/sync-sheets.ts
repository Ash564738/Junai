// src/lib/sync-sheets.ts
import { google } from "googleapis";
import { randomUUID } from "node:crypto";
import prisma from "./prisma";
import {
  SHEET_MAPPING,
  COMMON_COLS,
  SHEET_NAMES,
  type SheetName,
  type ContentType,
} from "./sheet-mapping";
import { buildContentKey, buildStableKey, normalizeKey } from "./content-key";
import { isCloudinaryImageAvailable, uploadImageFromUrlWithHash } from "./image-uploader";
import { cleanGenreTags, normalizeGenreKey } from "./genre-cleaner";
import {
  buildImageFingerprint,
  buildMetadataFingerprint,
  buildReviewIdentityKey,
  buildRowFingerprint,
  fingerprint,
  formulaRowCoversHeaders,
  isRowSnapshotCurrent,
  resolveIdentity,
  shouldBootstrapNewRow,
  shouldCommitGeneration,
} from "./sheet-sync-integrity";

const SPREADSHEET_ID =
  process.env.GOOGLE_SPREADSHEET_ID ??
  "1SREzjYFG__kz-PUOdqMzMQEO3BVmOFOMdFijWzyszj0";

const DEFAULT_BATCH_SIZE = 100;
const HEADER_ROW_NUMBER = 3;

export type SyncBatchResult = {
  ok: true;
  syncRunId: string | null;
  sheetName: SheetName;
  headerRowNumber: number;
  dataStartRowNumber: number;
  batchStart: number;
  batchSize: number;
  totalRows: number;
  done: boolean;
  nextBatch: number | null;
  processedRows: number;
  savedRows: number;
  reviewRows: number;
  skippedRows: number;
};

export type SyncCursor = {
  sheetIndex: number;
  batchStart: number;
  runId?: string;
};

export type SyncWorkbookChunkResult = {
  ok: true;
  done: boolean;
  nextCursor: SyncCursor | null;
  batchesRun: number;
  sheets: SyncBatchResult[];
  totals: {
    processedRows: number;
    savedRows: number;
    skippedRows: number;
  };
};

function log(scope: string, message: string, data?: unknown) {
  if (data === undefined) {
    console.log(`[junai-sync][${scope}] ${message}`);
    return;
  }
  console.log(`[junai-sync][${scope}] ${message}`, data);
}

function uniq(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))];
}

function escapeSheetName(sheetName: string) {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

function collectHeaderCandidates(mapping: (typeof SHEET_MAPPING)[SheetName]) {
  const specialCols = Object.values(mapping.specialCols).reduce<string[]>(
    (acc, cols) => acc.concat(cols),
    []
  );

  return uniq([
    ...mapping.titleCols,
    ...mapping.imageCols,
    ...mapping.genreCols,
    ...mapping.accessCols,
    ...specialCols,
    ...COMMON_COLS.purityTags,
    ...COMMON_COLS.status,
    ...COMMON_COLS.noteTags,
    ...COMMON_COLS.warningTags,
    ...COMMON_COLS.summary,
  ]);
}

function scoreHeaderRow(row: string[], candidates: string[]): number {
  const rowSet = new Set(row.map((v) => normalizeKey(v)));
  let score = 0;

  for (const candidate of candidates) {
    if (rowSet.has(normalizeKey(candidate))) score += 1;
  }

  return score;
}

function detectHeaderRow(
  rows: string[][],
  mapping: (typeof SHEET_MAPPING)[SheetName],
  sheetName: SheetName
) {
  const candidates = collectHeaderCandidates(mapping);
  const scanLimit = Math.min(10, rows.length);

  const row3Index = HEADER_ROW_NUMBER - 1;

  let bestIndex = row3Index;
  let bestScore = rows[row3Index]
    ? scoreHeaderRow(rows[row3Index], candidates)
    : -1;

  for (let i = 0; i < scanLimit; i++) {
    const row = rows[i] ?? [];
    const score = scoreHeaderRow(row, candidates);

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  const headers = (rows[bestIndex] ?? []).map((h) => String(h).trim());

  log(sheetName, "header detected", {
    bestIndex,
    headerRowNumber: bestIndex + 1,
    bestScore,
    headersPreview: headers.slice(0, 12),
  });

  return {
    headerRowIndex: bestIndex,
    headerRowNumber: bestIndex + 1,
    dataStartRowIndex: bestIndex + 1,
    dataStartRowNumber: bestIndex + 2,
    headers,
    bestScore,
  };
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  const normalizedHeaders = headers.map(normalizeKey);

  for (const candidate of candidates) {
    const idx = normalizedHeaders.indexOf(normalizeKey(candidate));
    if (idx >= 0) return idx;
  }

  return -1;
}

function getCell(
  headers: string[],
  row: string[],
  candidates: string[]
): string | null {
  const idx = findHeaderIndex(headers, candidates);
  if (idx < 0) return null;

  const value = row[idx];
  return value == null ? null : cleanText(String(value));
}

function cleanText(value: string): string {
  return value.normalize("NFC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<\/?[a-z][^>]*>/gi, "").replace(/&nbsp;/gi, " ").replace(/[ \t]+/g, " ").trim();
}

function normalizeStatus(value: string | null): string | null {
  if (!value) return null;
  const label = cleanText(value);
  const key = normalizeGenreKey(label);
  if (["hoan", "end", "completed", "complete"].includes(key)) return "Hoàn";
  if (key.includes("chua co ban dich")) return "Chưa có bản dịch";
  if (key.includes("on going")) return key.includes("dich") ? "On-going dịch" : "On-going";
  if (key.includes("drop") && key.includes("nha dich")) return "Nhà dịch drop";
  if (key.includes("bay mau")) return "Nhà dịch bay màu";
  if (key === "drop") return "Drop";
  return label;
}

function normalizeAccessUrl(value: string | null): string | null {
  const candidate = extractFirstUrl(value);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return ["https:", "http:"].includes(url.protocol) ? url.toString() : null;
  } catch { return null; }
}

function parseMultiValue(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(/[\r\n,;|，、；]+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractFirstUrl(text: string | null): string | null {
  if (!text) return null;

  const formulaHyperlink = text.match(/=HYPERLINK\(\s*"([^"]+)"/i);
  if (formulaHyperlink?.[1]) return formulaHyperlink[1];

  const formulaImage = text.match(/=IMAGE\(\s*"([^"]+)"/i);
  if (formulaImage?.[1]) return formulaImage[1];

  const match = text.match(/https?:\/\/[^\s"')<>]+/i);
  return match ? match[0] : null;
}

function extractDriveFileId(url: string): string | null {
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/uc\?id=([a-zA-Z0-9_-]+)/i,
    /[?&]id=([a-zA-Z0-9_-]+)/i,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match?.[1]) return match[1];
  }

  return null;
}

function normalizeImageSource(raw: string | null): string | null {
  const url = extractFirstUrl(raw);
  if (!url) return null;

  const driveFileId = extractDriveFileId(url);
  if (driveFileId) {
    return `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1200`;
  }

  return url;
}

function isExpiringGoogleImageUrl(value: string | null): boolean {
  if (!value) return false;
  try {
    return new URL(value).hostname.endsWith("googleusercontent.com");
  } catch {
    return false;
  }
}

type RowSnapshotInput = {
  sourceRow: number;
  rowFingerprint: string;
  formulas: string[];
  imageDetected: boolean;
  sourceImageUrl: string | null;
};

function normalizedContentData(data: {
  type: string;
  title: string;
  author: string | null;
  doujinshiTitle: string | null;
  doujinka: string | null;
  fanficTitle: string | null;
  cp: string | null;
  originalWork: string | null;
  purityTags: string[];
  status: string | null;
  noteTags: string[];
  warningTags: string[];
  genres: string[];
  summary: string | null;
  xuatBan: string | null;
  whereToAccess: string | null;
}) {
  const normalize = (value: string | null) => value ? cleanText(value) : null;
  return {
    type: data.type,
    title: cleanText(data.title),
    author: normalize(data.author),
    doujinshiTitle: normalize(data.doujinshiTitle),
    doujinka: normalize(data.doujinka),
    fanficTitle: normalize(data.fanficTitle),
    cp: normalize(data.cp),
    originalWork: normalize(data.originalWork),
    purityTags: [...data.purityTags].sort(),
    status: normalize(data.status),
    noteTags: [...data.noteTags].sort(),
    warningTags: [...data.warningTags].sort(),
    genres: [...data.genres].sort(),
    summary: normalize(data.summary),
    xuatBan: normalize(data.xuatBan),
    whereToAccess: data.whereToAccess,
  };
}

function metadataFingerprintForRow(
  mapping: (typeof SHEET_MAPPING)[SheetName],
  headers: string[],
  row: string[],
): string {
  const specialData: Record<string, string | null> = {};
  for (const [field, candidates] of Object.entries(mapping.specialCols)) {
    specialData[field] = getCell(headers, row, candidates);
  }
  const normalizedData = normalizedContentData({
    type: mapping.type,
    title: getCell(headers, row, mapping.titleCols) ?? "",
    author: specialData.author ?? null,
    doujinshiTitle: specialData.doujinshiTitle ?? null,
    doujinka: specialData.doujinka ?? null,
    fanficTitle: specialData.fanficTitle ?? null,
    cp: specialData.cp ?? null,
    originalWork: specialData.originalWork ?? null,
    purityTags: parseMultiValue(getCell(headers, row, COMMON_COLS.purityTags)),
    status: normalizeStatus(getCell(headers, row, COMMON_COLS.status)),
    noteTags: parseMultiValue(getCell(headers, row, COMMON_COLS.noteTags)),
    warningTags: parseMultiValue(getCell(headers, row, COMMON_COLS.warningTags)),
    genres: cleanGenreTags([getCell(headers, row, mapping.genreCols)]),
    summary: getCell(headers, row, COMMON_COLS.summary),
    xuatBan: specialData.xuatBan ?? null,
    whereToAccess: normalizeAccessUrl(getCell(headers, row, mapping.accessCols)),
  });
  return buildMetadataFingerprint(normalizedData);
}

async function findIdentityCandidates(params: {
  spreadsheetId: string;
  sheetId: number;
  sheetName: SheetName;
  rowFingerprint: string;
  metadataFingerprint: string;
  normalizedData: ReturnType<typeof normalizedContentData>;
}) {
  const { spreadsheetId, sheetId, sheetName, rowFingerprint, metadataFingerprint, normalizedData } = params;
  const [knownRows, possibleMetadata] = await Promise.all([
    prisma.sheetRowSnapshot.findMany({
      where: {
        spreadsheetId,
        sheetId,
        contentId: { not: null },
        syncRun: { status: "completed" },
        OR: [{ rowFingerprint }, { metadataFingerprint }],
      },
      select: { contentId: true, rowFingerprint: true, metadataFingerprint: true },
      take: 500,
    }),
    prisma.content.findMany({
      where: {
        sheetName,
        type: normalizedData.type,
        title: normalizedData.title,
        author: normalizedData.author,
        doujinshiTitle: normalizedData.doujinshiTitle,
        doujinka: normalizedData.doujinka,
        fanficTitle: normalizedData.fanficTitle,
        cp: normalizedData.cp,
        originalWork: normalizedData.originalWork,
        status: normalizedData.status,
        summary: normalizedData.summary,
        xuatBan: normalizedData.xuatBan,
        whereToAccess: normalizedData.whereToAccess,
      },
      select: {
        id: true,
        type: true,
        title: true,
        author: true,
        doujinshiTitle: true,
        doujinka: true,
        fanficTitle: true,
        cp: true,
        originalWork: true,
        purityTags: true,
        status: true,
        noteTags: true,
        warningTags: true,
        genres: true,
        summary: true,
        xuatBan: true,
        whereToAccess: true,
      },
    }),
  ]);
  return [
    ...knownRows.flatMap((item) => item.contentId
      ? [{ contentId: item.contentId, rowFingerprint: item.rowFingerprint, metadataFingerprint: item.metadataFingerprint }]
      : []),
    ...possibleMetadata
      .filter((item) => buildMetadataFingerprint(normalizedContentData(item)) === metadataFingerprint)
      .map((item) => ({ contentId: item.id, rowFingerprint: "", metadataFingerprint })),
  ];
}

async function recordSyncError(
  syncRunId: string,
  sourceRow: number,
  code: string,
  message: string,
  details?: Record<string, string | number | boolean | null>,
) {
  await prisma.sheetSyncError.upsert({
    where: { syncRunId_sourceRow_code: { syncRunId, sourceRow, code } },
    create: { syncRunId, sourceRow, code, message, ...(details ? { details } : {}) },
    update: { message, ...(details ? { details } : {}) },
  });
}

async function ensureSyncRun(params: {
  id: string;
  spreadsheetId: string;
  sheetId: number;
  sheetName: SheetName;
  snapshotFingerprint: string;
  expectedRows: number;
  source: string;
}) {
  const { id, spreadsheetId, sheetId, sheetName, snapshotFingerprint, expectedRows, source } = params;
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`${spreadsheetId}:${sheetId}:sync-run`}))::text`;
    const existing = await tx.sheetSyncRun.findUnique({ where: { id } });
    if (existing) {
      if (existing.spreadsheetId !== spreadsheetId || existing.sheetId !== sheetId) {
        throw new Error("Sync run ID is already bound to another sheet.");
      }
      if (existing.snapshotFingerprint !== snapshotFingerprint) {
        return { mismatch: true as const, run: existing };
      }
      if (existing.status !== "running" && existing.status !== "completed") {
        throw new Error(`Sync run ${id} is ${existing.status} and cannot continue.`);
      }
      return { mismatch: false as const, run: existing };
    }
    const latest = await tx.sheetSyncRun.aggregate({
      where: { spreadsheetId, sheetId },
      _max: { generation: true },
    });
    const bootstrapImport = (await tx.content.count({ where: { sheetName } })) === 0;
    const run = await tx.sheetSyncRun.create({
      data: {
        id,
        spreadsheetId,
        sheetId,
        sheetName,
        generation: (latest._max.generation ?? 0) + 1,
        snapshotFingerprint,
        expectedRows,
        source,
        bootstrapImport,
      },
    });
    return { mismatch: false as const, run };
  }, { timeout: 15_000 });
  if (result.mismatch) {
    await prisma.sheetSyncRun.update({
      where: { id },
      data: { status: "inconsistent", errorMessage: "Sheet contents changed during this sync run." },
    });
    throw new Error(`Sheet snapshot changed during sync for ${sheetName}; no further rows were processed.`);
  }
  return result.run;
}

async function syncContentRow(params: {
  sheetName: SheetName;
  mapping: (typeof SHEET_MAPPING)[SheetName];
  headers: string[];
  row: string[];
  fingerprintRow: string[];
  sheetRow: number;
  spreadsheetId: string;
  sheetId: number;
  syncRunId: string;
  imageOverride?: RowSnapshotInput;
  duplicateInSource: boolean;
  bootstrapImport: boolean;
}): Promise<"saved" | "review" | "skipped"> {
  const { sheetName, mapping, headers, row, fingerprintRow, sheetRow, spreadsheetId, sheetId, syncRunId, imageOverride, duplicateInSource, bootstrapImport } = params;
  const title = getCell(headers, row, mapping.titleCols);
  if (!title) return "skipped";

  const specialData: Record<string, string | null> = {};
  for (const [field, candidates] of Object.entries(mapping.specialCols)) {
    specialData[field] = getCell(headers, row, candidates);
  }
  const author = specialData.author || null;
  const rawImageValue = getCell(headers, row, mapping.imageCols);
  const rowFingerprint = buildRowFingerprint(headers, fingerprintRow);
  const overrideIsCurrent = imageOverride
    ? isRowSnapshotCurrent(imageOverride.rowFingerprint, rowFingerprint)
    : false;
  const sourceImageUrl = normalizeImageSource(
    overrideIsCurrent ? imageOverride?.sourceImageUrl ?? null : rawImageValue,
  );
  const imageSnapshotUnresolved = Boolean(
    (imageOverride?.imageDetected && !overrideIsCurrent) ||
    (imageOverride?.imageDetected && !sourceImageUrl) ||
    (rawImageValue && !sourceImageUrl),
  );
  if (imageSnapshotUnresolved) {
    await recordSyncError(
      syncRunId,
      sheetRow,
      "image_unresolved",
      overrideIsCurrent ? "Image value could not be resolved to a URL." : "Image snapshot did not match or resolve for this row.",
      { sourceImageUrl },
    );
  }
  const imageHeaders = new Set(mapping.imageCols.map(normalizeGenreKey));
  const imageColumnIndex = findHeaderIndex(headers, mapping.imageCols);
  const imageFormula = overrideIsCurrent && imageColumnIndex >= 0
    ? imageOverride?.formulas[imageColumnIndex] ?? null
    : null;
  const rawData = Object.fromEntries(headers.flatMap((header, index) =>
    imageHeaders.has(normalizeGenreKey(header))
      ? []
      : [[cleanText(header) || `column_${index + 1}`, row[index] ?? null]],
  ));
  const contentFields = {
    type: mapping.type as ContentType,
    title,
    author,
    doujinshiTitle: specialData.doujinshiTitle ?? null,
    doujinka: specialData.doujinka ?? null,
    fanficTitle: specialData.fanficTitle ?? null,
    cp: specialData.cp ?? null,
    originalWork: specialData.originalWork ?? null,
    purityTags: parseMultiValue(getCell(headers, row, COMMON_COLS.purityTags)),
    status: normalizeStatus(getCell(headers, row, COMMON_COLS.status)),
    noteTags: parseMultiValue(getCell(headers, row, COMMON_COLS.noteTags)),
    warningTags: parseMultiValue(getCell(headers, row, COMMON_COLS.warningTags)),
    genres: cleanGenreTags([getCell(headers, row, mapping.genreCols)]),
    summary: getCell(headers, row, COMMON_COLS.summary),
    whereToAccess: normalizeAccessUrl(getCell(headers, row, mapping.accessCols)),
    xuatBan: specialData.xuatBan ?? null,
  };
  const normalizedData = normalizedContentData({
    type: contentFields.type,
    title: contentFields.title,
    author: contentFields.author,
    doujinshiTitle: contentFields.doujinshiTitle ?? null,
    doujinka: contentFields.doujinka ?? null,
    fanficTitle: contentFields.fanficTitle ?? null,
    cp: contentFields.cp ?? null,
    originalWork: contentFields.originalWork ?? null,
    purityTags: contentFields.purityTags,
    status: contentFields.status,
    noteTags: contentFields.noteTags,
    warningTags: contentFields.warningTags,
    genres: contentFields.genres,
    summary: contentFields.summary,
    xuatBan: contentFields.xuatBan ?? null,
    whereToAccess: contentFields.whereToAccess,
  });
  const metadataFingerprint = buildMetadataFingerprint(normalizedData);
  let imageFingerprint = buildImageFingerprint(sourceImageUrl);
  const snapshot = await prisma.sheetRowSnapshot.upsert({
    where: { syncRunId_sourceRow: { syncRunId, sourceRow: sheetRow } },
    create: {
      syncRunId,
      spreadsheetId,
      sheetId,
      sheetName,
      sourceRow: sheetRow,
      rowFingerprint,
      metadataFingerprint,
      imageFingerprint,
      rawData: {
        headers,
        values: row,
        formulas: overrideIsCurrent ? imageOverride?.formulas ?? [] : [],
        content: rawData,
      },
      normalizedData,
      imageData: {
        rawValue: rawImageValue,
        formula: imageFormula,
        sourceUrl: sourceImageUrl,
        detected: imageOverride?.imageDetected ?? Boolean(rawImageValue),
        resolved: Boolean(sourceImageUrl && (!imageOverride || overrideIsCurrent)),
        overrideFingerprint: imageOverride?.rowFingerprint ?? null,
      },
      status: "staged",
    },
    update: {},
  });
  const candidates = await findIdentityCandidates({
    spreadsheetId,
    sheetId,
    sheetName,
    rowFingerprint,
    metadataFingerprint,
    normalizedData,
  });
  const resolution = resolveIdentity(rowFingerprint, metadataFingerprint, candidates, duplicateInSource);
  if (shouldBootstrapNewRow(bootstrapImport, resolution, duplicateInSource)) {
    const contentKey = buildContentKey(sheetName, sheetRow);
    const content = await prisma.content.upsert({
      where: { contentKey },
      create: {
        stableKey: buildStableKey(sheetName, title, author),
        contentKey,
        sheetName,
        sheetRow,
        ...contentFields,
        rawData,
        imageUrl: null,
        sourceImageUrl: null,
      },
      update: {
        stableKey: buildStableKey(sheetName, title, author),
        sheetName,
        sheetRow,
        ...contentFields,
        rawData,
      },
      select: { id: true },
    });
    let uploadedImage: { url: string; contentHash: string } | null = null;
    let imageError: string | null = null;
    if (sourceImageUrl) {
      try {
        uploadedImage = await uploadImageFromUrlWithHash(sourceImageUrl, content.id);
        if (!uploadedImage) imageError = "Image storage is not configured; no cover was stored.";
      } catch (error) {
        imageError = error instanceof Error ? error.message : "Image validation or upload failed.";
      }
    }
    if (uploadedImage) {
      imageFingerprint = uploadedImage.contentHash;
      await prisma.content.update({
        where: { id: content.id },
        data: { imageUrl: uploadedImage.url, sourceImageUrl },
      });
    } else if (imageError) {
      await recordSyncError(syncRunId, sheetRow, "image_unresolved", imageError, { sourceImageUrl });
    }
    await prisma.sheetRowSnapshot.update({
      where: { id: snapshot.id },
      data: {
        contentId: content.id,
        status: "matched",
        imageFingerprint,
        imageData: {
          rawValue: rawImageValue,
          formula: imageFormula,
          sourceUrl: sourceImageUrl,
          detected: imageOverride?.imageDetected ?? Boolean(rawImageValue),
          resolved: Boolean(sourceImageUrl && (!imageOverride || overrideIsCurrent)),
          overrideFingerprint: imageOverride?.rowFingerprint ?? null,
          validatedImageUrl: uploadedImage?.url ?? null,
          contentHash: uploadedImage?.contentHash ?? null,
          error: imageError,
        },
      },
    });
    return "saved";
  }
  if (resolution.kind === "review") {
    const identityKey = buildReviewIdentityKey(rowFingerprint, sheetRow, duplicateInSource);
    const priorReview = await prisma.sheetSyncReview.findUnique({
      where: { spreadsheetId_sheetId_identityKey: { spreadsheetId, sheetId, identityKey } },
      select: { id: true, status: true },
    });
    if (priorReview?.status === "ignored") {
      await prisma.sheetRowSnapshot.update({ where: { id: snapshot.id }, data: { status: "ignored" } });
      return "skipped";
    }
    await prisma.sheetRowSnapshot.update({ where: { id: snapshot.id }, data: { status: "review" } });
    const reviewData = {
      snapshotId: snapshot.id,
      spreadsheetId,
      sheetId,
      identityKey,
      reason: resolution.reason,
      candidateContentIds: [...new Set(candidates.map((candidate) => candidate.contentId))],
    };
    if (priorReview) {
      await prisma.sheetSyncReview.update({
        where: { id: priorReview.id },
        data: { ...reviewData, status: "pending" },
      });
    } else {
      await prisma.sheetSyncReview.create({ data: reviewData });
    }
    return "review";
  }

  const existing = await prisma.content.findUnique({
    where: { id: resolution.contentId },
    select: { id: true, imageUrl: true, sourceImageUrl: true },
  });
  if (!existing) {
    await recordSyncError(syncRunId, sheetRow, "identity_content_missing", "The matched Content no longer exists.", { contentId: resolution.contentId });
    return "review";
  }

  let uploadedImageUrl: string | null = null;
  let acceptedSourceImageUrl: string | null = null;
  let imageError: string | null = null;
  const activeImageIsAvailable = existing.imageUrl
    ? await isCloudinaryImageAvailable(existing.imageUrl)
    : false;
  const sourceNeedsUpload = Boolean(sourceImageUrl && (
    sourceImageUrl !== existing.sourceImageUrl ||
    isExpiringGoogleImageUrl(sourceImageUrl) ||
    !activeImageIsAvailable
  ));
  if (sourceNeedsUpload && sourceImageUrl) {
    try {
      const upload = await uploadImageFromUrlWithHash(sourceImageUrl, existing.id, existing.imageUrl);
      if (upload) {
        uploadedImageUrl = upload.url;
        imageFingerprint = upload.contentHash;
        acceptedSourceImageUrl = sourceImageUrl;
      }
      else imageError = "Image storage is not configured; the active cover was preserved.";
    } catch (error) {
      imageError = error instanceof Error ? error.message : "Image validation or upload failed.";
    }
  }
  if (imageOverride && !overrideIsCurrent) {
    imageError = "Embedded image override did not match the row snapshot.";
  } else if ((rawImageValue || imageOverride?.imageDetected) && !sourceImageUrl) {
    imageError = "Image value could not be resolved to a URL.";
  } else if (imageFormula && /IMAGE\s*\(/i.test(imageFormula) && !sourceImageUrl) {
    imageError = "IMAGE() formula did not resolve to a usable source URL.";
  }
  if (imageError) {
    await recordSyncError(syncRunId, sheetRow, "image_unresolved", imageError, { sourceImageUrl });
  }
  await prisma.sheetRowSnapshot.update({
    where: { id: snapshot.id },
    data: {
      contentId: existing.id,
      status: "matched",
      imageFingerprint,
      imageData: {
        rawValue: rawImageValue,
        formula: imageFormula,
        sourceUrl: acceptedSourceImageUrl ?? sourceImageUrl,
        detected: imageOverride?.imageDetected ?? Boolean(rawImageValue),
        resolved: Boolean(sourceImageUrl && (!imageOverride || overrideIsCurrent)),
        overrideFingerprint: imageOverride?.rowFingerprint ?? null,
        validatedImageUrl: uploadedImageUrl,
        contentHash: uploadedImageUrl ? imageFingerprint : null,
        error: imageError,
      },
    },
  });
  return "saved";
}

function snapshotJsonRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function snapshotRawData(value: unknown): Record<string, string | null> {
  const record = snapshotJsonRecord(value);
  const content = snapshotJsonRecord(record.content);
  return Object.fromEntries(
    Object.entries(content).map(([key, item]) => [key, typeof item === "string" ? item : null]),
  );
}

async function finalizeSyncRun(syncRunId: string) {
  return prisma.$transaction(async (tx) => {
    const run = await tx.sheetSyncRun.findUnique({ where: { id: syncRunId } });
    if (!run) throw new Error(`Sync run ${syncRunId} disappeared before finalization.`);
    if (run.status !== "running") return run.status;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`${run.spreadsheetId}:${run.sheetId}:sync-run`}))::text`;
    const latest = await tx.sheetSyncRun.findFirst({
      where: { spreadsheetId: run.spreadsheetId, sheetId: run.sheetId },
      orderBy: { generation: "desc" },
      select: { generation: true },
    });
    if (!shouldCommitGeneration(run.generation, latest?.generation ?? run.generation)) {
      await tx.sheetSyncRun.update({
        where: { id: run.id },
        data: { status: "stale", errorMessage: "A newer sync run superseded this snapshot." },
      });
      return "stale";
    }

    const snapshots = await tx.sheetRowSnapshot.findMany({
      where: { syncRunId: run.id, status: "matched", contentId: { not: null } },
      orderBy: { sourceRow: "asc" },
    });
    for (const snapshot of snapshots) {
      if (!snapshot.contentId) continue;
      const current = await tx.content.findUnique({
        where: { id: snapshot.contentId },
        select: { id: true, imageUrl: true, sourceImageUrl: true, sheetRow: true, contentKey: true, rawData: true },
      });
      if (!current) {
        await tx.sheetSyncError.create({
          data: {
            syncRunId: run.id,
            sourceRow: snapshot.sourceRow,
            code: "identity_content_missing",
            message: "The matched Content no longer exists at finalization.",
            details: { contentId: snapshot.contentId },
          },
        });
        continue;
      }

      const imageData = snapshotJsonRecord(snapshot.imageData);
      const validatedImageUrl = typeof imageData.validatedImageUrl === "string"
        ? imageData.validatedImageUrl
        : null;
      const sourceImageUrl = typeof imageData.sourceUrl === "string" ? imageData.sourceUrl : null;
      const currentIdentity = await tx.sheetIdentityRegistry.findUnique({
        where: {
          spreadsheetId_sheetId_contentId: {
            spreadsheetId: snapshot.spreadsheetId,
            sheetId: snapshot.sheetId,
            contentId: current.id,
          },
        },
        select: { imageFingerprint: true },
      });
      const committedImageFingerprint = typeof imageData.contentHash === "string"
        ? imageData.contentHash
        : currentIdentity?.imageFingerprint ?? null;
      const imageChanged = Boolean(validatedImageUrl) &&
        (current.imageUrl !== validatedImageUrl || current.sourceImageUrl !== sourceImageUrl);
      const contentKey = buildContentKey(snapshot.sheetName, snapshot.sourceRow);
      const contentRawData = snapshotRawData(snapshot.rawData);
      const contentChanged = current.sheetRow !== snapshot.sourceRow ||
        current.contentKey !== contentKey ||
        fingerprint(current.rawData) !== fingerprint(contentRawData) ||
        imageChanged;
      if (contentChanged) {
        await tx.content.update({
          where: { id: current.id },
          data: {
            contentKey,
            sheetRow: snapshot.sourceRow,
            rawData: contentRawData,
            ...(imageChanged ? { imageUrl: validatedImageUrl, sourceImageUrl } : {}),
          },
        });
      }
      if (imageChanged) {
        await tx.contentImageHistory.create({
          data: {
            contentId: current.id,
            previousImageUrl: current.imageUrl,
            nextImageUrl: validatedImageUrl,
            previousSourceUrl: current.sourceImageUrl,
            nextSourceUrl: sourceImageUrl,
            imageFingerprint: typeof imageData.contentHash === "string" ? imageData.contentHash : snapshot.imageFingerprint,
            snapshotId: snapshot.id,
          },
        });
      }
      await tx.sheetIdentityRegistry.upsert({
        where: {
          spreadsheetId_sheetId_contentId: {
            spreadsheetId: snapshot.spreadsheetId,
            sheetId: snapshot.sheetId,
            contentId: current.id,
          },
        },
        create: {
          spreadsheetId: snapshot.spreadsheetId,
          sheetId: snapshot.sheetId,
          sheetName: snapshot.sheetName,
          contentId: current.id,
          rowFingerprint: snapshot.rowFingerprint,
          metadataFingerprint: snapshot.metadataFingerprint,
          imageFingerprint: committedImageFingerprint,
          latestSnapshotId: snapshot.id,
          latestGeneration: run.generation,
        },
        update: {
          sheetName: snapshot.sheetName,
          rowFingerprint: snapshot.rowFingerprint,
          metadataFingerprint: snapshot.metadataFingerprint,
          imageFingerprint: committedImageFingerprint,
          latestSnapshotId: snapshot.id,
          latestGeneration: run.generation,
          lastSeenAt: new Date(),
        },
      });
      await tx.sheetSyncReview.updateMany({
        where: {
          spreadsheetId: snapshot.spreadsheetId,
          sheetId: snapshot.sheetId,
          identityKey: snapshot.rowFingerprint,
          status: "pending",
        },
        data: {
          status: "resolved",
          resolution: "automatic-exact-match",
          resolvedContentId: current.id,
          resolvedAt: new Date(),
        },
      });
    }
    await tx.sheetSyncRun.update({
      where: { id: run.id },
      data: {
        status: "completed",
        processedRows: snapshots.length,
        savedRows: snapshots.length,
        reviewRows: await tx.sheetSyncReview.count({ where: { snapshot: { syncRunId: run.id } } }),
        completedAt: new Date(),
      },
    });
    return "completed";
  }, { timeout: 120_000 });
}

async function getSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });

  return google.sheets({ version: "v4", auth });
}

export async function syncSheetBatch(
  sheetName: SheetName,
  batchStart: number,
  batchSize: number = DEFAULT_BATCH_SIZE,
  rowSnapshots: ReadonlyMap<number, RowSnapshotInput> = new Map(),
  requestedRunId?: string,
  source = "apps-script",
): Promise<SyncBatchResult> {
  const scope = `${sheetName}#${batchStart}`;
  const mapping = SHEET_MAPPING[sheetName];
  if (!mapping) throw new Error(`Unknown sheet: ${sheetName}`);
  if (!Number.isSafeInteger(batchStart) || batchStart < 0 || !Number.isSafeInteger(batchSize) || batchSize < 1) {
    throw new Error("Invalid sync batch range.");
  }

  log(scope, "batch start", { batchStart, batchSize });

  const sheets = await getSheetsClient();
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId: SPREADSHEET_ID,
    fields: "sheets.properties(sheetId,title)",
  });
  const sheetProperties = metadata.data.sheets?.map((item) => item.properties)
    .find((item) => item?.title === sheetName);
  if (!sheetProperties || typeof sheetProperties.sheetId !== "number") {
    throw new Error(`Sheet metadata not found for ${sheetName}.`);
  }
  const sheetId = sheetProperties.sheetId;

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${escapeSheetName(sheetName)}!A:ZZ`,
    valueRenderOption: "FORMATTED_VALUE",
    dateTimeRenderOption: "FORMATTED_STRING",
  });

  const formulaResponse = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${escapeSheetName(sheetName)}!A:ZZ`,
    valueRenderOption: "FORMULA",
    dateTimeRenderOption: "FORMATTED_STRING",
  });
  const formattedRows = (res.data.values ?? []).map((row) => row.map((value) => String(value ?? "")));
  const formulaRows = (formulaResponse.data.values ?? []).map((row) => row.map((value) => String(value ?? "")));
  const rows = Array.from({ length: Math.max(formattedRows.length, formulaRows.length) }, (_, rowIndex) => {
    const formatted = formattedRows[rowIndex] ?? [];
    const formulas = formulaRows[rowIndex] ?? [];
    return Array.from({ length: Math.max(formatted.length, formulas.length) }, (_, columnIndex) => formatted[columnIndex] ?? "");
  });
  const verificationResponse = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${escapeSheetName(sheetName)}!A:ZZ`,
    valueRenderOption: "FORMATTED_VALUE",
    dateTimeRenderOption: "FORMATTED_STRING",
  });
  const verifiedRows = (verificationResponse.data.values ?? []).map((row) => row.map((value) => String(value ?? "")));
  if (fingerprint(rows) !== fingerprint(verifiedRows)) {
    throw new Error(`Sheet changed while the source snapshot was being read for ${sheetName}; no batch was staged.`);
  }
  log(scope, "rows fetched", { totalRawRows: rows.length });

  if (rows.length === 0) {
    return {
      ok: true,
      syncRunId: null,
      sheetName,
      headerRowNumber: 0,
      dataStartRowNumber: 0,
      batchStart,
      batchSize,
      totalRows: 0,
      done: true,
      nextBatch: null,
      processedRows: 0,
      savedRows: 0,
      reviewRows: 0,
      skippedRows: 0,
    };
  }

  const {
    headerRowNumber,
    dataStartRowIndex,
    dataStartRowNumber,
    headers,
    bestScore,
  } = detectHeaderRow(rows, mapping, sheetName);

  if (bestScore < 2) {
    throw new Error(`Could not confidently identify the header row in ${sheetName}; no rows were synchronized.`);
  }

  const dataRows = rows.slice(dataStartRowIndex);
  const canonicalRows = dataRows.map((row, rowIndex) => row.map((value, columnIndex) => {
    const formula = formulaRows[dataStartRowIndex + rowIndex]?.[columnIndex] ?? "";
    return formula.startsWith("=") ? formula : value;
  }));
  const snapshotFingerprint = fingerprint([headers, canonicalRows]);
  const requestRunId = requestedRunId?.trim() || randomUUID();
  if (requestRunId.length > 120 || !/^[a-zA-Z0-9._:-]+$/.test(requestRunId)) {
    throw new Error("Invalid sync run ID.");
  }
  const syncRunId = `${requestRunId}:${sheetId}`;
  const syncRun = await ensureSyncRun({
    id: syncRunId,
    spreadsheetId: SPREADSHEET_ID,
    sheetId,
    sheetName,
    snapshotFingerprint,
    expectedRows: dataRows.length,
    source,
  });
  if (batchStart > syncRun.processedRows) {
    await prisma.sheetSyncRun.update({
      where: { id: syncRun.id },
      data: { status: "failed", errorMessage: `Batch gap detected: expected at most ${syncRun.processedRows}, received ${batchStart}.` },
    });
    throw new Error(`Sync batch gap for ${sheetName}; expected batch offset ${syncRun.processedRows}, received ${batchStart}.`);
  }
  if (syncRun.status === "completed") {
    return {
      ok: true, syncRunId, sheetName, headerRowNumber, dataStartRowNumber, batchStart, batchSize,
      totalRows: dataRows.length, done: true, nextBatch: null,
      processedRows: 0, savedRows: 0, reviewRows: 0, skippedRows: 0,
    };
  }
  const totalRows = dataRows.length;
  const end = Math.min(batchStart + batchSize, totalRows);
  const batchRows = dataRows.slice(batchStart, end);
  const firstBatchSourceRow = dataStartRowNumber + batchStart;
  const lastBatchSourceRow = firstBatchSourceRow + batchRows.length - 1;
  for (const sourceRow of rowSnapshots.keys()) {
    if (sourceRow < firstBatchSourceRow || sourceRow > lastBatchSourceRow) {
      throw new Error(`Row snapshot source row ${sourceRow} is outside the current ${sheetName} batch.`);
    }
    if (!formulaRowCoversHeaders(rowSnapshots.get(sourceRow)?.formulas.length ?? 0, headers.length)) {
      throw new Error(`Row snapshot formula data is incomplete for ${sheetName} at source row ${sourceRow}.`);
    }
  }
  const duplicateKeys = new Map<string, number>();
  const metadataKeys = dataRows.map((row) => {
    const key = metadataFingerprintForRow(mapping, headers, row);
    duplicateKeys.set(key, (duplicateKeys.get(key) ?? 0) + 1);
    return key;
  });

  log(scope, "batch resolved", {
    headerRowNumber,
    dataStartRowNumber,
    totalRows,
    batchRows: batchRows.length,
    startRowNumber: dataStartRowNumber + batchStart,
    endRowNumber: dataStartRowNumber + batchStart + batchRows.length - 1,
  });

  let processedRows = 0;
  let savedRows = 0;
  let skippedRows = 0;
  let reviewRows = 0;

  for (let i = 0; i < batchRows.length; i++) {
    const row = batchRows[i];
    const sheetRow = dataStartRowIndex + batchStart + i + 1;
    processedRows += 1;
    const imageOverride = rowSnapshots.get(sheetRow);
    if (imageOverride && imageOverride.sourceRow !== sheetRow) {
      await recordSyncError(syncRunId, sheetRow, "invalid_image_row_reference", "Image override source row did not match its payload row.");
      reviewRows += 1;
      continue;
    }
    const result = await syncContentRow({
      sheetName,
      mapping,
      headers,
      row,
      fingerprintRow: canonicalRows[batchStart + i] ?? row,
      sheetRow,
      spreadsheetId: SPREADSHEET_ID,
      sheetId,
      syncRunId,
      imageOverride,
      duplicateInSource: (duplicateKeys.get(metadataKeys[batchStart + i]) ?? 0) > 1,
      bootstrapImport: syncRun.bootstrapImport,
    });
    if (result === "saved") savedRows += 1;
    else if (result === "review") reviewRows += 1;
    else skippedRows += 1;
  }

  const done = end >= totalRows;
  const nextBatch = done ? null : batchStart + batchSize;
  const [savedSnapshotCount, reviewSnapshotCount] = await Promise.all([
    prisma.sheetRowSnapshot.count({ where: { syncRunId, status: "matched" } }),
    prisma.sheetSyncReview.count({ where: { snapshot: { syncRunId } } }),
  ]);
  await prisma.sheetSyncRun.update({
    where: { id: syncRunId },
    data: {
      processedRows: end,
      savedRows: savedSnapshotCount,
      reviewRows: reviewSnapshotCount,
    },
  });
  if (done) {
    const status = await finalizeSyncRun(syncRunId);
    if (status !== "completed") {
      throw new Error(`Sync run ${syncRunId} ended with status ${status}; no final snapshot was committed.`);
    }
  }

  log(scope, "batch done", {
    processedRows,
    savedRows,
    skippedRows,
    reviewRows,
    done,
    nextBatch,
  });

  return {
    ok: true,
    syncRunId,
    sheetName,
    headerRowNumber,
    dataStartRowNumber,
    batchStart,
    batchSize,
    totalRows,
    done,
    nextBatch,
    processedRows,
    savedRows,
    reviewRows,
    skippedRows,
  };
}

export async function syncWorkbookChunk(
  cursor?: Partial<SyncCursor> | null,
  maxBatchesPerRun: number = 2,
  batchSize: number = DEFAULT_BATCH_SIZE
): Promise<SyncWorkbookChunkResult> {
  let sheetIndex = Math.max(0, cursor?.sheetIndex ?? 0);
  let batchStart = Math.max(0, cursor?.batchStart ?? 0);
  let runId = cursor?.runId ?? randomUUID();

  const sheets: SyncBatchResult[] = [];
  let batchesRun = 0;
  let processedRows = 0;
  let savedRows = 0;
  let skippedRows = 0;

  log("workbook", "chunk start", {
    sheetIndex,
    batchStart,
    maxBatchesPerRun,
    batchSize,
  });

  while (sheetIndex < SHEET_NAMES.length && batchesRun < maxBatchesPerRun) {
    const sheetName = SHEET_NAMES[sheetIndex];
    log("workbook", "run batch", {
      sheetIndex,
      sheetName,
      batchStart,
      batchesRun,
    });

    const result = await syncSheetBatch(sheetName, batchStart, batchSize, new Map(), runId, "vercel-cron");
    sheets.push(result);

    batchesRun += 1;
    processedRows += result.processedRows;
    savedRows += result.savedRows;
    skippedRows += result.skippedRows;

    if (result.done || result.nextBatch === null) {
      sheetIndex += 1;
      batchStart = 0;
      runId = randomUUID();
      continue;
    }

    batchStart = result.nextBatch;
  }

  const done = sheetIndex >= SHEET_NAMES.length;
  const nextCursor = done ? null : { sheetIndex, batchStart, runId };

  log("workbook", "chunk done", {
    done,
    nextCursor,
    batchesRun,
    processedRows,
    savedRows,
    skippedRows,
  });

  return {
    ok: true,
    done,
    nextCursor,
    batchesRun,
    sheets,
    totals: {
      processedRows,
      savedRows,
      skippedRows,
    },
  };
}

export async function syncWorkbook() {
  const summary = {
    ok: true as const,
    sheets: [] as Awaited<ReturnType<typeof syncSheetBatch>>[],
  };

  for (const sheetName of SHEET_NAMES) {
    let batchStart = 0;
    const runId = randomUUID();

    while (true) {
      const result = await syncSheetBatch(
        sheetName,
        batchStart,
        DEFAULT_BATCH_SIZE,
        new Map(),
        runId,
        "manual-api",
      );
      summary.sheets.push(result);

      if (result.done || result.nextBatch === null) break;
      batchStart = result.nextBatch;
    }
  }

  return summary;
}
