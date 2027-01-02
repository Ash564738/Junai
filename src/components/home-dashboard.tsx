import Link from "next/link";
import { ArrowRight, BookOpen, Sparkles } from "lucide-react";
import prisma from "@/lib/prisma";

const typeNames: Record<string, string> = { TRUYEN_CHU: "Truyện chữ", MANGA: "Manga", MANHWA: "Manhwa", MANHUA: "Manhua", BL_COMIC: "Truyện tranh BL", PHIM_ANIME: "Phim / Anime", DOUJINSHI: "Doujinshi", FANFIC: "Fanfic" };
const routes: Record<string, string> = { TRUYEN_CHU: "/truyen-chu", MANGA: "/manga", MANHWA: "/manhwa", MANHUA: "/manhua", BL_COMIC: "/truyen-tranh-bl", PHIM_ANIME: "/phim-anime", DOUJINSHI: "/doujinshi", FANFIC: "/fanfic" };

export async function HomeDashboard() {
  const [total, groups, latest, ratings] = await Promise.all([
    prisma.content.count(),
    prisma.content.groupBy({ by: ["type"], _count: { _all: true } }),
    prisma.content.findMany({ take: 8, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, type: true, imageUrl: true, author: true, updatedAt: true } }),
    prisma.review.count(),
  ]);
  return <section className="mb-12">
    <div className="grid gap-7 border-b border-line pb-9 md:grid-cols-[minmax(0,1fr)_300px] md:items-end">
      <div className="max-w-3xl"><p className="eyebrow mb-3 inline-flex items-center gap-2"><Sparkles className="size-4" />MỘT GÓC ĐỌC CỦA RIÊNG BẠN</p><h1 className="text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl">Tìm câu chuyện <span className="text-moss">ở lại với bạn.</span></h1><p className="mt-4 max-w-2xl text-base leading-7 text-ink-muted">Khám phá truyện, manga, anime và fanfic theo gu đọc của bạn. Lưu kệ sách, chia sẻ cảm nhận và tìm người cùng sở thích.</p><div className="mt-6 flex flex-wrap gap-3"><a href="#kham-pha" className="button-primary"><BookOpen className="mr-2 size-4" />Khám phá thư viện</a><Link href="/dang-ky" className="button-secondary">Tham gia cộng đồng</Link></div></div>
      <div className="border-l-2 border-moss pl-5"><p className="text-sm leading-6 text-ink-muted">Một thư viện, nhiều thế giới để bước vào.</p><div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm"><span><strong className="text-ink">{total.toLocaleString("vi-VN")}</strong> tác phẩm</span><span><strong className="text-ink">{groups.length}</strong> danh mục</span><span><strong className="text-ink">{ratings.toLocaleString("vi-VN")}</strong> lượt đánh giá</span></div></div>
    </div>
    <nav aria-label="Danh mục nội dung" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-5 sm:mx-0 sm:px-0">{groups.sort((a, b) => b._count._all - a._count._all).map((group) => <Link key={group.type} href={routes[group.type] ?? "/"} className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-sm transition-colors hover:border-moss hover:bg-paper"><span className="font-medium">{typeNames[group.type] ?? group.type}</span><span className="text-xs tabular-nums text-ink-muted">{group._count._all.toLocaleString("vi-VN")}</span></Link>)}</nav>
    <section className="border-t border-line pt-6"><div className="mb-4 flex items-end justify-between"><div><p className="eyebrow mb-1">MỚI VỀ THƯ VIỆN</p><h2 className="text-xl font-semibold">Vừa cập nhật</h2></div><a href="#kham-pha" className="inline-flex items-center gap-1 text-sm font-semibold text-moss">Xem thư viện <ArrowRight className="size-4" /></a></div>
      <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0">{latest.map((item, index) => <Link key={item.id} href={`/contents/${item.id}`} className="group flex min-w-0 gap-4 border-b border-line py-3 sm:py-4"><span className="w-6 pt-1 text-xs tabular-nums text-ink-muted">{String(index + 1).padStart(2, "0")}</span><div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-paper">{item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center text-moss">J</div>}</div><div className="min-w-0 self-center"><span className="text-xs font-semibold text-moss">{typeNames[item.type] ?? item.type}</span><h3 className="mt-1 line-clamp-2 font-semibold group-hover:text-moss">{item.title}</h3><p className="mt-1 truncate text-sm text-ink-muted">{item.author || "Tác giả chưa cập nhật"}</p></div></Link>)}</div>
    </section>
  </section>;
}
