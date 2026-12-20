// src/app/api/image-cache/route.ts
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await prisma.content.findMany({
    where: { sourceImageUrl: { not: null }, imageUrl: { not: null } },
    select: { sourceImageUrl: true, imageUrl: true },
  });
  const cache: Record<string, string> = {};
  for (const r of rows) {
    if (r.sourceImageUrl && r.imageUrl) {
      cache[r.sourceImageUrl] = r.imageUrl;
    }
  }
  return NextResponse.json(cache);
}