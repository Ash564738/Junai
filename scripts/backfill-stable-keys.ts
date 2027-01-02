import "dotenv/config";
import prisma from "../src/lib/prisma";
import { buildStableKey } from "../src/lib/content-key";

async function main() {
  const rows = await prisma.content.findMany({
    select: { id: true, sheetName: true, title: true, author: true, stableKey: true },
  });
  const changedRows = rows.filter(
    (row) => row.stableKey !== buildStableKey(row.sheetName, row.title, row.author),
  );
  const batchSize = 250;
  for (let offset = 0; offset < changedRows.length; offset += batchSize) {
    const batch = changedRows.slice(offset, offset + batchSize).map((row) =>
      prisma.content.update({
        where: { id: row.id },
        data: { stableKey: buildStableKey(row.sheetName, row.title, row.author) },
      }),
    );
    await prisma.$transaction(batch, { timeout: 30_000 });
  }
  console.log(`Updated stableKey for ${changedRows.length} of ${rows.length} Content rows.`);
}

main().finally(() => prisma.$disconnect());
