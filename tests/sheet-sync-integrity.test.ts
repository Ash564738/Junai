import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildMetadataFingerprint,
  buildReviewIdentityKey,
  buildRowFingerprint,
  formulaRowCoversHeaders,
  isRowSnapshotCurrent,
  preserveLastKnownGoodImage,
  resolveIdentity,
  shouldBootstrapNewRow,
  shouldCommitGeneration,
} from "../src/lib/sheet-sync-integrity";
import { buildContentKey } from "../src/lib/content-key";
import { isSupportedImageBuffer } from "../src/lib/image-uploader";
import { cleanSheetCell, cleanSheetText, parseSheetListCell } from "../src/lib/sheet-data-cleaner";

const metadataA = buildMetadataFingerprint({ title: "Story A", author: "Writer A", genres: ["drama"] });
const rowA = buildRowFingerprint(["Title", "Author", "Cover"], ["Story A", "Writer A", "https://img/a.jpg"]);
const rowB = buildRowFingerprint(["Title", "Author", "Cover"], ["Story B", "Writer B", "https://img/b.jpg"]);

test("moving a complete row preserves the matched Content ID", () => {
  const movedRow = buildRowFingerprint(["Title", "Author", "Cover"], ["Story A", "Writer A", "https://img/a.jpg"]);
  assert.equal(movedRow, rowA);
  assert.deepEqual(resolveIdentity(movedRow, metadataA, [
    { contentId: "content-a", rowFingerprint: rowA, metadataFingerprint: metadataA },
  ], false), { kind: "matched", contentId: "content-a", reason: "exact-row" });
});

test("an image-only change matches only the unique exact metadata identity", () => {
  const newImageRow = buildRowFingerprint(["Title", "Author", "Cover"], ["Story A", "Writer A", "https://img/a2.jpg"]);
  assert.deepEqual(resolveIdentity(newImageRow, metadataA, [
    { contentId: "content-a", sourceRow: 4, rowFingerprint: rowA, metadataFingerprint: metadataA },
  ], false, 4), { kind: "matched", contentId: "content-a", reason: "exact-metadata" });
});

test("records with different original columns or images are not collapsed by metadata similarity", () => {
  const original = buildRowFingerprint(["Title", "Author", "Note"], ["Story A", "Writer A", "Original note"]);
  const changed = buildRowFingerprint(["Title", "Author", "Note"], ["Story A", "Writer A", "Different note"]);
  assert.notEqual(changed, original);
  assert.deepEqual(resolveIdentity(
    buildRowFingerprint(["Title", "Author", "Cover"], ["Story A", "Writer A", "https://img/other.jpg"]),
    metadataA,
    [{ contentId: "content-a", sourceRow: 4, rowFingerprint: rowA, metadataFingerprint: metadataA }],
    false,
    5,
  ), { kind: "review", reason: "unrecognized" });
});

test("sheet text cleaning preserves meaning, line breaks, punctuation, and Unicode", () => {
  assert.equal(cleanSheetText("  Cafe\u0301,  山田\t😊\r\n\nText\u0000  "), "Café, 山田 😊\n\nText");
  assert.equal(cleanSheetCell("   "), null);
  assert.equal(cleanSheetCell("N/A"), "N/A");
  assert.equal(cleanSheetCell("-"), "-");
  assert.equal(cleanSheetCell("."), ".");
});

test("quoted list values keep embedded commas and their original punctuation", () => {
  assert.deepEqual(parseSheetListCell('tag one,"tag, with comma"\r\ntag three'), [
    "tag one",
    '"tag, with comma"',
    "tag three",
  ]);
});

test("exact source fingerprints ignore only safe cell-boundary and line-ending differences", () => {
  const baseline = buildRowFingerprint(["Title", "Note"], ["Story", "line one\nline two"]);
  assert.equal(buildRowFingerprint([" Title ", "Note"], [" Story ", "line one\r\nline two"]), baseline);
  assert.notEqual(buildRowFingerprint(["Title", "Note"], ["Story", "line  one\nline two"]), baseline);
  assert.notEqual(buildRowFingerprint(["Title", "Note"], ["story", "line one\nline two"]), baseline);
});

test("a title change without confirmed history is sent to review", () => {
  const changedRow = buildRowFingerprint(["Title", "Author", "Cover"], ["Story A revised", "Writer A", "https://img/a.jpg"]);
  const changedMetadata = buildMetadataFingerprint({ title: "Story A revised", author: "Writer A", genres: ["drama"] });
  assert.equal(resolveIdentity(changedRow, changedMetadata, [
    { contentId: "content-a", rowFingerprint: rowA, metadataFingerprint: metadataA },
  ], false).kind, "review");
});

test("a fully changed row is not guessed to be an existing Content", () => {
  const changed = buildMetadataFingerprint({ title: "Unrelated", author: "Unknown", genres: ["other"] });
  assert.deepEqual(resolveIdentity(rowB, changed, [], false), { kind: "review", reason: "unrecognized" });
});

test("missing source rows do not imply Content deletion", () => {
  const source = readFileSync(new URL("../src/lib/sync-sheets.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /prisma\.content\.(delete|deleteMany)\s*\(/);
  assert.doesNotMatch(source, /tx\.content\.(delete|deleteMany)\s*\(/);
});

test("duplicate source rows are never auto-merged", () => {
  assert.deepEqual(resolveIdentity(rowA, metadataA, [
    { contentId: "content-a", rowFingerprint: rowA, metadataFingerprint: metadataA },
  ], true), { kind: "review", reason: "duplicate-source-row" });
});

test("a fresh empty-sheet import creates unknown rows but leaves duplicate or ambiguous rows for review", () => {
  assert.equal(shouldBootstrapNewRow(true, { kind: "review", reason: "unrecognized" }, false), true);
  assert.equal(shouldBootstrapNewRow(true, { kind: "review", reason: "duplicate-source-row" }, true), false);
  assert.equal(shouldBootstrapNewRow(true, { kind: "review", reason: "ambiguous-match" }, false), false);
  assert.equal(shouldBootstrapNewRow(false, { kind: "review", reason: "unrecognized" }, false), false);
});

test("an unvalidated image keeps the last-known-good cover", () => {
  assert.equal(preserveLastKnownGoodImage("https://cdn/current.jpg", null), "https://cdn/current.jpg");
});

test("HTML responses are rejected instead of being treated as image files", () => {
  assert.equal(isSupportedImageBuffer(Buffer.from("<html>404</html>")), false);
  assert.equal(isSupportedImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
});

test("a changed row fingerprint detects an inconsistent batch snapshot", () => {
  const changed = buildRowFingerprint(["Title", "Author", "Cover"], ["Story A", "Changed author", "https://img/a.jpg"]);
  assert.equal(isRowSnapshotCurrent(rowA, changed), false);
});

test("row formula arrays may include trailing sheet columns beyond the detected headers", () => {
  assert.equal(formulaRowCoversHeaders(14, 11), true);
  assert.equal(formulaRowCoversHeaders(10, 11), false);
});

test("a newer sync generation prevents an older sync from committing", () => {
  assert.equal(shouldCommitGeneration(8, 9), false);
  assert.equal(shouldCommitGeneration(9, 9), true);
});

test("an older image upload result cannot overwrite a newer sync generation", () => {
  const olderResultMayCommit = shouldCommitGeneration(4, 5);
  assert.equal(olderResultMayCommit, false);
});

test("repeated exact snapshots resolve to the same Content without creating a new identity", () => {
  const candidates = [
    { contentId: "content-a", rowFingerprint: rowA, metadataFingerprint: metadataA },
    { contentId: "content-a", rowFingerprint: rowA, metadataFingerprint: metadataA },
  ];
  assert.deepEqual(resolveIdentity(rowA, metadataA, candidates, false), {
    kind: "matched",
    contentId: "content-a",
    reason: "exact-row",
  });
});

test("the same source sheet row always receives one content key", () => {
  assert.equal(buildContentKey("Truyện chữ", 42), buildContentKey("Truyện chữ", 42));
  assert.notEqual(buildContentKey("Truyện chữ", 42), buildContentKey("Truyện chữ", 43));
});

test("repeated ambiguous rows reuse a review identity without treating row position as durable identity", () => {
  assert.equal(buildReviewIdentityKey(rowA, 12, false), buildReviewIdentityKey(rowA, 87, false));
  assert.notEqual(buildReviewIdentityKey(rowA, 12, true), buildReviewIdentityKey(rowA, 87, true));
});

test("Apps Script contains no spreadsheet write operations and row images are scoped by source row", () => {
  const script = readFileSync(new URL("../Code.gs", import.meta.url), "utf8");
  assert.doesNotMatch(script, /\.(setValue|setValues|clear|appendRow|insertRow|deleteRow|sort|protect|setFormula|batchUpdate)\s*\(/i);
  assert.doesNotMatch(script, /SpreadsheetApp\.getUi\s*\(/);
  assert.match(script, /function configureJunaiSync\(productionOrigin, cronSecret\)/);
  assert.match(script, /sourceRow:\s*firstRow\s*\+\s*index/);
  assert.match(script, /rowFingerprint:\s*buildJunaiRowFingerprint_/);
  assert.match(script, /JUNAI_BATCH_SIZE\s*=\s*25/);
  assert.match(script, /JUNAI_MAX_BATCHES_PER_EXECUTION\s*=\s*3/);
  assert.match(script, /JUNAI_EXECUTION_BUDGET_MS\s*=\s*270000/);
  assert.match(script, /JUNAI_BATCH_RESERVE_MS\s*=\s*120000/);
  assert.match(script, /batchesRun\s*<\s*JUNAI_MAX_BATCHES_PER_EXECUTION/);
  assert.match(script, /execution\.budget-stop/);
  assert.match(script, /cursorPreserved:\s*Boolean\(cursor\)/);
  assert.match(script, /reviewRows:\s*result\.reviewRows/);
  assert.match(script, /validateJunaiBatchResult_/);
  assert.match(script, /rowSnapshots\.length !== expectedSnapshots/);
  const syncSheets = readFileSync(new URL("../src/lib/sync-sheets.ts", import.meta.url), "utf8");
  assert.match(syncSheets, /reviewRows:\s*number/);
  assert.match(syncSheets, /processedRows,\s*savedRows,\s*reviewRows,\s*skippedRows/);
  const syncRoute = readFileSync(new URL("../src/app/api/sync-sheet/route.ts", import.meta.url), "utf8");
  assert.match(syncRoute, /const BATCH_SIZE = 25/);
  assert.match(syncSheets, /source === "apps-script" && rowSnapshots\.size !== batchRows\.length/);
  const resetScript = readFileSync(new URL("../scripts/reset-junai-data.ts", import.meta.url), "utf8");
  assert.match(resetScript, /--confirm=RESET_JUNAI_DATA_AND_MEDIA/);
  assert.match(resetScript, /prefix:\s*JUNAI_CLOUDINARY_PREFIX/);
  assert.doesNotMatch(resetScript, /delete_all_resources/);
  assert.match(script, /function logJunai_/);
  assert.match(script, /logJunai_\("batch\.start"/);
  assert.match(script, /logJunai_\("batch\.complete"/);
  const hourlyHandler = script.match(/function hourlyJunaiSync\(\)\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(hourlyHandler, /continueJunaiSync\(\)/);
  assert.doesNotMatch(hourlyHandler, /deleteProperty/);
  assert.match(syncSheets, /spreadsheets\.readonly/);
});
