import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/profile";
import prisma from "@/lib/prisma";
import { uploadUserAvatar } from "@/lib/image-uploader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập lại." }, { status: 401 });
  let formData: FormData;
  try { formData = await request.formData(); } catch { return NextResponse.json({ error: "Dữ liệu ảnh không hợp lệ." }, { status: 400 }); }
  const file = formData.get("avatar");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Chọn một ảnh để tải lên." }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Ảnh đại diện tối đa 5 MB." }, { status: 413 });
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return NextResponse.json({ error: "Chỉ hỗ trợ JPEG, PNG hoặc WebP." }, { status: 415 });
  const buffer = Buffer.from(await file.arrayBuffer());
  const signature = buffer.subarray(0, 12).toString("hex");
  const valid = signature.startsWith("ffd8ff") || signature.startsWith("89504e470d0a1a0a") || (buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP");
  if (!valid) return NextResponse.json({ error: "Tệp không phải ảnh hợp lệ." }, { status: 415 });
  try {
    const profile = await ensureProfile(user);
    const avatarUrl = await uploadUserAvatar(buffer, user.id);
    await prisma.profile.update({ where: { userId: user.id }, data: { avatarUrl } });
    return NextResponse.json({ avatarUrl, username: profile.username });
  } catch (error) {
    console.error("[profile-avatar] upload failed", error);
    return NextResponse.json({ error: "Không tải được ảnh lên. Hãy thử lại." }, { status: 502 });
  }
}
