// src/app/api/sync-sheet/route.ts
import { NextRequest, NextResponse } from "next/server";
import { syncSheetBatch } from "@/lib/sync-sheets";
import { SHEET_NAMES, type SheetName } from "@/lib/sheet-mapping";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCH_SIZE = 100;

function isSheetName(value: string | null): value is SheetName {
  return !!value && (SHEET_NAMES as readonly string[]).includes(value);
}

export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sheet = request.nextUrl.searchParams.get("sheet");
  const batch = Number.parseInt(request.nextUrl.searchParams.get("batch") ?? "0", 10);

  if (!isSheetName(sheet)) {
    return NextResponse.json({ error: "Missing or invalid sheet parameter" }, { status: 400 });
  }

  const result = await syncSheetBatch(sheet, Number.isFinite(batch) ? batch : 0, BATCH_SIZE);
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  const input = body as { sheet?: unknown; batch?: unknown; imageOverrides?: unknown };
  const sheet = typeof input.sheet === "string" ? input.sheet : null;
  const batch = Number(input.batch ?? 0);
  if (!isSheetName(sheet)) return NextResponse.json({ error: "Missing or invalid sheet parameter" }, { status: 400 });
  if (!Number.isSafeInteger(batch) || batch < 0) return NextResponse.json({ error: "Invalid batch" }, { status: 400 });
  if (input.imageOverrides !== undefined && !Array.isArray(input.imageOverrides)) {
    return NextResponse.json({ error: "imageOverrides must be an array" }, { status: 400 });
  }

  const overrides = new Map<string, string>();
  for (const item of (input.imageOverrides ?? []) as unknown[]) {
    if (!item || typeof item !== "object") return NextResponse.json({ error: "Invalid image override" }, { status: 400 });
    const value = item as { sheetRow?: unknown; sheetRecordId?: unknown; sourceImageUrl?: unknown };
    const validRow = Number.isSafeInteger(value.sheetRow) && Number(value.sheetRow) >= 1;
    const validId = typeof value.sheetRecordId === "string" && value.sheetRecordId.trim().length > 0 && value.sheetRecordId.length <= 200;
    if ((!validRow && !validId) || typeof value.sourceImageUrl !== "string") {
      return NextResponse.json({ error: "Invalid image override" }, { status: 400 });
    }
    let url: URL;
    try { url = new URL(value.sourceImageUrl); } catch { return NextResponse.json({ error: "Invalid image URL" }, { status: 400 }); }
    if (url.protocol !== "https:" || !url.hostname.endsWith("googleusercontent.com")) {
      return NextResponse.json({ error: "Image URL host is not allowed" }, { status: 400 });
    }
    if (validId) overrides.set(`id:${value.sheetRecordId}`, value.sourceImageUrl);
    else overrides.set(`row:${Number(value.sheetRow)}`, value.sourceImageUrl);
  }
  if (overrides.size > BATCH_SIZE) return NextResponse.json({ error: "Too many image overrides" }, { status: 400 });

  const result = await syncSheetBatch(sheet, batch, BATCH_SIZE, overrides);
  return NextResponse.json(result);
}
