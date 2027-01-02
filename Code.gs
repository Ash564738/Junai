/**
 * Junai read-only Google Sheets sync.
 * Reads sheet cells and formulas only. Never edits, inserts, protects, or clears sheet data.
 * Set JUNAI_VERCEL_ORIGIN and JUNAI_CRON_SECRET in Script Properties, then run configureJunaiSync() and setupJunaiSync().
 */
const JUNAI_SHEETS = [
  "Truyện chữ", "Manga", "Manhwa", "Manhua", "Truyện tranh BL",
  "Phim/Anime", "Doujinshi", "Fanfic",
];
const JUNAI_CURSOR_KEY = "JUNAI_SYNC_CURSOR";
const JUNAI_ORIGIN_KEY = "JUNAI_VERCEL_ORIGIN";
const JUNAI_SECRET_KEY = "JUNAI_CRON_SECRET";
const JUNAI_SPREADSHEET_ID_KEY = "JUNAI_SPREADSHEET_ID";
const JUNAI_BATCH_SIZE = 25;
const JUNAI_MAX_BATCHES_PER_EXECUTION = 3;
const JUNAI_EXECUTION_BUDGET_MS = 270000;
const JUNAI_BATCH_RESERVE_MS = 120000;
const JUNAI_FIRST_DATA_ROW = 4;
const JUNAI_HEADER_ROW = 3;

function logJunai_(event, details) {
  console.log("[JunaiSync] " + JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    ...(details || {}),
  }));
}

function configureJunaiSync(productionOrigin, cronSecret) {
  if (arguments.length === 0) {
    getJunaiConfig_();
    getJunaiSpreadsheet_();
    return { configured: true };
  }
  const origin = String(productionOrigin || "").trim().replace(/\/$/, "");
  const secret = String(cronSecret || "").trim();
  if (!origin.startsWith("https://") || !secret) {
    throw new Error("Pass the deployed HTTPS origin and CRON_SECRET to configureJunaiSync(origin, secret), or set both Script Properties manually. This function does not open a spreadsheet UI.");
  }
  PropertiesService.getScriptProperties().setProperties({
    [JUNAI_ORIGIN_KEY]: origin,
    [JUNAI_SECRET_KEY]: secret,
  });
}

function setupJunaiSync() {
  getJunaiConfig_();
  const spreadsheet = getJunaiSpreadsheet_();
  logJunai_("setup.start", { spreadsheetId: spreadsheet.getId() });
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
  logJunai_("setup.triggers-created", { triggerCount: 4 });
  return continueJunaiSync();
}

function pauseJunaiSync() {
  const handlers = ["handleJunaiEdit", "handleJunaiChange", "continueJunaiSync", "hourlyJunaiSync"];
  let removed = 0;
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (handlers.includes(trigger.getHandlerFunction())) {
      ScriptApp.deleteTrigger(trigger);
      removed++;
    }
  }
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
  logJunai_("sync.paused", { removedTriggers: removed });
  return { paused: true, removedTriggers: removed };
}

function handleJunaiEdit(event) {
  if (!event || !event.range || event.range.getLastRow() < JUNAI_FIRST_DATA_ROW) return;
  const sheet = event.range.getSheet();
  const sheetName = sheet.getName();
  if (!JUNAI_SHEETS.includes(sheetName)) return;
  logJunai_("sheet.edit-detected", { sheetName, firstRow: event.range.getRow(), lastRow: event.range.getLastRow() });
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
  return continueJunaiSync();
}

function handleJunaiChange(event) {
  if (event && event.changeType === "EDIT") return;
  logJunai_("sheet.change-detected", { changeType: event ? event.changeType : "unknown" });
  PropertiesService.getScriptProperties().deleteProperty(JUNAI_CURSOR_KEY);
  return continueJunaiSync();
}

function hourlyJunaiSync() {
  logJunai_("hourly.continuation-start");
  return continueJunaiSync();
}

function continueJunaiSync() {
  const executionStartedAt = Date.now();
  const lock = LockService.getScriptLock();
  let cursor = null;
  if (!lock.tryLock(1000)) {
    logJunai_("execution.skipped", { reason: "another sync is running" });
    return { ok: true, skipped: "another sync is running" };
  }
  try {
    const properties = PropertiesService.getScriptProperties();
    cursor = JSON.parse(properties.getProperty(JUNAI_CURSOR_KEY) || "null")
      || { sheetIndex: 0, batchStart: 0, runId: Utilities.getUuid() };
    let batchesRun = 0;
    logJunai_("execution.start", {
      sheetName: JUNAI_SHEETS[cursor.sheetIndex] || null,
      sheetIndex: cursor.sheetIndex,
      batchStart: cursor.batchStart,
      maxBatches: JUNAI_MAX_BATCHES_PER_EXECUTION,
      syncRunId: cursor.runId || null,
    });
    while (cursor.sheetIndex < JUNAI_SHEETS.length && batchesRun < JUNAI_MAX_BATCHES_PER_EXECUTION) {
      const elapsedMs = Date.now() - executionStartedAt;
      if (elapsedMs + JUNAI_BATCH_RESERVE_MS > JUNAI_EXECUTION_BUDGET_MS) {
        logJunai_("execution.budget-stop", {
          elapsedMs,
          batchesRun,
          nextSheet: JUNAI_SHEETS[cursor.sheetIndex],
          nextBatch: cursor.batchStart,
          reserveMs: JUNAI_BATCH_RESERVE_MS,
        });
        break;
      }
      const sheet = getJunaiSpreadsheet_().getSheetByName(JUNAI_SHEETS[cursor.sheetIndex]);
      if (!sheet) {
        logJunai_("sheet.missing", { sheetName: JUNAI_SHEETS[cursor.sheetIndex] });
        cursor = { sheetIndex: cursor.sheetIndex + 1, batchStart: 0 };
        continue;
      }
      cursor.runId = cursor.runId || Utilities.getUuid();
      const batchStartedAt = Date.now();
      const currentBatchStart = cursor.batchStart;
      logJunai_("batch.start", {
        sheetName: sheet.getName(),
        batchStart: currentBatchStart,
        firstSourceRow: JUNAI_FIRST_DATA_ROW + currentBatchStart,
        lastSourceRow: Math.min(sheet.getLastRow(), JUNAI_FIRST_DATA_ROW + currentBatchStart + JUNAI_BATCH_SIZE - 1),
        batchNumber: batchesRun + 1,
        syncRunId: cursor.runId,
      });
      const result = validateJunaiBatchResult_(
        syncOneSheetBatch_(sheet, cursor.batchStart, cursor.runId),
        sheet.getName(),
        currentBatchStart,
      );
      batchesRun++;
      logJunai_("batch.complete", {
        sheetName: result.sheetName,
        batchStart: result.batchStart,
        totalRows: result.totalRows,
        processedRows: result.processedRows,
        savedRows: result.savedRows,
        reviewRows: result.reviewRows,
        skippedRows: result.skippedRows,
        done: result.done,
        nextBatch: result.nextBatch,
        durationMs: Date.now() - batchStartedAt,
      });
      cursor = result.done
        ? { sheetIndex: cursor.sheetIndex + 1, batchStart: 0, runId: Utilities.getUuid() }
        : { sheetIndex: cursor.sheetIndex, batchStart: result.nextBatch, runId: cursor.runId };
      properties.setProperty(JUNAI_CURSOR_KEY, JSON.stringify(cursor));
    }
    const done = cursor.sheetIndex >= JUNAI_SHEETS.length;
    if (done) properties.deleteProperty(JUNAI_CURSOR_KEY);
    logJunai_("execution.complete", {
      done,
      batchesRun,
      nextSheet: done ? null : JUNAI_SHEETS[cursor.sheetIndex],
      nextBatch: done ? null : cursor.batchStart,
      durationMs: Date.now() - executionStartedAt,
    });
    return { ok: true, done, nextCursor: done ? null : cursor, batchesRun };
  } catch (error) {
    const properties = PropertiesService.getScriptProperties();
    if (cursor) properties.setProperty(JUNAI_CURSOR_KEY, JSON.stringify(cursor));
    else properties.deleteProperty(JUNAI_CURSOR_KEY);
    logJunai_("execution.failed", {
      message: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - executionStartedAt,
      cursorPreserved: Boolean(cursor),
    });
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
    if (imageColumn <= 0) throw new Error(`Image column not found in ${sheet.getName()} header row.`);
    const rowRange = sheet.getRange(firstRow, 1, lastRow - firstRow + 1, lastColumn);
    const values = rowRange.getValues();
    const formulas = rowRange.getFormulas();
    const displayValues = rowRange.getDisplayValues();
    if (values.length !== lastRow - firstRow + 1 || formulas.length !== values.length || displayValues.length !== values.length) {
      throw new Error(`Incomplete row data received from ${sheet.getName()} for rows ${firstRow}-${lastRow}.`);
    }
    for (let index = 0; index < values.length; index++) {
      if (values[index].length < headers.length ||
          formulas[index].length < headers.length ||
          displayValues[index].length < headers.length) {
        throw new Error(`Incomplete column data received from ${sheet.getName()} row ${firstRow + index}.`);
      }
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
  const expectedSnapshots = Math.max(0, lastRow - firstRow + 1);
  if (rowSnapshots.length !== expectedSnapshots) {
    throw new Error(`Expected ${expectedSnapshots} row snapshots from ${sheet.getName()}, received ${rowSnapshots.length}.`);
  }
  return postJunai_("/api/sync-sheet", {
    sheet: sheet.getName(),
    batch: batchStart,
    runId,
    rowSnapshots,
  });
}

function validateJunaiBatchResult_(result, expectedSheetName, expectedBatchStart) {
  if (!result || typeof result !== "object" ||
      result.ok !== true ||
      result.sheetName !== expectedSheetName ||
      result.batchStart !== expectedBatchStart ||
      !Number.isSafeInteger(result.totalRows) || result.totalRows < 0 ||
      typeof result.done !== "boolean" ||
      (result.done ? result.nextBatch !== null : !Number.isSafeInteger(result.nextBatch))) {
    throw new Error(`Invalid or incomplete batch response for ${expectedSheetName} at offset ${expectedBatchStart}.`);
  }

  const completedReplay = result.done && result.processedRows === 0;
  const expectedProcessedRows = Math.max(0, Math.min(JUNAI_BATCH_SIZE, result.totalRows - expectedBatchStart));
  if (!Number.isSafeInteger(result.processedRows) ||
      (!completedReplay && result.processedRows !== expectedProcessedRows)) {
    throw new Error(`Batch row count mismatch for ${expectedSheetName} at offset ${expectedBatchStart}; cursor will not advance.`);
  }
  if (!completedReplay) {
    const counts = [result.savedRows, result.reviewRows, result.skippedRows];
    if (counts.some(count => !Number.isSafeInteger(count) || count < 0) ||
        counts.reduce((total, count) => total + count, 0) !== result.processedRows) {
      throw new Error(`Batch outcome counts do not cover every row for ${expectedSheetName} at offset ${expectedBatchStart}; cursor will not advance.`);
    }
  }
  if (!result.done && (result.processedRows === 0 || result.nextBatch !== expectedBatchStart + result.processedRows)) {
    throw new Error(`Unexpected next batch offset for ${expectedSheetName}; cursor will not advance.`);
  }
  return result;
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
  const normalize = value => String(value == null ? "" : value).normalize("NFC").replace(/\r\n?/g, "\n").trim();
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
  const requestStartedAt = Date.now();
  logJunai_("request.start", {
    path,
    sheetName: payload.sheet || null,
    batchStart: payload.batch ?? null,
    rowSnapshotCount: Array.isArray(payload.rowSnapshots) ? payload.rowSnapshots.length : 0,
  });
  try {
    const response = UrlFetchApp.fetch(`${config.origin}${path}`, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: `Bearer ${config.secret}` },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const status = response.getResponseCode();
    const text = response.getContentText();
    logJunai_("request.complete", { path, status, durationMs: Date.now() - requestStartedAt });
    if (status < 200 || status >= 300) {
      const responseDetails = text || "The server returned an empty body. Check Vercel Runtime Logs for /api/sync-sheet.";
      throw new Error(`Junai sync failed (${status}): ${responseDetails}`);
    }
    return JSON.parse(text);
  } catch (error) {
    logJunai_("request.failed", {
      path,
      durationMs: Date.now() - requestStartedAt,
      message: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

function getJunaiConfig_() {
  const properties = PropertiesService.getScriptProperties();
  const origin = properties.getProperty(JUNAI_ORIGIN_KEY);
  const secret = properties.getProperty(JUNAI_SECRET_KEY);
  if (!origin || !secret) {
    throw new Error(`Set Script Properties ${JUNAI_ORIGIN_KEY} and ${JUNAI_SECRET_KEY}, or call configureJunaiSync(origin, secret), before running setupJunaiSync().`);
  }
  return { origin, secret };
}

function getJunaiSpreadsheet_() {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (activeSpreadsheet) return activeSpreadsheet;

  const spreadsheetId = PropertiesService.getScriptProperties().getProperty(JUNAI_SPREADSHEET_ID_KEY);
  if (!spreadsheetId) {
    throw new Error(`No active spreadsheet is available. Set Script Property ${JUNAI_SPREADSHEET_ID_KEY} to the Google Sheets ID.`);
  }
  return SpreadsheetApp.openById(spreadsheetId);
}
