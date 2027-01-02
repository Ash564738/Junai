import "dotenv/config";
import prisma from "../src/lib/prisma";
import { cleanGenreTags } from "../src/lib/genre-cleaner";

async function main() {
  const rows = await prisma.content.findMany({
    select: { id: true, genres: true },
  });

  const updates = rows.flatMap((row) => {
    const cleaned = cleanGenreTags(row.genres);
    if (cleaned.length === row.genres.length && cleaned.every((tag, index) => tag === row.genres[index])) {
      return [];
    }
    return [{ id: row.id, genres: cleaned }];
  });

  const batchSize = 100;
  for (let offset = 0; offset < updates.length; offset += batchSize) {
    const batch = updates.slice(offset, offset + batchSize).map((row) =>
      prisma.content.update({ where: { id: row.id }, data: { genres: row.genres } }),
    );
    await prisma.$transaction(batch, { timeout: 30_000 });
  }

  console.log(`Cleaned genres for ${updates.length} of ${rows.length} Content rows.`);
}

main().finally(() => prisma.$disconnect());
