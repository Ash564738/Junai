export const CONTENT_PAGE_SIZES = [12, 24, 48] as const;
export type ContentPageSize = (typeof CONTENT_PAGE_SIZES)[number];
export type ContentSort = "updated" | "az" | "za" | "author";

export type ContentSearchParams = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export function parseContentPage(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function parseContentPageSize(value: string | undefined): ContentPageSize {
  const parsed = Number(value);
  return CONTENT_PAGE_SIZES.includes(parsed as ContentPageSize) ? parsed as ContentPageSize : 24;
}

export function parseContentSort(value: string | undefined): ContentSort {
  return value === "az" || value === "za" || value === "author" ? value : "updated";
}

export function makeContentPageHref(
  page: number,
  values: Record<string, string>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  params.set("page", String(page));
  return `?${params.toString()}`;
}
