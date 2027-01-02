"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import prisma from "@/lib/prisma";

async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Hãy đăng nhập để dùng tin nhắn.");
  return user;
}

function usernameFrom(formData: FormData) {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) throw new Error("Tài khoản nhận tin không hợp lệ.");
  return username;
}

function textFrom(formData: FormData) {
  const text = String(formData.get("text") ?? "").trim();
  if (!text || text.length > 2000) throw new Error("Tin nhắn cần từ 1 đến 2.000 ký tự.");
  return text;
}

async function findPeer(username: string, userId: string, requirePublic = true) {
  const profile = await prisma.profile.findUnique({ where: { username }, select: { userId: true, username: true, isPublic: true } });
  if (!profile || (requirePublic && !profile.isPublic)) throw new Error("Không tìm thấy người nhận.");
  if (profile.userId === userId) throw new Error("Bạn không thể nhắn tin cho chính mình.");
  return profile;
}

async function ensureNotBlocked(userId: string, peerId: string) {
  const block = await prisma.directMessageBlock.findFirst({
    where: { OR: [{ blockerId: userId, blockedId: peerId }, { blockerId: peerId, blockedId: userId }] },
    select: { id: true },
  });
  if (block) throw new Error("Không thể gửi tin nhắn trong cuộc trò chuyện này.");
}

export async function loadDirectMessageWidget(username?: string) {
  const user = await requireUser();
  const conversations = await prisma.directConversation.findMany({
    where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
    orderBy: { updatedAt: "desc" },
    take: 30,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1, select: { text: true } } },
  });
  const peerIds = conversations.map((item) => item.userAId === user.id ? item.userBId : item.userAId);
  const profiles = await prisma.profile.findMany({
    where: { userId: { in: peerIds } },
    select: { userId: true, username: true, displayName: true, avatarUrl: true },
  });
  const profileById = new Map(profiles.map((profile) => [profile.userId, profile]));
  const listed = conversations.flatMap((conversation) => {
    const peerId = conversation.userAId === user.id ? conversation.userBId : conversation.userAId;
    const profile = profileById.get(peerId);
    return profile ? [{
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      latestText: conversation.messages[0]?.text ?? "",
    }] : [];
  });

  if (!username) return { userId: user.id, conversations: listed, selected: null };
  const normalizedUsername = username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(normalizedUsername)) throw new Error("Tài khoản nhận tin không hợp lệ.");
  const profile = await prisma.profile.findUnique({
    where: { username: normalizedUsername },
    select: { userId: true, username: true, displayName: true, avatarUrl: true, isPublic: true },
  });
  if (!profile || profile.userId === user.id) throw new Error("Không tìm thấy người nhận.");
  const [userAId, userBId] = [user.id, profile.userId].sort();
  const conversation = await prisma.directConversation.findUnique({
    where: { userAId_userBId: { userAId, userBId } },
    select: { id: true },
  });
  if (!profile.isPublic && !conversation) throw new Error("Không tìm thấy người nhận.");
  const [messages, block] = await Promise.all([
    conversation ? prisma.directMessage.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { id: true, senderId: true, text: true },
    }) : Promise.resolve([]),
    prisma.directMessageBlock.findFirst({
      where: { OR: [{ blockerId: user.id, blockedId: profile.userId }, { blockerId: profile.userId, blockedId: user.id }] },
      select: { blockerId: true },
    }),
  ]);
  const blockedByMe = block?.blockerId === user.id;
  return {
    userId: user.id,
    conversations: listed,
    selected: {
      username: profile.username,
      displayName: profile.displayName,
      messages: messages.reverse(),
      blocked: Boolean(block),
      blockedByMe,
    },
  };
}

export async function sendDirectMessage(formData: FormData) {
  const user = await requireUser();
  const username = usernameFrom(formData);
  const text = textFrom(formData);
  const peer = await findPeer(username, user.id);
  await ensureNotBlocked(user.id, peer.userId);

  const recent = await prisma.directMessage.findFirst({
    where: { senderId: user.id, createdAt: { gte: new Date(Date.now() - 3000) } },
    select: { id: true },
  });
  if (recent) throw new Error("Bạn thao tác hơi nhanh. Hãy đợi vài giây rồi gửi lại.");

  const [userAId, userBId] = [user.id, peer.userId].sort();
  const conversation = await prisma.directConversation.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    create: { userAId, userBId },
    update: {},
    select: { id: true },
  });
  await prisma.$transaction([
    prisma.directMessage.create({ data: { conversationId: conversation.id, senderId: user.id, text } }),
    prisma.directConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } }),
  ]);
  revalidatePath("/tin-nhan");
}

async function ownedMessage(messageId: string, userId: string) {
  const message = await prisma.directMessage.findUnique({
    where: { id: messageId },
    select: { id: true, senderId: true, conversationId: true, conversation: { select: { userAId: true, userBId: true } } },
  });
  if (!message || message.senderId !== userId || (message.conversation.userAId !== userId && message.conversation.userBId !== userId)) {
    throw new Error("Bạn không thể thay đổi tin nhắn này.");
  }
  return message;
}

export async function editDirectMessage(formData: FormData) {
  const user = await requireUser();
  const messageId = String(formData.get("messageId") ?? "").trim();
  if (!messageId) throw new Error("Tin nhắn không hợp lệ.");
  const text = textFrom(formData);
  await ownedMessage(messageId, user.id);
  await prisma.directMessage.update({ where: { id: messageId }, data: { text, edited: true } });
  revalidatePath("/tin-nhan");
}

export async function deleteDirectMessage(formData: FormData) {
  const user = await requireUser();
  const messageId = String(formData.get("messageId") ?? "").trim();
  if (!messageId) throw new Error("Tin nhắn không hợp lệ.");
  await ownedMessage(messageId, user.id);
  await prisma.directMessage.delete({ where: { id: messageId } });
  revalidatePath("/tin-nhan");
}

export async function blockDirectMessages(formData: FormData) {
  const user = await requireUser();
  const peer = await findPeer(usernameFrom(formData), user.id, false);
  await prisma.directMessageBlock.upsert({
    where: { blockerId_blockedId: { blockerId: user.id, blockedId: peer.userId } },
    create: { blockerId: user.id, blockedId: peer.userId },
    update: {},
  });
  revalidatePath("/tin-nhan");
}

export async function unblockDirectMessages(formData: FormData) {
  const user = await requireUser();
  const peer = await findPeer(usernameFrom(formData), user.id, false);
  await prisma.directMessageBlock.deleteMany({ where: { blockerId: user.id, blockedId: peer.userId } });
  revalidatePath("/tin-nhan");
}
