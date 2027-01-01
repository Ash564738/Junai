import Link from "next/link";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

const labels: Record<string, string> = {
  want: "Muốn đọc", reading: "Đang đọc", completed: "Đã đọc", dropped: "Đã drop",
};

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

  return <section className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
    <header className="mb-6"><p className="mb-2 text-sm font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">JUNAI COMMUNITY</p><h1 className="mb-4 text-3xl font-bold">Kệ sách của bạn</h1><p className="text-zinc-500">{entries.length} mục đã lưu · cập nhật tiến độ đọc bất cứ lúc nào.</p></header>
    {entries.length ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:grid-cols-5">{entries.map(({ content, status, updatedAt }) => <Link key={content.id} href={`/contents/${content.id}`} className="group overflow-hidden rounded-xl border border-zinc-200 bg-white p-3 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"><div className="mb-3 aspect-[2/3] overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">{content.imageUrl ? <img src={content.imageUrl} alt={content.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-zinc-400">Chưa có ảnh</div>}</div><h2 className="line-clamp-2 font-semibold">{content.title}</h2><p className="mt-1 truncate text-sm text-zinc-500">{content.author || content.type}</p><span className="mt-3 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{labels[status] ?? status}</span><p className="mt-2 text-xs text-zinc-400">Cập nhật {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(updatedAt)}</p></Link>)}</div> : <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-zinc-500 dark:border-zinc-700">Kệ sách đang trống. Mở một truyện rồi chọn trạng thái để lưu vào đây.</div>}
  </section>;
}
