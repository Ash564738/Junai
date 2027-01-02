import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (query.length < 2) return NextResponse.json({ items: [] });
  const items = await prisma.content.findMany({
    where: { OR: [
      { title: { contains: query, mode: "insensitive" } },
      { author: { contains: query, mode: "insensitive" } },
      { status: { contains: query, mode: "insensitive" } },
      { genres: { has: query } },
      { purityTags: { has: query } },
      { warningTags: { has: query } },
    ] },
    select: { id: true, title: true, author: true, type: true, imageUrl: true },
    orderBy: { updatedAt: "desc" },
    take: 8,
  });
  return NextResponse.json({ items });
}
