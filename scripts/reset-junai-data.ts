import "dotenv/config";
import { v2 as cloudinary } from "cloudinary";
import prisma from "../src/lib/prisma";

const APPLY_FLAG = "--apply";
const CONFIRMATION_FLAG = "--confirm=RESET_JUNAI_DATA_AND_MEDIA";
const JUNAI_CLOUDINARY_PREFIX = "junai/";
const DELETE_BATCH_SIZE = 100;

type CloudinaryAsset = { public_id: string };
type CloudinaryResourcePage = {
  resources?: Array<{ public_id?: unknown }>;
  next_cursor?: unknown;
};

function getArguments() {
  const args = process.argv.slice(2);
  const unexpected = args.filter((arg) => arg !== APPLY_FLAG && arg !== CONFIRMATION_FLAG);
  if (unexpected.length) {
    throw new Error(
      `Usage: npm run db:reset-junai-data [-- --apply ${CONFIRMATION_FLAG}]`,
    );
  }
  const apply = args.includes(APPLY_FLAG);
  const confirmed = args.includes(CONFIRMATION_FLAG);
  if (confirmed && !apply) throw new Error(`${CONFIRMATION_FLAG} requires ${APPLY_FLAG}.`);
  if (apply && !confirmed) throw new Error(`Destructive reset requires both ${APPLY_FLAG} and ${CONFIRMATION_FLAG}.`);
  return apply;
}

function getDatabaseTarget() {
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is not configured.");
  const url = new URL(value);
  return `${url.hostname}${url.port ? `:${url.port}` : ""}${url.pathname}`;
}

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary credentials are not configured; refusing a partial reset.");
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
}

async function getCloudinaryAssets(): Promise<CloudinaryAsset[]> {
  const assets: CloudinaryAsset[] = [];
  const seenCursors = new Set<string>();
  let nextCursor: string | undefined;

  while (true) {
    const page = await cloudinary.api.resources({
      resource_type: "image",
      type: "upload",
      prefix: JUNAI_CLOUDINARY_PREFIX,
      max_results: 500,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    }) as CloudinaryResourcePage;
    if (!Array.isArray(page.resources)) {
      throw new Error("Cloudinary returned an invalid resources page.");
    }
    for (const resource of page.resources) {
      if (typeof resource.public_id !== "string" ||
          !resource.public_id.startsWith(JUNAI_CLOUDINARY_PREFIX)) {
        throw new Error("Cloudinary returned an asset outside the Junai media prefix; refusing reset.");
      }
      assets.push({ public_id: resource.public_id });
    }
    if (typeof page.next_cursor !== "string" || !page.next_cursor) break;
    if (seenCursors.has(page.next_cursor)) throw new Error("Cloudinary pagination cursor repeated.");
    seenCursors.add(page.next_cursor);
    nextCursor = page.next_cursor;
  }
  return assets;
}

async function getDatabaseCounts() {
  const [
    contents,
    reviews,
    reviewArchives,
    readingStatuses,
    messages,
    profiles,
    directConversations,
    directMessages,
    directMessageBlocks,
    messageLikes,
    communityReports,
    notifications,
    syncRuns,
    rowSnapshots,
    sheetIdentities,
    syncReviews,
    imageHistory,
    syncErrors,
    syncAuditLogs,
  ] = await Promise.all([
    prisma.content.count(),
    prisma.review.count(),
    prisma.reviewArchive.count(),
    prisma.readingStatus.count(),
    prisma.message.count(),
    prisma.profile.count(),
    prisma.directConversation.count(),
    prisma.directMessage.count(),
    prisma.directMessageBlock.count(),
    prisma.messageLike.count(),
    prisma.communityReport.count(),
    prisma.notification.count(),
    prisma.sheetSyncRun.count(),
    prisma.sheetRowSnapshot.count(),
    prisma.sheetIdentityRegistry.count(),
    prisma.sheetSyncReview.count(),
    prisma.contentImageHistory.count(),
    prisma.sheetSyncError.count(),
    prisma.sheetSyncAuditLog.count(),
  ]);
  return {
    contents,
    reviews,
    reviewArchives,
    readingStatuses,
    messages,
    profiles,
    directConversations,
    directMessages,
    directMessageBlocks,
    messageLikes,
    communityReports,
    notifications,
    syncRuns,
    rowSnapshots,
    sheetIdentities,
    syncReviews,
    imageHistory,
    syncErrors,
    syncAuditLogs,
  };
}

async function resetDatabase() {
  await prisma.$transaction(async (tx) => {
    await tx.sheetSyncAuditLog.deleteMany();
    await tx.sheetSyncRun.deleteMany();
    await tx.contentImageHistory.deleteMany();
    await tx.sheetIdentityRegistry.deleteMany();
    await tx.content.deleteMany();
    await tx.reviewArchive.deleteMany();
    await tx.directConversation.deleteMany();
    await tx.directMessageBlock.deleteMany();
    await tx.profile.deleteMany();
    await tx.communityReport.deleteMany();
  }, { maxWait: 10_000, timeout: 300_000 });
}

async function deleteCloudinaryAssets(assets: CloudinaryAsset[]) {
  for (let offset = 0; offset < assets.length; offset += DELETE_BATCH_SIZE) {
    const batch = assets.slice(offset, offset + DELETE_BATCH_SIZE);
    const response = await cloudinary.api.delete_resources(
      batch.map((asset) => asset.public_id),
      { resource_type: "image", type: "upload", invalidate: true },
    ) as { deleted?: Record<string, unknown> };
    for (const asset of batch) {
      const status = response.deleted?.[asset.public_id];
      if (status !== "deleted" && status !== "not_found") {
        throw new Error(`Cloudinary did not confirm deletion of ${asset.public_id}.`);
      }
    }
  }
}

async function main() {
  const apply = getArguments();
  configureCloudinary();
  const databaseTarget = getDatabaseTarget();
  const [counts, assets] = await Promise.all([getDatabaseCounts(), getCloudinaryAssets()]);

  console.log(`Database target: ${databaseTarget}`);
  console.log("Public application records to delete:", counts);
  console.log(`Cloudinary Junai image assets to delete: ${assets.length} (prefix ${JUNAI_CLOUDINARY_PREFIX})`);
  console.log("Supabase Auth users and Prisma migration history are not included.");
  if (!apply) {
    console.log("Dry run only. No database or Cloudinary data changed.");
    console.log(`Apply only after stopping Sheet sync: npm run db:reset-junai-data -- --apply ${CONFIRMATION_FLAG}`);
    return;
  }

  await resetDatabase();
  console.log("Public application database reset completed.");
  await deleteCloudinaryAssets(assets);
  console.log(`Cloudinary Junai image reset completed (${assets.length} assets).`);
}

main().catch((error: unknown) => {
  console.error("[reset-junai-data] failed", error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
