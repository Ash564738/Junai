import prisma from "@/lib/prisma";
import { ContentList } from "@/components/content-list";

const CONTENT_TYPE_LABELS: Record<string, string> = { TRUYEN_CHU: "Truyện chữ", MANGA: "Manga", MANHWA: "Manhwa", MANHUA: "Manhua", BL_COMIC: "Truyện tranh BL", PHIM_ANIME: "Phim / Anime", DOUJINSHI: "Doujinshi", FANFIC: "Fanfic" };

export { CONTENT_TYPE_LABELS };
export function badgeClass(type: string) { return type === 'TRUYEN_CHU' ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' : 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'; }

type SearchParamsLike = Record<string, string | string[] | undefined>;
type ContentBrowserProps = { title: string; description: string; searchParams?: SearchParamsLike; defaultType?: string };

export async function ContentBrowser({ title, description, defaultType }: ContentBrowserProps) {
  const [items, totalCount] = await Promise.all([
    prisma.content.findMany({
      where: defaultType ? { type: defaultType } : undefined,
      orderBy: { updatedAt: "desc" },
      select: { id: true, stableKey: true, title: true, type: true, imageUrl: true, purityTags: true, status: true, genres: true, warningTags: true, updatedAt: true, author: true, summary: true },
    }),
    prisma.content.count({ where: defaultType ? { type: defaultType } : undefined }),
  ]);
  const latest = items[0]?.updatedAt;
  const lastUpdated = latest ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(latest) : "Chưa có dữ liệu";
  return <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
    <header className="mb-6"><h1 className="mb-4 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">{title}</h1><p className="text-base text-zinc-500">{description}</p></header>
    <div className="grid gap-4 sm:grid-cols-3"><StatCard label="Tổng nội dung" value={totalCount} /><StatCard label="Loại nội dung" value={defaultType ? CONTENT_TYPE_LABELS[defaultType] ?? defaultType : "Tổng hợp"} /><StatCard label="Cập nhật gần nhất" value={lastUpdated} /></div>
    <ContentList items={items.map((item) => ({ ...item, updatedAt: item.updatedAt.toISOString(), summary: item.summary }))} defaultType={defaultType} />
  </main>;
}
function StatCard({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"><p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p><p className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{value}</p></div>;
}
