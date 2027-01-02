import Link from "next/link";
import { BookmarkPlus } from "lucide-react";
import prisma from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { ReadingStatusDialog } from "@/components/community-controls";

export async function ReadingStatusPanel({ contentId }: { contentId: string }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <Link href={`/dang-nhap?next=${encodeURIComponent(`/contents/${contentId}`)}`} className="button-secondary"><BookmarkPlus className="mr-2 size-4" />Kệ sách</Link>;
  const status = await prisma.readingStatus.findUnique({ where: { contentId_userId: { contentId, userId: user.id } }, select: { status: true, progress: true, note: true } });
  return <ReadingStatusDialog contentId={contentId} status={status?.status ?? null} progress={status?.progress ?? null} note={status?.note ?? null} />;
}
