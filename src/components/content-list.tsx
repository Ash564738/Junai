"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { purityTagStyle, statusClass } from "@/lib/tag-colors";
import { normalizeGenreKey } from "@/lib/genre-cleaner";

type Content = {
  id: string;
  stableKey: string;
  title: string;
  type: string;
  imageUrl: string | null;
  purityTags: string[];
  status: string | null;
  genres: string[];
  updatedAt: string;
  author: string | null;
  summary: string | null;
  popularity?: number;
};

type FilterOption = { value: string; label: string };

export const CONTENT_TYPE_LABELS: Record<string, string> = {
  TRUYEN_CHU: "Truyện chữ", MANGA: "Manga", MANHWA: "Manhwa", MANHUA: "Manhua",
  BL_COMIC: "Truyện tranh BL", PHIM_ANIME: "Phim / Anime", DOUJINSHI: "Doujinshi", FANFIC: "Fanfic",
};

const STATUS_OPTIONS = ["Hoàn", "End", "On-going", "On-going dịch", "Chưa có bản dịch", "Drop", "Nhà dịch drop", "Nhà dịch bay màu"];
const TYPE_OPTIONS = Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => ({ value, label }));
const norm = normalizeGenreKey;

function uniqueOptions(values: string[]): FilterOption[] {
  const unique = new Map<string, string>();
  for (const value of values) {
    const label = value.trim();
    const key = norm(label);
    if (key && !unique.has(key)) unique.set(key, label);
  }
  return [...unique].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "vi"));
}

export function ContentList({ items, defaultType, initialQuery = "" }: { items: Content[]; defaultType?: string; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [type, setType] = useState(defaultType ?? "");
  const [status, setStatus] = useState("");
  const [purity, setPurity] = useState<string[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [authors, setAuthors] = useState<string[]>([]);
  const [sort, setSort] = useState("updated");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const options = useMemo(() => ({
    purity: uniqueOptions(items.flatMap((item) => item.purityTags)),
    genres: uniqueOptions(items.flatMap((item) => item.genres)),
    authors: uniqueOptions(items.flatMap((item) => item.author ? [item.author] : [])),
    statuses: uniqueOptions([...STATUS_OPTIONS, ...items.flatMap((item) => item.status ? [item.status] : [])]),
  }), [items]);

  const filtered = useMemo(() => {
    const q = norm(debouncedQuery);
    const result = items.filter((item) =>
      (!type || item.type === type) &&
      (!status || norm(item.status ?? "") === norm(status)) &&
      (!q || norm(`${item.title} ${item.author ?? ""} ${item.type} ${item.status ?? ""} ${item.genres.join(" ")} ${item.purityTags.join(" ")} ${item.summary ?? ""}`).includes(q)) &&
      (!purity.length || purity.some((tag) => item.purityTags.some((itemTag) => norm(itemTag) === norm(tag)))) &&
      (!genres.length || genres.some((tag) => item.genres.some((itemTag) => norm(itemTag) === norm(tag)))) &&
      (!authors.length || (item.author !== null && authors.includes(norm(item.author))))
    );
    return result.sort((a, b) => sort === "az" ? a.title.localeCompare(b.title, "vi") : sort === "za" ? b.title.localeCompare(a.title, "vi") : sort === "author" ? (a.author ?? "").localeCompare(b.author ?? "", "vi") : sort === "popular" ? (b.popularity ?? 0) - (a.popularity ?? 0) : Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [items, debouncedQuery, type, status, purity, genres, authors, sort]);

  const reset = () => {
    setQuery(""); setDebouncedQuery(""); setType(defaultType ?? ""); setStatus("");
    setPurity([]); setGenres([]); setAuthors([]); setSort("updated");
  };

  return <section className="space-y-6">
    <FilterBar
      query={query} setQuery={setQuery} type={type} setType={setType} status={status} setStatus={setStatus}
      purity={purity} setPurity={setPurity} genres={genres} setGenres={setGenres}
      authors={authors} setAuthors={setAuthors} sort={sort} setSort={setSort} options={options}
      showType={!defaultType} onReset={reset}
    />
    <p className="text-sm text-ink-muted">Hiển thị <span className="font-semibold text-ink">{filtered.length}</span> / {items.length} kết quả</p>
    <ContentGrid items={filtered} />
  </section>;
}

function FilterBar(props: {
  query: string; setQuery: (value: string) => void; type: string; setType: (value: string) => void;
  status: string; setStatus: (value: string) => void; purity: string[]; setPurity: (value: string[]) => void;
  genres: string[]; setGenres: (value: string[]) => void; authors: string[]; setAuthors: (value: string[]) => void;
  sort: string; setSort: (value: string) => void;
  options: { purity: FilterOption[]; genres: FilterOption[]; authors: FilterOption[]; statuses: FilterOption[] };
  showType: boolean; onReset: () => void;
}) {
  const controls = <>
    {props.showType && <select aria-label="Loại nội dung" value={props.type} onChange={(event) => props.setType(event.target.value)} className="field min-w-0"><option value="">Tất cả loại</option>{TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
    <select aria-label="Tình trạng" value={props.status} onChange={(event) => props.setStatus(event.target.value)} className="field min-w-0"><option value="">Mọi tình trạng</option>{props.options.statuses.map((option) => <option key={option.value} value={option.label}>{option.label}</option>)}</select>
    <select aria-label="Sắp xếp" value={props.sort} onChange={(event) => props.setSort(event.target.value)} className="field min-w-0"><option value="updated">Mới cập nhật</option><option value="popular">Phổ biến</option><option value="az">A → Z</option><option value="za">Z → A</option><option value="author">Theo tác giả</option></select>
    <FilterPopover label="Độ khiết" selected={props.purity} options={props.options.purity} onChange={props.setPurity} />
    <FilterPopover label="Thể loại" selected={props.genres} options={props.options.genres} onChange={props.setGenres} />
    <FilterPopover label="Tác giả" selected={props.authors} options={props.options.authors} onChange={props.setAuthors} />
  </>;
  return <div className="relative z-20 rounded-2xl border border-line bg-surface p-4">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="sm:col-span-2"><span className="sr-only">Tìm tiêu đề, tác giả, thể loại hoặc tags</span><input value={props.query} onChange={(event) => props.setQuery(event.target.value)} placeholder="Tìm truyện, tác giả, thể loại…" className="field" /></label>
      <details className="group sm:hidden"><summary className="flex min-h-11 list-none cursor-pointer items-center justify-between rounded-xl border border-line px-3 text-sm font-medium">Bộ lọc & sắp xếp <ChevronDown className="size-4 text-ink-muted transition-transform group-open:rotate-180" /></summary><div className="mt-3 grid grid-cols-2 gap-3">{controls}<button type="button" onClick={props.onReset} className="button-secondary col-span-2 justify-center">Xóa bộ lọc</button></div></details>
      <div className="hidden sm:contents">{controls}<button type="button" onClick={props.onReset} className="button-secondary justify-center">Xóa bộ lọc</button></div>
    </div>
  </div>;
}

function FilterPopover({ label, selected, options, onChange }: {
  label: string; selected: string[]; options: FilterOption[]; onChange: (values: string[]) => void;
}) {
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  return <details className="group relative min-w-0">
    <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
      <span className="truncate">{label}{selected.length ? ` (${selected.length})` : ""}</span>
      <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-180" />
    </summary>
    <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-3 shadow-lg">
      {options.length ? <div className="space-y-1">{options.map((option) => <label key={option.value} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-sm text-ink-muted hover:bg-paper"><input type="checkbox" checked={selected.includes(option.value)} onChange={() => toggle(option.value)} className="mt-0.5 accent-moss" /><span>{option.label}</span></label>)}</div> : <p className="px-2 py-2 text-sm text-ink-muted">Chưa có lựa chọn</p>}
    </div>
  </details>;
}

function ContentGrid({ items }: { items: Content[] }) {
  if (!items.length) return <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center text-sm text-ink-muted">Không tìm thấy nội dung phù hợp. Hãy thử từ khóa hoặc bộ lọc khác.</div>;
  return <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">{items.map((item) => <ContentCard key={item.id} item={item} />)}</div>;
}

function ContentCard({ item }: { item: Content }) {
  return <Link href={`/contents/${item.id}`} className="group overflow-hidden rounded-2xl border border-line bg-surface p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-4">
    <Cover src={item.imageUrl} title={item.title} />
    <div className="mb-3 flex flex-wrap gap-2"><span className="rounded-full bg-paper px-2.5 py-1 text-xs text-ink-muted">{CONTENT_TYPE_LABELS[item.type] ?? item.type}</span>{item.status && <span className={`rounded-full px-2.5 py-1 text-xs ring-1 ring-inset ${statusClass(item.status)}`}>{item.status}</span>}</div>
    <h2 className="mb-2 line-clamp-2 text-sm font-semibold leading-snug text-ink">{item.title}</h2>
    {item.author && <p className="mb-3 line-clamp-1 text-xs text-ink-muted">Tác giả: {item.author}</p>}
    {!!item.purityTags.length && <div className="mb-3 flex flex-wrap gap-1.5">{item.purityTags.slice(0, 3).map((tag) => <span key={tag} style={purityTagStyle(tag)} className="rounded-full px-2 py-1 text-[11px] ring-1 ring-inset">{tag}</span>)}</div>}
    {!!item.genres.length && <div className="flex flex-wrap gap-1.5">{item.genres.slice(0, 3).map((genre) => <span key={genre} className="rounded-full border border-line px-2 py-1 text-[11px] text-ink-muted">{genre}</span>)}</div>}
  </Link>;
}

function Cover({ src, title }: { src: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return <div className="mb-4 aspect-[2/3] overflow-hidden rounded-xl bg-paper">{src && !failed ? <img src={src} alt={title} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]" /> : <div className="flex h-full flex-col items-center justify-center gap-2 text-moss"><span className="grid size-10 place-items-center rounded-full bg-moss/10 font-semibold">J</span><span className="text-xs">Bìa đang cập nhật</span></div>}</div>;
}
