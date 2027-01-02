// src/lib/sync-sheets.ts
import { google } from "googleapis";
import prisma from "./prisma";
import {
  SHEET_MAPPING,
  COMMON_COLS,
  SHEET_NAMES,
  type SheetName,
  type ContentType,
} from "./sheet-mapping";
import { buildContentKey, buildStableKey, normalizeKey } from "./content-key";
import { deleteCloudinaryImage, isCloudinaryImageAvailable, uploadImageFromUrl } from "./image-uploader";
import { cleanGenreTags, normalizeGenreKey } from "./genre-cleaner";

const SPREADSHEET_ID =
  process.env.GOOGLE_SPREADSHEET_ID ??
  "1SREzjYFG__kz-PUOdqMzMQEO3BVmOFOMdFijWzyszj0";

const DEFAULT_BATCH_SIZE = 100;
const HEADER_ROW_NUMBER = 3;

export type SyncBatchResult = {
  ok: true;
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
  skippedRows: number;
};

export type SyncCursor = {
  sheetIndex: number;
  batchStart: number;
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

function columnLetter(index: number): string {
  let value = index + 1;
  let result = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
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

function resolveFinalImageUrl(params: {
  existingImageUrl?: string | null;
  existingSourceImageUrl?: string | null;
  existingImageIsAvailable: boolean;
  sourceImageUrl: string | null;
  uploadedImageUrl?: string | null;
}): string | null {
  const { existingImageUrl, existingSourceImageUrl, existingImageIsAvailable, sourceImageUrl, uploadedImageUrl } = params;

  if (!sourceImageUrl) {
    return null;
  }

  if (existingSourceImageUrl === sourceImageUrl) {
    return uploadedImageUrl ?? (existingImageIsAvailable ? existingImageUrl : null) ?? sourceImageUrl;
  }

  return uploadedImageUrl ?? sourceImageUrl;
}

async function syncContentRow(params: {
  sheetName: SheetName;
  mapping: (typeof SHEET_MAPPING)[SheetName];
  headers: string[];
  row: string[];
  sheetRow: number;
  sourceImageUrlOverride?: string;
}): Promise<boolean> {
  const { sheetName, mapping, headers, row, sheetRow, sourceImageUrlOverride } = params;
  const title = getCell(headers, row, mapping.titleCols);
  const sheetRecordId = getCell(headers, row, ["record_id", "Record ID", "record id"]);
  if (!title) return false;

  const contentKey = buildContentKey(sheetName, sheetRow);
  const specialData: Record<string, string | null> = {};
  for (const [field, candidates] of Object.entries(mapping.specialCols)) {
    specialData[field] = getCell(headers, row, candidates);
  }
  const author = specialData.author || null;
  const stableKey = buildStableKey(sheetName, title, author);
  const sourceImageUrl = normalizeImageSource(sourceImageUrlOverride ?? getCell(headers, row, mapping.imageCols));
  const imageHeaders = new Set(mapping.imageCols.map(normalizeGenreKey));
  const rawData = Object.fromEntries(headers.flatMap((header, index) =>
    imageHeaders.has(normalizeGenreKey(header))
      ? []
      : [[cleanText(header) || `column_${index + 1}`, row[index] ?? null]],
  ));

  const select = { id: true, sheetRecordId: true, stableKey: true, title: true, author: true, imageUrl: true, sourceImageUrl: true } as const;
  let existing = sheetRecordId
    ? await prisma.content.findUnique({ where: { sheetRecordId }, select })
    : null;
  if (!existing) {
    const sameKey = await prisma.content.findMany({ where: { sheetName, stableKey }, select, take: 2 });
    if (sameKey.length === 1 && (!sameKey[0].sheetRecordId || sameKey[0].sheetRecordId === sheetRecordId)) {
      existing = sameKey[0];
    }
  }
  // A source URL can safely bridge title/author edits if it uniquely identifies
  // one row in this sheet. Position alone is intentionally never an identity.
  if (!existing && sourceImageUrl) {
    const sameSource = await prisma.content.findMany({ where: { sheetName, sourceImageUrl }, select, take: 2 });
    if (sameSource.length === 1 && (!sameSource[0].sheetRecordId || sameSource[0].sheetRecordId === sheetRecordId)) {
      existing = sameSource[0];
    }
  }

  let uploadedImageUrl: string | null = null;
  const imageIdentity = sheetRecordId ?? existing?.id ?? stableKey;
  const sourceIsExpiring = isExpiringGoogleImageUrl(sourceImageUrl);
  const currentImageIsAvailable = sourceImageUrl && existing?.imageUrl && !sourceIsExpiring
    ? await isCloudinaryImageAvailable(existing.imageUrl)
    : true;
  const shouldUpload = Boolean(sourceImageUrl && (
    sourceImageUrl !== existing?.sourceImageUrl || !currentImageIsAvailable || sourceIsExpiring
  ));
  if (sourceImageUrl && shouldUpload) {
    try {
      uploadedImageUrl = await uploadImageFromUrl(sourceImageUrl, imageIdentity, existing?.imageUrl);
    } catch (error) {
      console.error(`[junai-sync][${sheetName}#${sheetRow}] cover upload failed`, error);
    }
  }
  const imageUrl = resolveFinalImageUrl({
    existingImageUrl: existing?.imageUrl,
    existingSourceImageUrl: existing?.sourceImageUrl,
    existingImageIsAvailable: currentImageIsAvailable,
    sourceImageUrl,
    uploadedImageUrl,
  });

  const data = {
    ...(sheetRecordId ? { sheetRecordId } : {}),
    stableKey,
    contentKey,
    sheetName,
    sheetRow,
    type: mapping.type as ContentType,
    title,
    imageUrl,
    sourceImageUrl,
    purityTags: parseMultiValue(getCell(headers, row, COMMON_COLS.purityTags)),
    status: normalizeStatus(getCell(headers, row, COMMON_COLS.status)),
    noteTags: parseMultiValue(getCell(headers, row, COMMON_COLS.noteTags)),
    warningTags: parseMultiValue(getCell(headers, row, COMMON_COLS.warningTags)),
    genres: cleanGenreTags([getCell(headers, row, mapping.genreCols)]),
    summary: getCell(headers, row, COMMON_COLS.summary),
    rawData,
    whereToAccess: normalizeAccessUrl(getCell(headers, row, mapping.accessCols)),
    ...specialData,
  };

  if (existing) {
    await prisma.content.update({ where: { id: existing.id }, data });
  } else {
    await prisma.content.create({ data });
  }
  if (existing?.sourceImageUrl !== sourceImageUrl && existing?.imageUrl && existing.imageUrl !== imageUrl) {
    try {
      await deleteCloudinaryImage(existing.imageUrl);
    } catch (error) {
      console.error(`[junai-sync][${sheetName}#${sheetRow}] previous Cloudinary cover cleanup failed`, error);
    }
  }
  return true;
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
  imageSourceOverrides: ReadonlyMap<string, string> = new Map(),
): Promise<SyncBatchResult> {
  const scope = `${sheetName}#${batchStart}`;
  const mapping = SHEET_MAPPING[sheetName];
  if (!mapping) throw new Error(`Unknown sheet: ${sheetName}`);

  log(scope, "batch start", { batchStart, batchSize });

  const sheets = await getSheetsClient();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${escapeSheetName(sheetName)}!A:ZZ`,
    valueRenderOption: "FORMULA",
    dateTimeRenderOption: "FORMATTED_STRING",
  });

  const rows = res.data.values ?? [];
  log(scope, "rows fetched", { totalRawRows: rows.length });

  if (rows.length === 0) {
    return {
      ok: true,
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
    log(scope, "warning low header score", {
      headerRowNumber,
      bestScore,
      expectedAtRow3: rows[HEADER_ROW_NUMBER - 1]?.slice(0, 12),
    });
  }

  const dataRows = rows.slice(dataStartRowIndex);
  const totalRows = dataRows.length;
  const end = Math.min(batchStart + batchSize, totalRows);
  const batchRows = dataRows.slice(batchStart, end);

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

  for (let i = 0; i < batchRows.length; i++) {
    const row = batchRows[i];
    const sheetRow = dataStartRowIndex + batchStart + i + 1;
    processedRows += 1;
    const rowRecordId = getCell(headers, row, ["record_id", "Record ID", "record id"]);
    const sourceImageUrlOverride = (rowRecordId ? imageSourceOverrides.get(`id:${rowRecordId}`) : undefined)
      ?? imageSourceOverrides.get(`row:${sheetRow}`);
    const saved = await syncContentRow({ sheetName, mapping, headers, row, sheetRow, sourceImageUrlOverride });
    if (saved) savedRows += 1;
    else skippedRows += 1;
  }

  const done = end >= totalRows;
  const nextBatch = done ? null : batchStart + batchSize;

  log(scope, "batch done", {
    processedRows,
    savedRows,
    skippedRows,
    done,
    nextBatch,
  });

  return {
    ok: true,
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
    skippedRows,
  };
}

export async function syncSheetRecords(sheetName: SheetName, recordIds: string[]) {
  const mapping = SHEET_MAPPING[sheetName];
  if (!mapping) throw new Error(`Unknown sheet: ${sheetName}`);
  const wanted = new Set(recordIds.map((id) => id.trim()).filter(Boolean));
  if (!wanted.size) return { sheetName, requested: 0, saved: 0, missing: 0 };

  const sheets = await getSheetsClient();
  const headerResponse = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${escapeSheetName(sheetName)}!A1:ZZ10`,
    valueRenderOption: "FORMULA",
    dateTimeRenderOption: "FORMATTED_STRING",
  });
  const headRows = headerResponse.data.values ?? [];
  if (!headRows.length) return { sheetName, requested: wanted.size, saved: 0, missing: wanted.size };
  const { headers, dataStartRowNumber } = detectHeaderRow(headRows, mapping, sheetName);
  const recordIdIndex = findHeaderIndex(headers, ["record_id", "Record ID", "record id"]);
  if (recordIdIndex < 0) throw new Error(`Missing record_id column in sheet ${sheetName}`);

  const recordIdColumn = columnLetter(recordIdIndex);
  const idResponse = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${escapeSheetName(sheetName)}!${recordIdColumn}${dataStartRowNumber}:${recordIdColumn}`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const rowById = new Map<string, number>();
  for (const [offset, row] of (idResponse.data.values ?? []).entries()) {
    const id = String(row?.[0] ?? "").trim();
    if (wanted.has(id)) rowById.set(id, dataStartRowNumber + offset);
  }

  if (!rowById.size) return { sheetName, requested: wanted.size, saved: 0, missing: wanted.size };
  const foundEntries = [...rowById.entries()];
  const ranges = foundEntries.map(([, physicalRow]) => `${escapeSheetName(sheetName)}!A${physicalRow}:ZZ${physicalRow}`);
  const rowResponse = await sheets.spreadsheets.values.batchGet({
    spreadsheetId: SPREADSHEET_ID,
    ranges,
    valueRenderOption: "FORMULA",
    dateTimeRenderOption: "FORMATTED_STRING",
  });
  let saved = 0;
  for (let index = 0; index < foundEntries.length; index++) {
    const [, sheetRow] = foundEntries[index];
    const row = rowResponse.data.valueRanges?.[index]?.values?.[0] ?? [];
    if (await syncContentRow({ sheetName, mapping, headers, row, sheetRow })) saved++;
  }
  return { sheetName, requested: wanted.size, saved, missing: wanted.size - rowById.size };
}

export async function syncWorkbookChunk(
  cursor?: Partial<SyncCursor> | null,
  maxBatchesPerRun: number = 2,
  batchSize: number = DEFAULT_BATCH_SIZE
): Promise<SyncWorkbookChunkResult> {
  let sheetIndex = Math.max(0, cursor?.sheetIndex ?? 0);
  let batchStart = Math.max(0, cursor?.batchStart ?? 0);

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

    const result = await syncSheetBatch(sheetName, batchStart, batchSize);
    sheets.push(result);

    batchesRun += 1;
    processedRows += result.processedRows;
    savedRows += result.savedRows;
    skippedRows += result.skippedRows;

    if (result.done || result.nextBatch === null) {
      sheetIndex += 1;
      batchStart = 0;
      continue;
    }

    batchStart = result.nextBatch;
  }

  const done = sheetIndex >= SHEET_NAMES.length;
  const nextCursor = done ? null : { sheetIndex, batchStart };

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

    while (true) {
      const result = await syncSheetBatch(
        sheetName,
        batchStart,
        DEFAULT_BATCH_SIZE
      );
      summary.sheets.push(result);

      if (result.done || result.nextBatch === null) break;
      batchStart = result.nextBatch;
    }
  }

  return summary;
}
