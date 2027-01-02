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
  if (arguments.length === 0) return configureJunaiSyncFromPrompt();
  const origin = String(productionOrigin || "").trim().replace(/\/$/, "");
  const secret = String(cronSecret || "").trim();
  if (!origin.startsWith("https://") || !secret) {
    throw new Error("Enter the deployed HTTPS origin and Vercel CRON_SECRET in the configuration prompts.");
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

  const origin = originPrompt.getResponseText().trim();
  const secret = secretPrompt.getResponseText().trim();
  if (!origin || !secret) throw new Error("Both the deployed HTTPS origin and CRON_SECRET are required.");
  configureJunaiSync(origin, secret);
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
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
  return continueJunaiSync();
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
    let cursor = JSON.parse(properties.getProperty(JUNAI_CURSOR_KEY) || "null")
      || { sheetIndex: 0, batchStart: 0, runId: Utilities.getUuid() };
    let batchesRun = 0;
    while (cursor.sheetIndex < JUNAI_SHEETS.length && batchesRun < 8) {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(JUNAI_SHEETS[cursor.sheetIndex]);
      if (!sheet) {
        cursor = { sheetIndex: cursor.sheetIndex + 1, batchStart: 0 };
        continue;
      }
      cursor.runId = cursor.runId || Utilities.getUuid();
      const result = syncOneSheetBatch_(sheet, cursor.batchStart, cursor.runId);
      batchesRun++;
      cursor = result.done
        ? { sheetIndex: cursor.sheetIndex + 1, batchStart: 0, runId: Utilities.getUuid() }
        : { sheetIndex: cursor.sheetIndex, batchStart: result.nextBatch, runId: cursor.runId };
      properties.setProperty(JUNAI_CURSOR_KEY, JSON.stringify(cursor));
    }
    const done = cursor.sheetIndex >= JUNAI_SHEETS.length;
    if (done) properties.deleteProperty(JUNAI_CURSOR_KEY);
    return { ok: true, done, nextCursor: done ? null : cursor, batchesRun };
  } catch (error) {
    PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
    throw error;
  } finally {
    lock.releaseLock();
  }
}

function syncOneSheetBatch_(sheet, batchStart, runId) {
  const firstRow = JUNAI_FIRST_DATA_ROW + batchStart;
  const lastRow = Math.min(sheet.getLastRow(), firstRow + JUNAI_BATCH_SIZE - 1);
  const rowSnapshots = [];
  if (lastRow >= firstRow) {
    const lastColumn = Math.max(sheet.getLastColumn(), 1);
    const headers = sheet.getRange(JUNAI_HEADER_ROW, 1, 1, lastColumn).getDisplayValues()[0];
    const imageColumn = findImageColumn_(headers);
    if (imageColumn > 0) {
      const rowRange = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, lastColumn);
      const values = rowRange.getValues();
      const formulas = rowRange.getFormulas();
      const displayValues = rowRange.getDisplayValues();
      for (let index = 0; index < values.length; index++) {
        const imageIndex = imageColumn - 1;
        const cellValue = values[index][imageIndex];
        const cellFormula = formulas[index][imageIndex];
        const sourceImageUrl = imageSourceFromCell_(cellValue, cellFormula, displayValues[index][imageIndex]);
        rowSnapshots.push({
          sourceRow: firstRow + index,
          rowFingerprint: buildJunaiRowFingerprint_(headers, displayValues[index], formulas[index]),
          formulas: formulas[index],
          imageDetected: Boolean(cellValue || cellFormula || displayValues[index][imageIndex]),
          sourceImageUrl,
        });
      }
    }
  }
  return postJunai_("/api/sync-sheet", {
    sheet: sheet.getName(),
    batch: batchStart,
    runId,
    rowSnapshots,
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

function imageSourceFromCell_(value, formula, displayValue) {
  if (value && typeof value.getContentUrl === "function") return value.getContentUrl() || "";
  const formulaUrl = String(formula || "").match(/=IMAGE\(\s*"([^"]+)"/i);
  if (formulaUrl && formulaUrl[1]) return formulaUrl[1];
  const hyperlinkUrl = String(formula || "").match(/=HYPERLINK\(\s*"([^"]+)"/i);
  if (hyperlinkUrl && hyperlinkUrl[1]) return hyperlinkUrl[1];
  const raw = String(value || displayValue || "").trim();
  return /^https:\/\/\S+$/i.test(raw) ? raw : "";
}

function buildJunaiRowFingerprint_(headers, row, formulas) {
  const normalize = value => String(value == null ? "" : value).normalize("NFC").trim().replace(/\s+/g, " ");
  const trimEmpty = values => {
    const result = values.map(normalize);
    while (result.length && result[result.length - 1] === "") result.pop();
    return result;
  };
  const canonicalRow = row.map((value, index) => {
    const formula = String(formulas[index] || "");
    return formula.startsWith("=") ? formula : value;
  });
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify([trimEmpty(headers), trimEmpty(canonicalRow)]),
    Utilities.Charset.UTF_8,
  );
  return bytes.map(byte => (byte & 255).toString(16).padStart(2, "0")).join("");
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
  if (!origin || !secret) throw new Error("Run configureJunaiSync() in the Apps Script editor and complete both prompts first.");
  return { origin, secret };
}
