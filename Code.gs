/**
 * Junai read-only Google Sheets sync.
 * Reads sheet cells and formulas only. Never edits, inserts, protects, or clears sheet data.
 * Run configureJunaiSyncFromPrompt() once, then setupJunaiSync() once.
 */
const JUNAI_SHEETS = [
  "Truyện chữ", "Manga", "Manhwa", "Manhua", "Truyện tranh BL",
  "Phim/Anime", "Doujinshi", "Fanfic",
];
const JUNAI_CURSOR_KEY = "JUNAI_SYNC_CURSOR";
const JUNAI_ORIGIN_KEY = "JUNAI_VERCEL_ORIGIN";
const JUNAI_SECRET_KEY = "JUNAI_CRON_SECRET";
const JUNAI_BATCH_SIZE = 100;
const JUNAI_FIRST_DATA_ROW = 4;
const JUNAI_HEADER_ROW = 3;

function configureJunaiSync(productionOrigin, cronSecret) {
  const origin = String(productionOrigin || "").trim().replace(/\/$/, "");
  const secret = String(cronSecret || "").trim();
  if (!origin.startsWith("https://") || !secret) {
    throw new Error("Provide the deployed https origin and the Vercel CRON_SECRET.");
  }
  PropertiesService.getScriptProperties().setProperties({
    [JUNAI_ORIGIN_KEY]: origin,
    [JUNAI_SECRET_KEY]: secret,
  });
}

function configureJunaiSyncFromPrompt() {
  const ui = SpreadsheetApp.getUi();
  const originPrompt = ui.prompt(
    "Junai Sheets sync",
    "Enter the deployed HTTPS origin (for example, https://junai-eight.vercel.app).",
    ui.ButtonSet.OK_CANCEL,
  );
  if (originPrompt.getSelectedButton() !== ui.Button.OK) return;

  const secretPrompt = ui.prompt(
    "Junai Sheets sync",
    "Enter the Vercel CRON_SECRET. It will be stored in Script Properties, not in this source file.",
    ui.ButtonSet.OK_CANCEL,
  );
  if (secretPrompt.getSelectedButton() !== ui.Button.OK) return;

  configureJunaiSync(originPrompt.getResponseText(), secretPrompt.getResponseText());
  ui.alert("Junai sync configuration saved.");
}

function setupJunaiSync() {
  getJunaiConfig_();
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (["handleJunaiEdit", "handleJunaiChange", "continueJunaiSync", "hourlyJunaiSync"].includes(trigger.getHandlerFunction())) {
      ScriptApp.deleteTrigger(trigger);
    }
  }
  ScriptApp.newTrigger("handleJunaiEdit").forSpreadsheet(spreadsheet).onEdit().create();
  ScriptApp.newTrigger("handleJunaiChange").forSpreadsheet(spreadsheet).onChange().create();
  ScriptApp.newTrigger("continueJunaiSync").timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger("hourlyJunaiSync").timeBased().everyHours(1).create();
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
  return continueJunaiSync();
}

function handleJunaiEdit(event) {
  if (!event || !event.range || event.range.getLastRow() < JUNAI_FIRST_DATA_ROW) return;
  const sheet = event.range.getSheet();
  const sheetName = sheet.getName();
  if (!JUNAI_SHEETS.includes(sheetName)) return;

  const first = Math.max(JUNAI_FIRST_DATA_ROW, event.range.getRow());
  const last = event.range.getLastRow();
  const batches = new Set();
  for (let row = first; row <= last; row++) {
    batches.add(Math.floor((row - JUNAI_FIRST_DATA_ROW) / JUNAI_BATCH_SIZE) * JUNAI_BATCH_SIZE);
  }
  for (const batchStart of batches) syncOneSheetBatch_(sheet, batchStart);
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
}

function handleJunaiChange(event) {
  if (event && event.changeType === "EDIT") return;
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
  continueJunaiSync();
}

function hourlyJunaiSync() {
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
  continueJunaiSync();
}

function continueJunaiSync() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return { ok: true, skipped: "another sync is running" };
  try {
    const properties = PropertiesService.getScriptProperties();
    let cursor = JSON.parse(properties.getProperty(JUNAI_CURSOR_KEY) || "null") || { sheetIndex: 0, batchStart: 0 };
    let batchesRun = 0;
    while (cursor.sheetIndex < JUNAI_SHEETS.length && batchesRun < 8) {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(JUNAI_SHEETS[cursor.sheetIndex]);
      if (!sheet) {
        cursor = { sheetIndex: cursor.sheetIndex + 1, batchStart: 0 };
        continue;
      }
      const result = syncOneSheetBatch_(sheet, cursor.batchStart);
      batchesRun++;
      cursor = result.done
        ? { sheetIndex: cursor.sheetIndex + 1, batchStart: 0 }
        : { sheetIndex: cursor.sheetIndex, batchStart: result.nextBatch };
      properties.setProperty(JUNAI_CURSOR_KEY, JSON.stringify(cursor));
    }
    const done = cursor.sheetIndex >= JUNAI_SHEETS.length;
    if (done) properties.deleteProperty(JUNAI_CURSOR_KEY);
    return { ok: true, done, nextCursor: done ? null : cursor, batchesRun };
  } finally {
    lock.releaseLock();
  }
}

function syncOneSheetBatch_(sheet, batchStart) {
  const firstRow = JUNAI_FIRST_DATA_ROW + batchStart;
  const lastRow = Math.min(sheet.getLastRow(), firstRow + JUNAI_BATCH_SIZE - 1);
  const imageOverrides = [];
  if (lastRow >= firstRow) {
    const lastColumn = Math.max(sheet.getLastColumn(), 1);
    const headers = sheet.getRange(JUNAI_HEADER_ROW, 1, 1, lastColumn).getDisplayValues()[0];
    const imageColumn = findImageColumn_(headers);
    const recordIdColumn = findRecordIdColumn_(headers);
    if (imageColumn > 0) {
      const values = sheet.getRange(firstRow, imageColumn, lastRow - firstRow + 1, 1).getValues();
      const recordIds = recordIdColumn > 0
        ? sheet.getRange(firstRow, recordIdColumn, lastRow - firstRow + 1, 1).getDisplayValues()
        : [];
      for (let index = 0; index < values.length; index++) {
        const value = values[index][0];
        if (value && typeof value.getContentUrl === "function") {
          const freshUrl = value.getContentUrl();
          const sheetRecordId = String(recordIds[index]?.[0] || "").trim();
          if (freshUrl) imageOverrides.push({
            ...(sheetRecordId ? { sheetRecordId } : { sheetRow: firstRow + index }),
            sourceImageUrl: freshUrl,
          });
        }
      }
    }
  }
  return postJunai_("/api/sync-sheet", {
    sheet: sheet.getName(),
    batch: batchStart,
    imageOverrides,
  });
}

function findImageColumn_(headers) {
  const candidates = ["anh bia", "anh truyen", "cover"];
  const normalized = headers.map(normalizeJunaiHeader_);
  for (const candidate of candidates) {
    const index = normalized.indexOf(normalizeJunaiHeader_(candidate));
    if (index >= 0) return index + 1;
  }
  return 0;
}

function findRecordIdColumn_(headers) {
  const normalized = headers.map(normalizeJunaiHeader_);
  const index = normalized.findIndex((value) => value === "record id" || value === "recordid");
  return index + 1;
}

function normalizeJunaiHeader_(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function postJunai_(path, payload) {
  const config = getJunaiConfig_();
  const response = UrlFetchApp.fetch(`${config.origin}${path}`, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: `Bearer ${config.secret}` },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const status = response.getResponseCode();
  const text = response.getContentText();
  if (status < 200 || status >= 300) throw new Error(`Junai sync failed (${status}): ${text}`);
  return JSON.parse(text);
}

function getJunaiConfig_() {
  const properties = PropertiesService.getScriptProperties();
  const origin = properties.getProperty(JUNAI_ORIGIN_KEY);
  const secret = properties.getProperty(JUNAI_SECRET_KEY);
  if (!origin || !secret) throw new Error("Run configureJunaiSync(origin, CRON_SECRET) first.");
  return { origin, secret };
}
