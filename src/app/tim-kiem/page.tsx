import prisma from "@/lib/prisma";
import { ContentList } from "@/components/content-list";

export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q?.trim().slice(0, 100) ?? "";
  const items = query.length >= 2 ? await prisma.content.findMany({
    where: { OR: [
      { title: { contains: query, mode: "insensitive" } },
      { author: { contains: query, mode: "insensitive" } },
      { status: { contains: query, mode: "insensitive" } },
      { genres: { has: query } }, { purityTags: { has: query } }, { warningTags: { has: query } },
    ] },
    orderBy: { updatedAt: "desc" },
    select: { id: true, stableKey: true, title: true, type: true, imageUrl: true, purityTags: true, status: true, genres: true, updatedAt: true, author: true, summary: true, _count: { select: { reviews: true, readingStatuses: true } } },
    take: 300,
  }) : [];
  return <section className="space-y-6">
    <header className="mb-6"><p className="eyebrow mb-2">THƯ VIỆN JUNAI</p><h1 className="mb-3 text-3xl font-semibold tracking-tight">Kết quả tìm kiếm</h1><p className="text-ink-muted">{query ? <>Từ khóa <strong className="text-ink">“{query}”</strong> · {items.length} kết quả</> : "Nhập ít nhất 2 ký tự để tìm truyện, tác giả hoặc thể loại."}</p></header>
    <ContentList items={items.map((item) => ({ id: item.id, stableKey: item.stableKey, title: item.title, type: item.type, imageUrl: item.imageUrl, purityTags: item.purityTags, status: item.status, genres: item.genres, updatedAt: item.updatedAt.toISOString(), author: item.author, summary: item.summary, popularity: item._count.reviews + item._count.readingStatuses * 2 }))} initialQuery={query} />
  </section>;
}
