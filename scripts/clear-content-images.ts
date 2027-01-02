import "dotenv/config";
import { Prisma } from "../src/generated/prisma/client";
import prisma from "../src/lib/prisma";

const apply = process.argv.slice(2).includes("--apply");
const unexpectedArgs = process.argv.slice(2).filter((argument) => argument !== "--apply");
const IMAGE_COLUMN_NAMES = new Set([
  "anh",
  "anh bia",
  "anh truyen",
  "cover",
  "cover url",
  "image",
  "image url",
  "source image url",
]);

function normalizeHeader(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function isImageColumn(value: string) {
  return IMAGE_COLUMN_NAMES.has(normalizeHeader(value));
}

function removeImageColumns(rawData: Prisma.JsonValue | null): Prisma.InputJsonObject | undefined {
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) return undefined;
  const entries = Object.entries(rawData).filter(([key]) => !isImageColumn(key));
  if (entries.length === Object.keys(rawData).length) return undefined;
  return Object.fromEntries(entries) as Prisma.InputJsonObject;
}

async function main() {
  if (unexpectedArgs.length) throw new Error("Usage: npm run db:clear-content-images [-- --apply]");

  const rows = await prisma.content.findMany({
    select: { id: true, imageUrl: true, sourceImageUrl: true, rawData: true, updatedAt: true },
  });
  const updates = rows.flatMap((row) => {
    const rawData = removeImageColumns(row.rawData);
    if (!row.imageUrl && !row.sourceImageUrl && rawData === undefined) return [];
    return [{ ...row, rawData }];
  });

  if (!apply) {
    console.log(`Dry run: ${updates.length} of ${rows.length} content records contain image references.`);
    console.log("No data changed. Re-run with -- --apply to clear imageUrl, sourceImageUrl, and image columns in rawData.");
    return;
  }

  for (let offset = 0; offset < updates.length; offset += 100) {
    const batch = updates.slice(offset, offset + 100).map((row) =>
      prisma.content.update({
        where: { id: row.id },
        data: {
          imageUrl: null,
          sourceImageUrl: null,
          updatedAt: row.updatedAt,
          ...(row.rawData !== undefined ? { rawData: row.rawData } : {}),
        },
      }),
    );
    await prisma.$transaction(batch, { timeout: 30_000 });
  }

  console.log(`Cleared image references from ${updates.length} of ${rows.length} content records.`);
}

main().catch((error: unknown) => {
  console.error("[clear-content-images] failed", error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
