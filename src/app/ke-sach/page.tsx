import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import prisma from "@/lib/prisma";
import { BookshelfList } from "@/components/bookshelf-list";

export const dynamic = "force-dynamic";

export default async function BookshelfPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/dang-nhap?next=/ke-sach");
  const entries = await prisma.readingStatus.findMany({
    where: { userId: user.id },
    include: { content: { select: { id: true, title: true, author: true, imageUrl: true, type: true } } },
    orderBy: { updatedAt: "desc" },
  });
  const counts = Object.fromEntries(["want", "reading", "completed", "dropped"].map((status) => [status, entries.filter((entry) => entry.status === status).length]));
  return <section className="mx-auto max-w-6xl">
    <header className="mb-7 rounded-3xl border border-line bg-surface p-6 sm:p-8"><p className="eyebrow mb-2">KHÔNG GIAN CỦA BẠN</p><h1 className="text-3xl font-semibold tracking-tight">Kệ sách</h1><p className="mt-2 text-sm text-ink-muted">{entries.length} tác phẩm đã lưu · {counts.reading} đang đọc · {counts.completed} đã đọc</p></header>
    <BookshelfList entries={entries.map((entry) => ({ statusId: entry.id, status: entry.status, updatedAt: entry.updatedAt.toISOString(), progress: entry.progress, note: entry.note, content: entry.content }))} />
  </section>;
}
