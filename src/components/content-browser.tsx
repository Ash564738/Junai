import prisma from "@/lib/prisma";
import { ContentList } from "@/components/content-list";

const CONTENT_TYPE_LABELS: Record<string, string> = { TRUYEN_CHU: "Truyện chữ", MANGA: "Manga", MANHWA: "Manhwa", MANHUA: "Manhua", BL_COMIC: "Truyện tranh BL", PHIM_ANIME: "Phim / Anime", DOUJINSHI: "Doujinshi", FANFIC: "Fanfic" };

export { CONTENT_TYPE_LABELS };
export function badgeClass(type: string) { return type === 'TRUYEN_CHU' ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' : 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'; }

type SearchParamsLike = Record<string, string | string[] | undefined>;
type ContentBrowserProps = { title: string; description: string; searchParams?: SearchParamsLike; defaultType?: string };

export async function ContentBrowser({ title, description, defaultType, searchParams }: ContentBrowserProps) {
  const rawQuery = searchParams?.q;
  const initialQuery = (Array.isArray(rawQuery) ? rawQuery[0] : rawQuery)?.trim() ?? "";
  const [items, totalCount] = await Promise.all([
    prisma.content.findMany({
      where: defaultType ? { type: defaultType } : undefined,
      orderBy: { updatedAt: "desc" },
      select: { id: true, stableKey: true, title: true, type: true, imageUrl: true, purityTags: true, status: true, genres: true, updatedAt: true, author: true, summary: true, _count: { select: { reviews: true, readingStatuses: true } } },
    }),
    prisma.content.count({ where: defaultType ? { type: defaultType } : undefined }),
  ]);
  const latest = items[0]?.updatedAt;
  const lastUpdated = latest ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(latest) : "Chưa có dữ liệu";
  return <section className="space-y-6">
    <header className="mb-6 border-b border-line pb-6"><p className="eyebrow mb-2">THƯ VIỆN JUNAI</p><h1 className="mb-3 text-3xl font-semibold tracking-tight">{title}</h1><p className="max-w-3xl text-sm leading-6 text-ink-muted">{description}</p><p className="mt-4 text-xs text-ink-muted">{totalCount.toLocaleString("vi-VN")} tác phẩm{latestAt(latest) ? ` · cập nhật ${lastUpdated}` : ""}</p></header>
    <ContentList items={items.map((item) => ({ id: item.id, stableKey: item.stableKey, title: item.title, type: item.type, imageUrl: item.imageUrl, purityTags: item.purityTags, status: item.status, genres: item.genres, updatedAt: item.updatedAt.toISOString(), author: item.author, summary: item.summary, popularity: item._count.reviews + item._count.readingStatuses * 2 }))} defaultType={defaultType} initialQuery={initialQuery} />
  </section>;
}
function latestAt(date: Date | undefined) { return date ? date : null; }
