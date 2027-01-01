"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import prisma from "@/lib/prisma";

const READING_STATUSES = new Set(["want", "reading", "completed", "dropped"]);

async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Hãy đăng nhập để dùng tính năng cộng đồng.");
  return user;
}

function getContentId(formData: FormData) {
  const contentId = String(formData.get("contentId") ?? "").trim();
  if (!contentId || contentId.length > 64) throw new Error("Truyện không hợp lệ.");
  return contentId;
}

export async function saveReadingStatus(formData: FormData) {
  const user = await requireUser();
  const contentId = getContentId(formData);
  const status = String(formData.get("status") ?? "");
  if (!READING_STATUSES.has(status)) throw new Error("Trạng thái không hợp lệ.");
  await prisma.readingStatus.upsert({
    where: { contentId_userId: { contentId, userId: user.id } },
    create: { contentId, userId: user.id, status },
    update: { status },
  });
  revalidatePath(`/contents/${contentId}`);
  revalidatePath("/ke-sach");
  revalidatePath("/");
}

export async function saveReview(formData: FormData) {
  const user = await requireUser();
  const contentId = getContentId(formData);
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Chọn điểm từ 1 đến 5.");
  if (comment.length > 3000) throw new Error("Đánh giá tối đa 3000 ký tự.");
  const existing = await prisma.review.findFirst({ where: { contentId, userId: user.id }, orderBy: { createdAt: "asc" } });
  if (existing) {
    await prisma.review.update({ where: { id: existing.id }, data: { rating, comment: comment || null } });
  } else {
    await prisma.review.create({ data: { contentId, userId: user.id, rating, comment: comment || null } });
  }
  revalidatePath(`/contents/${contentId}`);
  revalidatePath("/");
}

export async function addComment(formData: FormData) {
  const user = await requireUser();
  const contentId = getContentId(formData);
  const text = String(formData.get("text") ?? "").trim();
  if (!text || text.length > 2000) throw new Error("Bình luận cần từ 1 đến 2000 ký tự.");
  await prisma.message.create({ data: { contentId, userId: user.id, text } });
  revalidatePath(`/contents/${contentId}`);
}

export async function deleteComment(formData: FormData) {
  const user = await requireUser();
  const messageId = String(formData.get("messageId") ?? "").trim();
  if (!messageId) return;
  const message = await prisma.message.findUnique({ where: { id: messageId }, select: { userId: true, contentId: true } });
  if (!message || message.userId !== user.id) throw new Error("Bạn không thể xóa bình luận này.");
  await prisma.message.delete({ where: { id: messageId } });
  revalidatePath(`/contents/${message.contentId}`);
}
