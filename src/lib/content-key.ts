// src/lib/content-key.ts

export function normalizeKey(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function buildContentKey(sheetName: string, sheetRow: number): string {
  return `${normalizeKey(sheetName)}::${sheetRow}`;
}

export function buildStableKey(sheetName: string, title: string, author?: string | null): string {
  const authorPart = author ? normalizeKey(author) : "";
  return `${normalizeKey(sheetName)}::${normalizeKey(title)}::${authorPart}`;
}