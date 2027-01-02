import "dotenv/config";
import { randomUUID } from "node:crypto";
import prisma from "../src/lib/prisma";

const marker = randomUUID().replace(/-/g, "").slice(0, 16);
const rollbackMessage = `JUNAI_VERIFY_ROLLBACK_${marker}`;

async function main() {
  let rolledBack = false;
  try {
    await prisma.$transaction(async (tx) => {
      const content = await tx.content.create({ data: {
        stableKey: `verify::${marker}`, contentKey: `verify::${marker}`, sheetName: "__verify__", sheetRow: 1,
        type: "TEST", title: `Junai verification ${marker}`, purityTags: [], noteTags: [], warningTags: [], genres: [],
      } });
      const profile = await tx.profile.create({ data: { userId: marker, username: `verify_${marker}`, displayName: "Verification" } });
      await tx.profile.update({ where: { userId: profile.userId }, data: { displayName: "Verification updated", bio: "rollback check" } });
      const review = await tx.review.create({ data: { userId: marker, contentId: content.id, rating: 4, comment: "created" } });
      await tx.review.update({ where: { id: review.id }, data: { rating: 5, comment: "updated" } });
      const savedReview = await tx.review.findUnique({ where: { contentId_userId: { contentId: content.id, userId: marker } } });
      if (savedReview?.rating !== 5) throw new Error("Review update/read failed.");

      const reading = await tx.readingStatus.create({ data: { userId: marker, contentId: content.id, status: "reading", progress: 25 } });
      await tx.readingStatus.update({ where: { id: reading.id }, data: { progress: 60, note: "private" } });
      await tx.readingStatus.delete({ where: { id: reading.id } });
      if (await tx.readingStatus.findUnique({ where: { contentId_userId: { contentId: content.id, userId: marker } } })) throw new Error("Reading status delete failed.");

      const parent = await tx.message.create({ data: { userId: marker, contentId: content.id, text: "comment" } });
      const reply = await tx.message.create({ data: { userId: "another-test-user", contentId: content.id, parentId: parent.id, text: "reply" } });
      await tx.message.update({ where: { id: parent.id }, data: { text: "edited comment", edited: true } });
      const like = await tx.messageLike.create({ data: { userId: marker, messageId: parent.id } });
      await tx.messageLike.delete({ where: { id: like.id } });
      const notification = await tx.notification.create({ data: { userId: marker, actorId: "another-test-user", contentId: content.id, messageId: reply.id } });
      await tx.notification.update({ where: { id: notification.id }, data: { readAt: new Date() } });
      const report = await tx.communityReport.create({ data: { userId: marker, targetType: "message", targetId: parent.id, reason: "test" } });
      await tx.communityReport.update({ where: { id: report.id }, data: { status: "dismissed" } });

      try {
        await tx.review.create({ data: { userId: marker, contentId: content.id, rating: 1 } });
        throw new Error("Review uniqueness constraint did not reject a duplicate.");
      } catch (error) {
        if (error instanceof Error && error.message.includes("Review uniqueness constraint")) throw error;
        if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) throw error;
      }
      throw new Error(rollbackMessage);
    }, { timeout: 30_000 });
  } catch (error) {
    if (error instanceof Error && error.message === rollbackMessage) rolledBack = true;
    else throw error;
  }
  if (!rolledBack) throw new Error("Verification transaction did not roll back.");
  console.log("Community DB CRUD and unique-review checks passed; all verification rows were rolled back.");
}

main().finally(() => prisma.$disconnect());
