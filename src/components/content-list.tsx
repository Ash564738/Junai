import Link from "next/link";
import { purityTagStyle, statusClass } from "@/lib/tag-colors";
import { ContentCover } from "@/components/content-cover";

type Content = {
  id: string;
  title: string;
  type: string;
  imageUrl: string | null;
  purityTags: string[];
  status: string | null;
  genres: string[];
  author: string | null;
};

export const CONTENT_TYPE_LABELS: Record<string, string> = {
  TRUYEN_CHU: "Truyện chữ",
  MANGA: "Manga",
  MANHWA: "Manhwa",
  MANHUA: "Manhua",
  BL_COMIC: "Truyện tranh BL",
  PHIM_ANIME: "Phim / Anime",
  DOUJINSHI: "Doujinshi",
  FANFIC: "Fanfic",
};

export function ContentList({ items }: { items: Content[] }) {
  if (!items.length) {
    return <div className="rounded-xl border border-dashed border-line bg-surface p-10 text-center text-sm text-ink-muted">Không tìm thấy nội dung phù hợp. Hãy thử từ khóa hoặc bộ lọc khác.</div>;
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {items.map((item) => (
        <Link key={item.id} href={`/contents/${item.id}`} className="group overflow-hidden rounded-3xl border border-line bg-surface p-4 transition-colors hover:border-moss sm:p-5">
          <ContentCover
            src={item.imageUrl}
            alt={item.title}
            className="mb-4 aspect-[2/3] rounded-lg"
            imageClassName="transition-transform duration-200 group-hover:scale-[1.02]"
          />
          <div className="mb-3 flex flex-wrap gap-2">
            <span className="rounded-full bg-paper px-2.5 py-1 text-xs text-ink-muted">{CONTENT_TYPE_LABELS[item.type] ?? item.type}</span>
            {item.status && <span className={`rounded-full px-2.5 py-1 text-xs ring-1 ring-inset ${statusClass(item.status)}`}>{item.status}</span>}
          </div>
          <h2 className="mb-2 line-clamp-2 text-sm font-semibold leading-snug text-ink">{item.title}</h2>
          {item.author && <p className="mb-3 line-clamp-1 text-xs text-ink-muted">Tác giả: {item.author}</p>}
          {!!item.purityTags.length && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {item.purityTags.slice(0, 3).map((tag) => <span key={tag} style={purityTagStyle(tag)} className="rounded-full px-2 py-1 text-[11px] ring-1 ring-inset">{tag}</span>)}
            </div>
          )}
          {!!item.genres.length && (
            <div className="flex flex-wrap gap-1.5">
              {item.genres.slice(0, 3).map((genre) => <span key={genre} className="rounded-full border border-line px-2 py-1 text-[11px] text-ink-muted">{genre}</span>)}
            </div>
          )}
        </Link>
      ))}
    </div>
  );
}
