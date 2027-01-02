"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import prisma from "@/lib/prisma";
import { ensureProfile } from "@/lib/profile";

async function currentUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Vui lòng đăng nhập lại.");
  return user;
}

export async function saveProfile(formData: FormData) {
  const user = await currentUser();
  const current = await ensureProfile(user);
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").replace(/[<>]/g, "").trim();
  const bio = String(formData.get("bio") ?? "").replace(/<[^>]*>/g, "").trim();
  const isPublic = formData.get("isPublic") === "on";
  if (!/^[a-z0-9_]{3,24}$/.test(username)) throw new Error("Username cần 3–24 ký tự: a-z, số hoặc dấu gạch dưới.");
  if (!displayName || displayName.length > 60) throw new Error("Tên hiển thị cần từ 1 đến 60 ký tự.");
  if (bio.length > 500) throw new Error("Giới thiệu tối đa 500 ký tự.");
  const conflict = await prisma.profile.findUnique({ where: { username }, select: { userId: true } });
  if (conflict && conflict.userId !== user.id) throw new Error("Username này đã có người sử dụng.");
  await prisma.profile.update({ where: { userId: user.id }, data: { username, displayName, bio: bio || null, isPublic } });
  revalidatePath("/tai-khoan");
  revalidatePath(`/u/${current.username}`);
  revalidatePath(`/u/${username}`);
  revalidatePath("/");
  return { username };
}

export async function deleteAccount() {
  const user = await currentUser();
  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const { error } = await supabaseAdmin.auth.admin.deleteUser(user.id);
  if (error) throw new Error("Chưa xóa được tài khoản. Hãy thử lại sau.");
  await prisma.profile.deleteMany({ where: { userId: user.id } });
  await prisma.review.deleteMany({ where: { userId: user.id } });
  await prisma.reviewArchive.deleteMany({ where: { userId: user.id } });
  await prisma.messageLike.deleteMany({ where: { userId: user.id } });
  await prisma.message.deleteMany({ where: { userId: user.id } });
  await prisma.readingStatus.deleteMany({ where: { userId: user.id } });
  await prisma.communityReport.deleteMany({ where: { userId: user.id } });
  await prisma.notification.deleteMany({ where: { OR: [{ userId: user.id }, { actorId: user.id }] } });
  await prisma.directConversation.deleteMany({ where: { OR: [{ userAId: user.id }, { userBId: user.id }] } });
  await prisma.directMessageBlock.deleteMany({ where: { OR: [{ blockerId: user.id }, { blockedId: user.id }] } });
  const supabase = await createClient();
  await supabase.auth.signOut();
}
