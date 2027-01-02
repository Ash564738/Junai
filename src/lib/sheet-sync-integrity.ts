import { createHash } from "node:crypto";

export type IdentityCandidate = {
  contentId: string;
  sourceRow?: number;
  rowFingerprint?: string;
  metadataFingerprint: string;
};

export type IdentityResolution =
  | { kind: "matched"; contentId: string; reason: "exact-row" | "exact-metadata" }
  | { kind: "review"; reason: "duplicate-source-row" | "ambiguous-match" | "unrecognized" };

function stableValue(value: unknown): unknown {
  if (typeof value === "string") return value.normalize("NFC").trim().replace(/\s+/g, " ");
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, stableValue(item)]),
    );
  }
  return value ?? null;
}

export function fingerprint(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(stableValue(value))).digest("hex");
}

function trimTrailingEmpty(values: readonly unknown[]): unknown[] {
  const result = values.map((value) => value ?? "");
  while (result.length && result[result.length - 1] === "") result.pop();
  return result;
}

function exactSourceValue(value: unknown): unknown {
  return typeof value === "string"
    ? value.normalize("NFC").replace(/\r\n?/g, "\n").trim()
    : value ?? "";
}

export function buildRowFingerprint(headers: readonly unknown[], row: readonly unknown[]): string {
  const canonicalHeaders = trimTrailingEmpty(headers.map(exactSourceValue));
  const canonicalRow = trimTrailingEmpty(row.map(exactSourceValue));
  return createHash("sha256").update(JSON.stringify([canonicalHeaders, canonicalRow])).digest("hex");
}

export function buildMetadataFingerprint(normalizedData: Record<string, unknown>): string {
  return fingerprint(normalizedData);
}

export function buildImageFingerprint(sourceUrl: string | null): string | null {
  return sourceUrl ? fingerprint(sourceUrl) : null;
}

export function buildReviewIdentityKey(rowFingerprint: string, sourceRow: number, duplicateInSource: boolean): string {
  return duplicateInSource ? `${rowFingerprint}:duplicate:${sourceRow}` : rowFingerprint;
}

export function resolveIdentity(
  rowFingerprint: string,
  metadataFingerprint: string,
  candidates: readonly IdentityCandidate[],
  duplicateInSource: boolean,
  sourceRow?: number,
): IdentityResolution {
  if (duplicateInSource) return { kind: "review", reason: "duplicate-source-row" };

  const exactIds = [...new Set(
    candidates
      .filter((candidate) => candidate.rowFingerprint === rowFingerprint)
      .map((candidate) => candidate.contentId),
  )];
  if (exactIds.length === 1) return { kind: "matched", contentId: exactIds[0], reason: "exact-row" };
  if (exactIds.length > 1) return { kind: "review", reason: "ambiguous-match" };

  const metadataIds = [...new Set(
    candidates
      .filter((candidate) => candidate.metadataFingerprint === metadataFingerprint &&
        candidate.sourceRow === sourceRow)
      .map((candidate) => candidate.contentId),
  )];
  if (metadataIds.length === 1) return { kind: "matched", contentId: metadataIds[0], reason: "exact-metadata" };
  return {
    kind: "review",
    reason: metadataIds.length > 1 ? "ambiguous-match" : "unrecognized",
  };
}

export function shouldBootstrapNewRow(
  bootstrapImport: boolean,
  resolution: IdentityResolution,
  duplicateInSource: boolean,
): boolean {
  return bootstrapImport && !duplicateInSource &&
    resolution.kind === "review" && resolution.reason === "unrecognized";
}

export function shouldCommitGeneration(runGeneration: number, latestGeneration: number): boolean {
  return runGeneration >= latestGeneration;
}

export function isRowSnapshotCurrent(expectedFingerprint: string, actualFingerprint: string): boolean {
  return expectedFingerprint === actualFingerprint;
}

export function formulaRowCoversHeaders(formulaCount: number, headerCount: number): boolean {
  return Number.isSafeInteger(formulaCount) && Number.isSafeInteger(headerCount) &&
    headerCount > 0 && formulaCount >= headerCount;
}

export function preserveLastKnownGoodImage(
  currentImageUrl: string | null,
  validatedImageUrl: string | null,
): string | null {
  return validatedImageUrl ?? currentImageUrl;
}
