"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { getAdminUser } from "@/lib/admin-auth";
import { uploadImageFromUrlWithHash } from "@/lib/image-uploader";
import { buildContentKey, buildStableKey } from "@/lib/content-key";
import type { ContentType } from "@/lib/sheet-mapping";

type SnapshotContent = {
  type: ContentType;
  title: string;
  author: string | null;
  doujinshiTitle: string | null;
  doujinka: string | null;
  fanficTitle: string | null;
  cp: string | null;
  originalWork: string | null;
  purityTags: string[];
  status: string | null;
  noteTags: string[];
  warningTags: string[];
  genres: string[];
  summary: string | null;
  xuatBan: string | null;
  whereToAccess: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function rawSheetData(value: unknown): Record<string, string | null> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, typeof item === "string" ? item : null]),
  );
}

function parseSnapshotContent(value: unknown): SnapshotContent {
  if (!isRecord(value) || typeof value.type !== "string" || typeof value.title !== "string" || !value.title.trim()) {
    throw new Error("Snapshot data is incomplete; it cannot be applied.");
  }
  const allowedTypes = new Set<ContentType>([
    "TRUYEN_CHU", "MANGA", "MANHWA", "MANHUA", "BL_COMIC", "PHIM_ANIME", "DOUJINSHI", "FANFIC",
  ]);
  if (!allowedTypes.has(value.type as ContentType)) throw new Error("Snapshot has an unsupported content type.");
  const nullableText = (item: unknown) => typeof item === "string" ? item : null;
  return {
    type: value.type as ContentType,
    title: value.title.trim(),
    author: nullableText(value.author),
    doujinshiTitle: nullableText(value.doujinshiTitle),
    doujinka: nullableText(value.doujinka),
    fanficTitle: nullableText(value.fanficTitle),
    cp: nullableText(value.cp),
    originalWork: nullableText(value.originalWork),
    purityTags: strings(value.purityTags),
    status: nullableText(value.status),
    noteTags: strings(value.noteTags),
    warningTags: strings(value.warningTags),
    genres: strings(value.genres),
    summary: nullableText(value.summary),
    xuatBan: nullableText(value.xuatBan),
    whereToAccess: nullableText(value.whereToAccess),
  };
}

function snapshotImageUrl(value: unknown): string | null {
  if (!isRecord(value) || typeof value.sourceUrl !== "string") return null;
  try {
    const url = new URL(value.sourceUrl);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function adminDecision(formData: FormData) {
  const reviewId = String(formData.get("reviewId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const contentId = String(formData.get("contentId") ?? "").trim();
  if (!reviewId || !["link", "new", "ignore"].includes(decision)) {
    throw new Error("Review decision is invalid.");
  }
  if (decision === "link" && !contentId) throw new Error("Choose an existing Content ID to link.");
  return { reviewId, decision, contentId };
}

export async function resolveSheetSyncReview(formData: FormData) {
  const admin = await getAdminUser();
  const { reviewId, decision, contentId } = adminDecision(formData);
  const review = await prisma.sheetSyncReview.findUnique({
    where: { id: reviewId },
    include: { snapshot: { include: { syncRun: true } } },
  });
  if (!review || review.status !== "pending") throw new Error("This review is no longer pending.");
  const snapshot = review.snapshot;
  if (decision === "ignore") {
    await prisma.$transaction(async (tx) => {
      await tx.sheetSyncReview.update({
        where: { id: review.id },
        data: { status: "ignored", resolution: "ignored by admin", resolvedBy: admin.id, resolvedAt: new Date() },
      });
      await tx.sheetRowSnapshot.update({ where: { id: snapshot.id }, data: { status: "ignored" } });
      await tx.sheetSyncAuditLog.create({
        data: { actorId: admin.id, action: "ignore-review", reviewId: review.id, details: { snapshotId: snapshot.id } },
      });
    });
    revalidatePath("/quan-tri/sheet-sync");
    return;
  }
  if (snapshot.syncRun.status !== "completed") {
    throw new Error("This snapshot belongs to a sync run that did not complete consistently.");
  }

  const data = parseSnapshotContent(snapshot.normalizedData);
  const contentKey = buildContentKey(snapshot.sheetName, snapshot.sourceRow);
  const existingSourceContent = decision === "new"
    ? await prisma.content.findUnique({ where: { contentKey }, select: { id: true } })
    : null;
  const proposedSourceUrl = snapshotImageUrl(snapshot.imageData);
  let uploadedImage: { url: string; contentHash: string } | null = null;
  if (proposedSourceUrl) {
    try {
      uploadedImage = await uploadImageFromUrlWithHash(proposedSourceUrl, contentId || existingSourceContent?.id || snapshot.id);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Image validation or upload failed.";
      await prisma.sheetSyncError.upsert({
        where: {
          syncRunId_sourceRow_code: {
            syncRunId: snapshot.syncRunId,
            sourceRow: snapshot.sourceRow,
            code: "review_image_unresolved",
          },
        },
        create: {
          syncRunId: snapshot.syncRunId,
          sourceRow: snapshot.sourceRow,
          code: "review_image_unresolved",
          message: errorMessage,
          details: { reviewId: review.id },
        },
        update: { message: errorMessage, details: { reviewId: review.id } },
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`${snapshot.spreadsheetId}:${snapshot.sheetId}:sync-run`}))`;
    const pending = await tx.sheetSyncReview.findUnique({ where: { id: review.id }, select: { status: true } });
    if (!pending || pending.status !== "pending") throw new Error("This review was resolved by another admin.");
    const [sourceRun, latestRun] = await Promise.all([
      tx.sheetSyncRun.findUnique({ where: { id: snapshot.syncRunId }, select: { generation: true } }),
      tx.sheetSyncRun.findFirst({
        where: { spreadsheetId: snapshot.spreadsheetId, sheetId: snapshot.sheetId },
        orderBy: { generation: "desc" },
        select: { generation: true },
      }),
    ]);
    if (!sourceRun || sourceRun.generation !== latestRun?.generation) {
      throw new Error("A newer sync snapshot exists; review the latest row before applying this one.");
    }
    let resolvedContentId = contentId;
    if (decision === "new") {
      const sourceContent = await tx.content.upsert({
        where: { contentKey },
        create: {
          stableKey: buildStableKey(snapshot.sheetName, data.title, data.author),
          contentKey,
          sheetName: snapshot.sheetName,
          sheetRow: snapshot.sourceRow,
          ...data,
          rawData: rawSheetData(snapshot.rawData),
          imageUrl: uploadedImage?.url ?? null,
          sourceImageUrl: uploadedImage ? proposedSourceUrl : null,
        },
        update: {
          stableKey: buildStableKey(snapshot.sheetName, data.title, data.author),
          sheetName: snapshot.sheetName,
          sheetRow: snapshot.sourceRow,
          ...data,
          rawData: rawSheetData(snapshot.rawData),
          ...(uploadedImage ? { imageUrl: uploadedImage.url, sourceImageUrl: proposedSourceUrl } : {}),
        },
        select: { id: true },
      });
      resolvedContentId = sourceContent.id;
    } else {
      const existing = await tx.content.findUnique({
        where: { id: contentId },
        select: { id: true, imageUrl: true, sourceImageUrl: true },
      });
      if (!existing) throw new Error("The selected Content record no longer exists.");
      const imageChanged = Boolean(uploadedImage) &&
        (existing.imageUrl !== uploadedImage?.url || existing.sourceImageUrl !== proposedSourceUrl);
      await tx.content.update({
        where: { id: contentId },
        data: {
          stableKey: buildStableKey(snapshot.sheetName, data.title, data.author),
          contentKey,
          sheetName: snapshot.sheetName,
          sheetRow: snapshot.sourceRow,
          ...data,
          rawData: rawSheetData(snapshot.rawData),
          ...(uploadedImage ? { imageUrl: uploadedImage.url, sourceImageUrl: proposedSourceUrl } : {}),
        },
      });
      if (uploadedImage && imageChanged) {
        await tx.contentImageHistory.create({
          data: {
            contentId,
            previousImageUrl: existing.imageUrl,
            nextImageUrl: uploadedImage.url,
            previousSourceUrl: existing.sourceImageUrl,
            nextSourceUrl: proposedSourceUrl,
            imageFingerprint: uploadedImage.contentHash,
            snapshotId: snapshot.id,
            actorId: admin.id,
          },
        });
      }
    }
    await tx.sheetRowSnapshot.update({
      where: { id: snapshot.id },
      data: {
        contentId: resolvedContentId,
        status: "matched",
        imageFingerprint: uploadedImage?.contentHash ?? snapshot.imageFingerprint,
      },
    });
    const generation = (await tx.sheetSyncRun.findUnique({
      where: { id: snapshot.syncRunId },
      select: { generation: true },
    }))?.generation ?? 0;
    const existingIdentity = await tx.sheetIdentityRegistry.findUnique({
      where: {
        spreadsheetId_sheetId_contentId: {
          spreadsheetId: snapshot.spreadsheetId,
          sheetId: snapshot.sheetId,
          contentId: resolvedContentId,
        },
      },
      select: { imageFingerprint: true },
    });
    const committedImageFingerprint = uploadedImage?.contentHash
      ?? existingIdentity?.imageFingerprint
      ?? snapshot.imageFingerprint;
    await tx.sheetIdentityRegistry.upsert({
      where: {
        spreadsheetId_sheetId_contentId: {
          spreadsheetId: snapshot.spreadsheetId,
          sheetId: snapshot.sheetId,
          contentId: resolvedContentId,
        },
      },
      create: {
        spreadsheetId: snapshot.spreadsheetId,
        sheetId: snapshot.sheetId,
        sheetName: snapshot.sheetName,
        contentId: resolvedContentId,
        rowFingerprint: snapshot.rowFingerprint,
        metadataFingerprint: snapshot.metadataFingerprint,
        imageFingerprint: committedImageFingerprint,
        latestSnapshotId: snapshot.id,
        latestGeneration: generation,
      },
      update: {
        sheetName: snapshot.sheetName,
        rowFingerprint: snapshot.rowFingerprint,
        metadataFingerprint: snapshot.metadataFingerprint,
        imageFingerprint: committedImageFingerprint,
        latestSnapshotId: snapshot.id,
        latestGeneration: generation,
        lastSeenAt: new Date(),
      },
    });
    await tx.sheetSyncReview.update({
      where: { id: review.id },
      data: {
        status: "resolved",
        resolution: decision === "new" ? "confirmed new Content" : "linked to existing Content",
        resolvedContentId,
        resolvedBy: admin.id,
        resolvedAt: new Date(),
      },
    });
    await tx.sheetSyncAuditLog.create({
      data: {
        actorId: admin.id,
        action: decision === "new" ? "confirm-new-content" : "link-existing-content",
        reviewId: review.id,
        contentId: resolvedContentId,
        details: { snapshotId: snapshot.id, sourceRow: snapshot.sourceRow },
      },
    });
  }, { timeout: 15_000 });

  revalidatePath("/quan-tri/sheet-sync");
  if (contentId) revalidatePath(`/contents/${contentId}`);
}
