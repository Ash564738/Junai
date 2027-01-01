/**
 * Junai read-only Sheets sync.
 * This script only reads cell values and formulas. It never writes to a Sheet.
 * Setup changes below are stored in Apps Script Properties, not spreadsheet cells.
 *
 * Run configureJunaiSync(productionOrigin, cronSecret) once, then
 * setupJunaiSync() once from the Apps Script editor.
 */
const JUNAI_SHEETS = [
  "Truyện chữ", "Manga", "Manhwa", "Manhua", "Truyện tranh BL",
  "Phim/Anime", "Doujinshi", "Fanfic",
];
const JUNAI_CURSOR_KEY = "JUNAI_SYNC_CURSOR";
const JUNAI_ORIGIN_KEY = "JUNAI_VERCEL_ORIGIN";
const JUNAI_SECRET_KEY = "JUNAI_CRON_SECRET";
const JUNAI_BATCH_SIZE = 100;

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
  continueJunaiSync();
}

function handleJunaiEdit(event) {
  if (!event || !event.range || event.range.getLastRow() < 4) return;
  const sheetName = event.range.getSheet().getName();
  if (!JUNAI_SHEETS.includes(sheetName)) return;

  const firstDataRow = Math.max(4, event.range.getRow());
  const lastDataRow = event.range.getLastRow();
  const batchStarts = new Set();
  for (let row = firstDataRow; row <= lastDataRow; row++) {
    batchStarts.add(Math.floor((row - 4) / JUNAI_BATCH_SIZE) * JUNAI_BATCH_SIZE);
  }
  for (const batchStart of batchStarts) syncOneSheetBatch_(sheetName, batchStart);

  // Queue a full read-only reconciliation after the immediate batch updates.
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
    let cursor = JSON.parse(properties.getProperty(JUNAI_CURSOR_KEY) || "null");
    for (let round = 0; round < 4; round++) {
      const result = postJunai_("/api/sync-all", { cursor, maxBatches: 2 });
      if (result.done) {
        properties.deleteProperty(JUNAI_CURSOR_KEY);
        return result;
      }
      cursor = result.nextCursor;
      properties.setProperty(JUNAI_CURSOR_KEY, JSON.stringify(cursor));
    }
    return { ok: true, done: false, nextCursor: cursor };
  } finally {
    lock.releaseLock();
  }
}

function syncOneSheetBatch_(sheetName, batchStart) {
  const query = `?sheet=${encodeURIComponent(sheetName)}&batch=${batchStart}`;
  return getJunai_(`/api/sync-sheet${query}`);
}

function postJunai_(path, payload) {
  return requestJunai_(path, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
  });
}

function getJunai_(path) {
  return requestJunai_(path, { method: "get" });
}

function requestJunai_(path, options) {
  const config = getJunaiConfig_();
  const response = UrlFetchApp.fetch(`${config.origin}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${config.secret}` },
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
