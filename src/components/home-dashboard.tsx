import Link from "next/link";
import prisma from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

const typeNames: Record<string, string> = {
  TRUYEN_CHU: "Truyện chữ", MANGA: "Manga", MANHWA: "Manhwa", MANHUA: "Manhua",
  BL_COMIC: "Truyện tranh BL", PHIM_ANIME: "Phim / Anime", DOUJINSHI: "Doujinshi", FANFIC: "Fanfic",
};

export async function HomeDashboard() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [total, groups, reviewCount, messageCount, latest, savedCount] = await Promise.all([
    prisma.content.count(),
    prisma.content.groupBy({ by: ["type"], _count: { _all: true } }),
    prisma.review.count(),
    prisma.message.count(),
    prisma.content.findMany({ take: 5, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, type: true, imageUrl: true, author: true, updatedAt: true } }),
    user ? prisma.readingStatus.count({ where: { userId: user.id } }) : Promise.resolve(0),
  ]);
  const types = [...groups].sort((a, b) => b._count._all - a._count._all).slice(0, 4);
  const updatedAt = latest[0]?.updatedAt;
  return <section className="mb-10 space-y-6">
    <div className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-gradient-to-br from-white via-zinc-50 to-emerald-50 p-6 shadow-sm dark:border-zinc-800 dark:from-zinc-950 dark:via-zinc-900 dark:to-emerald-950/30 sm:p-8">
      <div className="relative grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
        <div><p className="mb-3 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">Junai · đọc theo gu của bạn</p><h1 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Tìm câu chuyện tiếp theo của bạn.</h1><p className="mt-3 max-w-xl leading-7 text-zinc-600 dark:text-zinc-300">Khám phá truyện, manga, phim và fanfic theo thể loại, độ khiết, cảnh báo; lưu tiến độ và trao đổi cùng cộng đồng.</p><div className="mt-6 flex flex-wrap gap-3"><a href="#kham-pha" className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900">Khám phá thư viện</a>{user ? <Link href="/ke-sach" className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold hover:bg-white dark:border-zinc-700 dark:hover:bg-zinc-800">Kệ sách · {savedCount}</Link> : <Link href="/dang-ky" className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold hover:bg-white dark:border-zinc-700 dark:hover:bg-zinc-800">Tạo tài khoản</Link>}</div></div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4"><Metric label="Tác phẩm" value={total.toLocaleString("vi-VN")} /><Metric label="Đánh giá" value={reviewCount.toLocaleString("vi-VN")} /><Metric label="Bình luận" value={messageCount.toLocaleString("vi-VN")} /><Metric label="Cập nhật gần nhất" value={updatedAt ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(updatedAt) : "Chưa có"} /></div>
      </div>
    </div>
    <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"><div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Thư viện</p><h2 className="mt-1 text-lg font-bold">Khám phá theo loại</h2></div><span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">{groups.length} nhóm</span></div><div className="space-y-3">{types.map(({ type, _count }, index) => <Link key={type} href={type === "TRUYEN_CHU" ? "/truyen-chu" : type === "MANGA" ? "/manga" : type === "MANHWA" ? "/manhwa" : type === "MANHUA" ? "/manhua" : type === "BL_COMIC" ? "/truyen-tranh-bl" : type === "PHIM_ANIME" ? "/phim-anime" : type === "DOUJINSHI" ? "/doujinshi" : "/fanfic"} className="flex items-center justify-between rounded-xl border border-zinc-100 p-3 transition hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800"><span className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">0{index + 1}</span><span className="font-medium">{typeNames[type] ?? type}</span></span><span className="text-sm tabular-nums text-zinc-500">{_count._all.toLocaleString("vi-VN")}</span></Link>)}</div></div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"><div className="mb-4 flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Vừa cập nhật</p><h2 className="mt-1 text-lg font-bold">Mới trong thư viện</h2></div><Link href="#kham-pha" className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">Xem tất cả</Link></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{latest.map((item) => <Link key={item.id} href={`/contents/${item.id}`} className="flex min-w-0 items-center gap-3 rounded-xl border border-zinc-100 p-3 transition hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800"><div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">{item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : null}</div><div className="min-w-0"><span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{typeNames[item.type] ?? item.type}</span><h3 className="mt-1 line-clamp-2 text-sm font-semibold">{item.title}</h3><p className="mt-1 truncate text-xs text-zinc-500">{item.author || "Chưa rõ tác giả"}</p></div></Link>)}</div></div>
    </div>
  </section>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-zinc-200/80 bg-white/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/80"><p className="text-xs text-zinc-500">{label}</p><p className="mt-2 truncate text-xl font-bold tracking-tight sm:text-2xl">{value}</p></div>;
}
