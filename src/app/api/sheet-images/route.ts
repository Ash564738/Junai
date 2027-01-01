import { NextRequest, NextResponse } from "next/server";
import { SHEET_NAMES, type SheetName } from "@/lib/sheet-mapping";
import { syncSheetRecords } from "@/lib/sync-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RowReference = { sheetName: string; sheetRecordId: string };

export async function POST(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { rows?: RowReference[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!Array.isArray(body.rows) || body.rows.length > 800) {
    return NextResponse.json({ error: "rows must contain at most 800 records" }, { status: 400 });
  }

  const bySheet = new Map<SheetName, Set<string>>();
  let skipped = 0;
  for (const row of body.rows) {
    if (!row?.sheetName || !(SHEET_NAMES as readonly string[]).includes(row.sheetName) || !row.sheetRecordId?.trim()) {
      skipped++;
      continue;
    }
    const sheetName = row.sheetName as SheetName;
    const ids = bySheet.get(sheetName) ?? new Set<string>();
    ids.add(row.sheetRecordId.trim());
    bySheet.set(sheetName, ids);
  }

  const results = [];
  for (const [sheetName, ids] of bySheet) {
    results.push(await syncSheetRecords(sheetName, [...ids]));
  }
  return NextResponse.json({ ok: true, skipped, sheets: results });
}
