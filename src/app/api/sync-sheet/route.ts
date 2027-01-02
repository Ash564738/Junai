// src/app/api/sync-sheet/route.ts
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { syncSheetBatch } from "@/lib/sync-sheets";
import { SHEET_NAMES, type SheetName } from "@/lib/sheet-mapping";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCH_SIZE = 100;

function isSheetName(value: string | null): value is SheetName {
  return !!value && (SHEET_NAMES as readonly string[]).includes(value);
}

function authOk(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}

function safeErrorMessage(error: unknown) {
  let message = error instanceof Error ? error.message : String(error);
  const secrets = [
    process.env.CRON_SECRET,
    process.env.DATABASE_URL,
    process.env.DIRECT_URL,
    process.env.GOOGLE_PRIVATE_KEY,
    process.env.CLOUDINARY_API_SECRET,
  ].filter((value): value is string => Boolean(value));
  for (const secret of secrets) message = message.split(secret).join("[redacted]");
  return message
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[redacted database URL]")
    .replace(/-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----/g, "[redacted private key]")
    .slice(0, 1000);
}

async function runSync(
  sheet: SheetName,
  batch: number,
  rowSnapshots: Parameters<typeof syncSheetBatch>[3],
  runId: string | undefined,
  source: string,
) {
  const requestId = randomUUID();
  try {
    const result = await syncSheetBatch(sheet, batch, BATCH_SIZE, rowSnapshots, runId, source);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[sync-sheet] batch failed", {
      requestId,
      sheet,
      batch,
      runId,
      error: error instanceof Error
        ? { name: error.name, message: error.message, stack: error.stack }
        : String(error),
    });
    return NextResponse.json({
      error: "Sheet sync failed.",
      detail: safeErrorMessage(error),
      requestId,
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  if (!authOk(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sheet = request.nextUrl.searchParams.get("sheet");
  const batch = Number.parseInt(request.nextUrl.searchParams.get("batch") ?? "0", 10);
  const runId = request.nextUrl.searchParams.get("runId") ?? undefined;

  if (!isSheetName(sheet)) {
    return NextResponse.json({ error: "Missing or invalid sheet parameter" }, { status: 400 });
  }

  return runSync(sheet, Number.isFinite(batch) ? batch : 0, new Map(), runId, "vercel-cron");
}

export async function POST(request: NextRequest) {
  if (!authOk(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  const input = body as { sheet?: unknown; batch?: unknown; runId?: unknown; rowSnapshots?: unknown };
  const sheet = typeof input.sheet === "string" ? input.sheet : null;
  const batch = Number(input.batch ?? 0);
  if (!isSheetName(sheet)) return NextResponse.json({ error: "Missing or invalid sheet parameter" }, { status: 400 });
  if (!Number.isSafeInteger(batch) || batch < 0) return NextResponse.json({ error: "Invalid batch" }, { status: 400 });
  if (input.runId !== undefined && (typeof input.runId !== "string" || !/^[a-zA-Z0-9._:-]{1,120}$/.test(input.runId))) {
    return NextResponse.json({ error: "Invalid sync run ID" }, { status: 400 });
  }
  if (input.rowSnapshots !== undefined && !Array.isArray(input.rowSnapshots)) {
    return NextResponse.json({ error: "rowSnapshots must be an array" }, { status: 400 });
  }

  const rowSnapshots = new Map<number, {
    sourceRow: number;
    rowFingerprint: string;
    formulas: string[];
    imageDetected: boolean;
    sourceImageUrl: string | null;
  }>();
  for (const item of (input.rowSnapshots ?? []) as unknown[]) {
    if (!item || typeof item !== "object") return NextResponse.json({ error: "Invalid row snapshot" }, { status: 400 });
    const value = item as { sourceRow?: unknown; rowFingerprint?: unknown; formulas?: unknown; imageDetected?: unknown; sourceImageUrl?: unknown };
    const sourceRow = Number(value.sourceRow);
    if (!Number.isSafeInteger(sourceRow) || sourceRow < 1 ||
        typeof value.rowFingerprint !== "string" || !/^[a-f0-9]{64}$/i.test(value.rowFingerprint) ||
        !Array.isArray(value.formulas) || value.formulas.length > 702 ||
        value.formulas.some((formula) => typeof formula !== "string") ||
        typeof value.imageDetected !== "boolean" ||
        (value.sourceImageUrl !== null && value.sourceImageUrl !== undefined && typeof value.sourceImageUrl !== "string")) {
      return NextResponse.json({ error: "Invalid row snapshot" }, { status: 400 });
    }
    const sourceImageUrl = typeof value.sourceImageUrl === "string" ? value.sourceImageUrl : null;
    if (sourceImageUrl) {
      let url: URL;
      try { url = new URL(sourceImageUrl); } catch { return NextResponse.json({ error: "Invalid image URL" }, { status: 400 }); }
      if (url.protocol !== "https:" || url.hostname === "localhost" || url.hostname.endsWith(".local")) {
        return NextResponse.json({ error: "Only public HTTPS image URLs are allowed" }, { status: 400 });
      }
    }
    if (rowSnapshots.has(sourceRow)) return NextResponse.json({ error: "Duplicate row snapshot source row" }, { status: 400 });
    rowSnapshots.set(sourceRow, {
      sourceRow,
      rowFingerprint: value.rowFingerprint,
      formulas: value.formulas as string[],
      imageDetected: value.imageDetected,
      sourceImageUrl,
    });
  }
  if (rowSnapshots.size > BATCH_SIZE) return NextResponse.json({ error: "Too many row snapshots" }, { status: 400 });

  return runSync(sheet, batch, rowSnapshots, typeof input.runId === "string" ? input.runId : undefined, "apps-script");
}
