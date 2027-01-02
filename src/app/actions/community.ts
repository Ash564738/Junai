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

function contentIdFrom(formData: FormData) {
  const contentId = String(formData.get("contentId") ?? "").trim();
  if (!contentId || contentId.length > 64) throw new Error("Truyện không hợp lệ.");
  return contentId;
}

export async function saveReadingStatus(formData: FormData) {
  const user = await requireUser();
  const contentId = contentIdFrom(formData);
  const status = String(formData.get("status") ?? "");
  const progressValue = String(formData.get("progress") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  if (!READING_STATUSES.has(status)) throw new Error("Trạng thái đọc không hợp lệ.");
  const progress = progressValue ? Number(progressValue) : null;
  if (progress !== null && (!Number.isInteger(progress) || progress < 0 || progress > 100)) throw new Error("Tiến độ phải từ 0 đến 100%.");
  if (note.length > 2000) throw new Error("Ghi chú tối đa 2.000 ký tự.");
  await prisma.readingStatus.upsert({
    where: { contentId_userId: { contentId, userId: user.id } },
    create: { contentId, userId: user.id, status, progress, note: note || null },
    update: { status, progress, note: note || null },
  });
  revalidatePath(`/contents/${contentId}`);
  revalidatePath("/ke-sach");
}

export async function deleteReadingStatus(formData: FormData) {
  const user = await requireUser();
  const contentId = contentIdFrom(formData);
  await prisma.readingStatus.deleteMany({ where: { contentId, userId: user.id } });
  revalidatePath(`/contents/${contentId}`);
  revalidatePath("/ke-sach");
}

export async function removeReadingStatus(formData: FormData) {
  const user = await requireUser();
  const contentId = contentIdFrom(formData);
  await prisma.readingStatus.deleteMany({ where: { contentId, userId: user.id } });
  revalidatePath(`/contents/${contentId}`);
  revalidatePath("/ke-sach");
}

export async function saveReview(formData: FormData) {
  const user = await requireUser();
  const contentId = contentIdFrom(formData);
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").trim();
  const isSpoiler = formData.get("isSpoiler") === "on";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Chọn điểm từ 1 đến 5.");
  if (comment.length > 3000) throw new Error("Đánh giá tối đa 3.000 ký tự.");
  await prisma.review.upsert({
    where: { contentId_userId: { contentId, userId: user.id } },
    create: { contentId, userId: user.id, rating, comment: comment || null, isSpoiler },
    update: { rating, comment: comment || null, isSpoiler },
  });
  revalidatePath(`/contents/${contentId}`);
  revalidatePath("/");
}

export async function deleteReview(formData: FormData) {
  const user = await requireUser();
  const contentId = contentIdFrom(formData);
  await prisma.review.deleteMany({ where: { contentId, userId: user.id } });
  revalidatePath(`/contents/${contentId}`);
}

export async function addComment(formData: FormData) {
  const user = await requireUser();
  const contentId = contentIdFrom(formData);
  const text = String(formData.get("text") ?? "").trim();
  const parentId = String(formData.get("parentId") ?? "").trim() || null;
  const isSpoiler = formData.get("isSpoiler") === "on";
  if (!text || text.length > 2000) throw new Error("Bình luận cần từ 1 đến 2.000 ký tự.");
  const recent = await prisma.message.findFirst({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 3000) } }, select: { id: true } });
  if (recent) throw new Error("Bạn thao tác hơi nhanh. Hãy đợi vài giây rồi gửi lại.");
  if (parentId) {
    const parent = await prisma.message.findUnique({ where: { id: parentId }, select: { contentId: true, userId: true } });
    if (!parent || parent.contentId !== contentId) throw new Error("Không tìm thấy bình luận cần phản hồi.");
    const reply = await prisma.message.create({ data: { contentId, userId: user.id, text, parentId, isSpoiler } });
    if (parent.userId !== user.id) await prisma.notification.create({ data: { userId: parent.userId, actorId: user.id, contentId, messageId: reply.id, kind: "reply" } });
    revalidatePath(`/contents/${contentId}`);
    return;
  }
  await prisma.message.create({ data: { contentId, userId: user.id, text, parentId, isSpoiler } });
  revalidatePath(`/contents/${contentId}`);
}

export async function editComment(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("messageId") ?? "").trim();
  const text = String(formData.get("text") ?? "").trim();
  const isSpoiler = formData.get("isSpoiler") === "on";
  if (!id || !text || text.length > 2000) throw new Error("Nội dung bình luận không hợp lệ.");
  const message = await prisma.message.findUnique({ where: { id }, select: { userId: true, contentId: true } });
  if (!message || message.userId !== user.id) throw new Error("Bạn không thể sửa bình luận này.");
  await prisma.message.update({ where: { id }, data: { text, isSpoiler, edited: true } });
  revalidatePath(`/contents/${message.contentId}`);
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

export async function toggleCommentLike(formData: FormData) {
  const user = await requireUser();
  const messageId = String(formData.get("messageId") ?? "").trim();
  const message = await prisma.message.findUnique({ where: { id: messageId }, select: { contentId: true } });
  if (!message) throw new Error("Không tìm thấy bình luận.");
  const existing = await prisma.messageLike.findUnique({ where: { messageId_userId: { messageId, userId: user.id } } });
  if (existing) await prisma.messageLike.delete({ where: { id: existing.id } });
  else await prisma.messageLike.create({ data: { messageId, userId: user.id } });
  revalidatePath(`/contents/${message.contentId}`);
}

export async function reportCommunityItem(formData: FormData) {
  const user = await requireUser();
  const targetType = String(formData.get("targetType") ?? "");
  const targetId = String(formData.get("targetId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!["message", "review"].includes(targetType) || !targetId || !reason || reason.length > 1000) throw new Error("Thông tin báo cáo chưa hợp lệ.");
  const targetExists = targetType === "message"
    ? await prisma.message.findUnique({ where: { id: targetId }, select: { id: true } })
    : await prisma.review.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!targetExists) throw new Error("Không tìm thấy nội dung cần báo cáo.");
  const duplicate = await prisma.communityReport.findFirst({ where: { userId: user.id, targetType, targetId, createdAt: { gte: new Date(Date.now() - 60_000) } }, select: { id: true } });
  if (duplicate) throw new Error("Bạn vừa gửi báo cáo cho nội dung này.");
  await prisma.communityReport.create({ data: { userId: user.id, targetType, targetId, reason } });
}

export async function moderateReport(formData: FormData) {
  const user = await requireUser();
  const adminIds = new Set((process.env.JUNAI_ADMIN_USER_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean));
  if (!adminIds.has(user.id)) throw new Error("Bạn không có quyền kiểm duyệt.");
  const reportId = String(formData.get("reportId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  if (!reportId || !["dismiss", "hide"].includes(decision)) throw new Error("Quyết định không hợp lệ.");
  const report = await prisma.communityReport.findUnique({ where: { id: reportId } });
  if (!report) throw new Error("Không tìm thấy báo cáo.");
  let contentId: string | null = null;
  if (decision === "hide" && report.targetType === "message") {
    const target = await prisma.message.findUnique({ where: { id: report.targetId }, select: { contentId: true } });
    if (target) { contentId = target.contentId; await prisma.message.update({ where: { id: report.targetId }, data: { isHidden: true } }); }
  } else if (decision === "hide" && report.targetType === "review") {
    const target = await prisma.review.findUnique({ where: { id: report.targetId }, select: { contentId: true } });
    if (target) { contentId = target.contentId; await prisma.review.update({ where: { id: report.targetId }, data: { isHidden: true } }); }
  }
  await prisma.communityReport.update({ where: { id: reportId }, data: { status: decision === "hide" ? "actioned" : "dismissed" } });
  revalidatePath("/quan-tri");
  if (contentId) revalidatePath(`/contents/${contentId}`);
}

export async function markNotificationsRead() {
  const user = await requireUser();
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/");
}
