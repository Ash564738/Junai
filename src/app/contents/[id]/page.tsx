import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Bookmark, MessageCircle, Star } from "lucide-react";
import prisma from "@/lib/prisma";
import { CONTENT_TYPE_LABELS, badgeClass } from "@/components/content-browser";
import { purityTagStyle, statusClass } from "@/lib/tag-colors";
import { CommunityPanel } from "@/components/community-panel";
import { CoverImage, ExpandableText, ShareButton } from "@/components/detail-controls";
import { ContentCover } from "@/components/content-cover";

export const dynamic = "force-dynamic";

export default async function ContentDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ discussion?: string; reviews?: string }> }) {
  const { id } = await params;
  const sort = await searchParams;
  const item = await prisma.content.findUnique({ where: { id } });
  if (!item) notFound();
  const [ratings, readers, related] = await Promise.all([
    prisma.review.aggregate({ where: { contentId: id, isHidden: false }, _avg: { rating: true }, _count: { _all: true } }).catch((error) => { console.error("[content-detail] rating summary failed", error); return null; }),
    prisma.readingStatus.count({ where: { contentId: id } }).catch((error) => { console.error("[content-detail] reader count failed", error); return 0; }),
    prisma.content.findMany({ where: { id: { not: id }, ...(item.genres.length ? { genres: { hasSome: item.genres.slice(0, 5) } } : { type: item.type }) }, orderBy: { updatedAt: "desc" }, take: 8, select: { id: true, title: true, author: true, imageUrl: true } }).catch((error) => { console.error("[content-detail] related content failed", error); return []; }),
  ]);
  const access = validHttpUrl(item.whereToAccess);
  const details = [
    ["Tác giả", item.author], ["Xuất bản", item.xuatBan], ["Tác phẩm gốc", item.originalWork],
    ["Doujinka", item.doujinka], ["CP", item.cp], ["Tên doujinshi", item.doujinshiTitle], ["Tên fanfic", item.fanficTitle],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()));

  return <div className="mx-auto max-w-6xl">
    <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-sm text-ink-muted"><Link href="/" className="hover:text-moss">Junai</Link><span aria-hidden="true">/</span><Link href="#related" className="hover:text-moss">{CONTENT_TYPE_LABELS[item.type] ?? item.type}</Link><span aria-hidden="true">/</span><span className="truncate text-ink">{item.title}</span></nav>
    <article>
      <header className="grid gap-7 rounded-3xl border border-line bg-surface p-4 sm:gap-9 sm:p-7 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
        <CoverImage src={item.imageUrl} title={item.title} />
        <div className="flex min-w-0 flex-col justify-center py-1 sm:py-3">
          <div className="mb-4 flex flex-wrap gap-2"><span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${badgeClass(item.type)}`}>{CONTENT_TYPE_LABELS[item.type] ?? item.type}</span>{item.status && <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${statusClass(item.status)}`}>{item.status}</span>}</div>
          <h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{item.title}</h1>
          <p className="mt-3 text-sm text-ink-muted">{item.author ? <>Tác giả <span className="font-medium text-ink">{item.author}</span></> : "Tác giả chưa cập nhật"}</p>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 border-y border-line py-4 text-sm">
            <a href="#ratings" className="inline-flex items-center gap-2"><Star className="size-4 fill-clay text-clay" /><strong>{ratings?._avg.rating ? ratings._avg.rating.toFixed(1) : "—"}</strong><span className="text-ink-muted">({ratings?._count._all ?? 0})</span></a>
            <a href="#reading" className="inline-flex items-center gap-2"><Bookmark className="size-4 text-moss" /><strong>{readers.toLocaleString("vi-VN")}</strong><span className="text-ink-muted">đã lưu</span></a>
            <a href="#discussion" className="inline-flex items-center gap-2"><MessageCircle className="size-4 text-moss" /><span className="text-ink-muted">Thảo luận</span></a>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            {access ? <a href={access} target="_blank" rel="noopener noreferrer" className="button-primary"><BookOpen className="mr-2 size-4" />Mở nơi đọc / xem</a> : <span className="inline-flex min-h-10 items-center rounded-xl bg-paper px-4 text-sm text-ink-muted">Nguồn đọc chưa được cập nhật</span>}
            <a href="#reading" className="button-secondary"><Bookmark className="mr-2 size-4" />Kệ sách</a><ShareButton title={item.title} />
          </div>
        </div>
      </header>

      <div id="overview" className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          {item.summary && <section className="editorial-section !pt-0"><p className="eyebrow mb-2">GIỚI THIỆU</p><h2 className="mb-3 text-xl font-semibold">Tóm tắt & nhận xét</h2><ExpandableText text={item.summary} /></section>}
          {!!item.genres.length && <section className="editorial-section"><p className="eyebrow mb-2">KHÁM PHÁ</p><h2 className="mb-3 text-xl font-semibold">Thể loại</h2><div className="flex flex-wrap gap-2">{item.genres.map((genre) => <Link key={genre} href={`/tim-kiem?q=${encodeURIComponent(genre)}`} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-ink-muted transition-colors hover:border-moss hover:text-moss">{genre}</Link>)}</div></section>}
          {details.length > 0 && <section className="editorial-section"><p className="eyebrow mb-2">THÔNG TIN</p><h2 className="mb-4 text-xl font-semibold">Chi tiết tác phẩm</h2><dl className="divide-y divide-line">{details.map(([label, value]) => <div key={label} className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]"><dt className="text-sm text-ink-muted">{label}</dt><dd className="break-words text-sm font-medium">{value}</dd></div>)}</dl></section>}
          {!!item.purityTags.length && <section className="editorial-section"><p className="eyebrow mb-2">NỘI DUNG</p><h2 className="mb-3 text-xl font-semibold">Độ khiết</h2><div className="flex flex-wrap gap-2">{item.purityTags.map((tag) => <span key={tag} style={purityTagStyle(tag)} className="rounded-full px-3 py-1.5 text-sm ring-1 ring-inset">{tag}</span>)}</div></section>}
          {!!item.noteTags.length && <section className="editorial-section"><h2 className="mb-2 text-lg font-semibold">Ghi chú độ khiết</h2><ul className="list-inside list-disc space-y-2 text-sm leading-6 text-ink-muted">{item.noteTags.map((tag, index) => <li key={`${index}-${tag}`}>{tag}</li>)}</ul></section>}
          {!!item.warningTags.length && <section className="editorial-section"><div className="rounded-2xl border border-clay/30 bg-clay/5 p-5"><p className="eyebrow mb-2 !text-clay">LƯU Ý TRƯỚC KHI ĐỌC</p><h2 className="mb-3 text-lg font-semibold">Lôi / bom mìn</h2><ul className="list-inside list-disc space-y-2 text-sm leading-6">{item.warningTags.map((tag, index) => <li key={`${index}-${tag}`}>{tag}</li>)}</ul></div></section>}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-surface p-5"><p className="eyebrow mb-3">TỔNG QUAN</p><dl className="space-y-3 text-sm">{[["Loại", CONTENT_TYPE_LABELS[item.type] ?? item.type], ["Trạng thái", item.status || "Chưa cập nhật"], ["Cập nhật", new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(item.updatedAt)]].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-ink-muted">{label}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl></div>
          <div className="rounded-2xl bg-paper p-5"><p className="text-sm font-semibold">Đọc cùng cộng đồng</p><p className="mt-1 text-sm leading-6 text-ink-muted">Lưu truyện, theo dõi tiến độ và để lại cảm nhận của bạn.</p><a href="#reading" className="mt-4 inline-flex text-sm font-semibold text-moss">Mở kệ sách →</a></div>
        </aside>
      </div>
      <div id="related" className="scroll-mt-24">{related.length > 0 && <section className="editorial-section"><p className="eyebrow mb-1">CÙNG GU ĐỌC</p><h2 className="mb-4 text-xl font-semibold">Có thể bạn sẽ thích</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{related.map((entry) => <Link key={entry.id} href={`/contents/${entry.id}`} className="group flex gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:bg-paper"><ContentCover src={entry.imageUrl} className="h-20 w-14 shrink-0 rounded-md" /><div className="min-w-0 self-center"><h3 className="line-clamp-3 text-sm font-semibold group-hover:text-moss">{entry.title}</h3><p className="mt-1 truncate text-xs text-ink-muted">{entry.author || "Chưa cập nhật"}</p></div></Link>)}</div></section>}</div>
      <CommunityPanel contentId={item.id} discussionSort={sort.discussion} reviewSort={sort.reviews} />
    </article>
  </div>;
}

function validHttpUrl(value: string | null): string | null {
  if (!value) return null;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.toString() : null; }
  catch { return null; }
}
