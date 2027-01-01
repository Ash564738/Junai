import { NextRequest, NextResponse } from "next/server";
import { SHEET_NAMES, type SheetName } from "@/lib/sheet-mapping";
import { syncSheetRecords } from "@/lib/sync-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { sheetName?: string; recordIds?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const sheetName = body.sheetName;
  if (!sheetName || !(SHEET_NAMES as readonly string[]).includes(sheetName)) {
    return NextResponse.json({ error: "Unknown sheetName" }, { status: 400 });
  }
  if (!Array.isArray(body.recordIds) || body.recordIds.length > 100) {
    return NextResponse.json({ error: "recordIds must contain at most 100 IDs" }, { status: 400 });
  }

  const result = await syncSheetRecords(sheetName as SheetName, body.recordIds);
  return NextResponse.json({ ok: true, ...result });
}
