"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { purityTagStyle, statusClass } from "@/lib/tag-colors";

type Content = {
  id: string;
  stableKey: string;
  title: string;
  type: string;
  imageUrl: string | null;
  purityTags: string[];
  status: string | null;
  genres: string[];
  warningTags: string[];
  updatedAt: string;
  author: string | null;
  summary: string | null;
};

export const CONTENT_TYPE_LABELS: Record<string, string> = {
  TRUYEN_CHU: "Truyện chữ", MANGA: "Manga", MANHWA: "Manhwa", MANHUA: "Manhua",
  BL_COMIC: "Truyện tranh BL", PHIM_ANIME: "Phim / Anime", DOUJINSHI: "Doujinshi", FANFIC: "Fanfic",
};
const STATUS_OPTIONS = ["Hoàn", "End", "On-going", "On-going dịch", "Chưa có bản dịch", "Drop", "Nhà dịch drop", "Nhà dịch bay màu"];
const TYPE_OPTIONS = Object.entries(CONTENT_TYPE_LABELS);
const norm = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function ContentList({ items, defaultType }: { items: Content[]; defaultType?: string }) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [type, setType] = useState(defaultType ?? "");
  const [status, setStatus] = useState("");
  const [purity, setPurity] = useState<string[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [sort, setSort] = useState("updated");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const options = useMemo(() => ({
    purity: [...new Set(items.flatMap((item) => item.purityTags))].sort(),
    genres: [...new Set(items.flatMap((item) => item.genres))].sort(),
    warnings: [...new Set(items.flatMap((item) => item.warningTags))].sort(),
  }), [items]);

  const filtered = useMemo(() => {
    const q = norm(debouncedQuery);
    const result = items.filter((item) =>
      (!type || item.type === type) &&
      (!status || norm(item.status ?? "") === norm(status)) &&
      (!q || norm(`${item.title} ${item.author ?? ""}`).includes(q)) &&
      (!purity.length || purity.some((tag) => item.purityTags.includes(tag))) &&
      (!genres.length || genres.some((tag) => item.genres.includes(tag))) &&
      (!warnings.length || warnings.some((tag) => item.warningTags.includes(tag)))
    );
    return result.sort((a, b) => sort === "az" ? a.title.localeCompare(b.title, "vi") : sort === "za" ? b.title.localeCompare(a.title, "vi") : sort === "author" ? (a.author ?? "").localeCompare(b.author ?? "", "vi") : Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [items, debouncedQuery, type, status, purity, genres, warnings, sort]);

  const reset = () => { setQuery(""); setDebouncedQuery(""); setType(defaultType ?? ""); setStatus(""); setPurity([]); setGenres([]); setWarnings([]); setSort("updated"); };

  return <section className="space-y-6">
    <FilterBar query={query} setQuery={setQuery} type={type} setType={setType} status={status} setStatus={setStatus} purity={purity} setPurity={setPurity} genres={genres} setGenres={setGenres} warnings={warnings} setWarnings={setWarnings} sort={sort} setSort={setSort} options={options} showType={!defaultType} onReset={reset} />
    <p className="text-sm text-zinc-500">Hiển thị <span className="font-medium text-zinc-900 dark:text-zinc-100">{filtered.length}</span> / {items.length} kết quả</p>
    <ContentGrid items={filtered} />
  </section>;
}

function FilterBar(props: {
  query: string; setQuery: (v: string) => void; type: string; setType: (v: string) => void;
  status: string; setStatus: (v: string) => void; purity: string[]; setPurity: (v: string[]) => void;
  genres: string[]; setGenres: (v: string[]) => void; warnings: string[]; setWarnings: (v: string[]) => void;
  sort: string; setSort: (v: string) => void; options: { purity: string[]; genres: string[]; warnings: string[] };
  showType: boolean; onReset: () => void;
}) {
  const toggle = (values: string[], set: (v: string[]) => void, item: string) => set(values.includes(item) ? values.filter((v) => v !== item) : [...values, item]);
  const checks = (label: string, values: string[], set: (v: string[]) => void, options: string[]) => <details className="min-w-0 rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-700"><summary className="cursor-pointer text-sm font-medium">{label}{values.length ? ` (${values.length})` : ""}</summary><div className="mt-3 max-h-48 space-y-2 overflow-auto">{options.map((option) => <label key={option} className="flex cursor-pointer items-start gap-2 text-sm text-zinc-600 dark:text-zinc-300"><input type="checkbox" checked={values.includes(option)} onChange={() => toggle(values, set, option)} className="mt-0.5 accent-zinc-800" /><span>{option}</span></label>)}</div></details>;
  return <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="sm:col-span-2"><span className="sr-only">Tìm tiêu đề hoặc tác giả</span><input value={props.query} onChange={(e) => props.setQuery(e.target.value)} placeholder="Tìm tiêu đề hoặc tác giả..." className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-zinc-400 dark:border-zinc-700" /></label>
      {props.showType && <select aria-label="Loại nội dung" value={props.type} onChange={(e) => props.setType(e.target.value)} className="rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"><option value="">Tất cả loại</option>{TYPE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
      <select aria-label="Tình trạng" value={props.status} onChange={(e) => props.setStatus(e.target.value)} className="rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"><option value="">Mọi tình trạng</option>{STATUS_OPTIONS.map((value) => <option key={value}>{value}</option>)}</select>
      <select aria-label="Sắp xếp" value={props.sort} onChange={(e) => props.setSort(e.target.value)} className="rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"><option value="updated">Mới cập nhật</option><option value="az">A → Z</option><option value="za">Z → A</option><option value="author">Theo tác giả</option></select>
      {checks("Độ khiết", props.purity, props.setPurity, props.options.purity)}{checks("Thể loại", props.genres, props.setGenres, props.options.genres)}{checks("LÔI/BOM MÌN", props.warnings, props.setWarnings, props.options.warnings)}
      <button type="button" onClick={props.onReset} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium transition-all duration-200 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Xóa bộ lọc</button>
    </div>
  </div>;
}

function ContentGrid({ items }: { items: Content[] }) {
  if (!items.length) return <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">Không tìm thấy nội dung phù hợp.</div>;
  return <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">{items.map((item) => <ContentCard key={item.stableKey || item.id} item={item} />)}</div>;
}

function ContentCard({ item }: { item: Content }) {
  return <Link href={`/contents/${item.id}`} className="group overflow-hidden rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
    <div className="mb-4 aspect-[2/3] overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">{item.imageUrl ? <img src={item.imageUrl} alt={item.title} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-zinc-400">Chưa có ảnh</div>}</div>
    <div className="mb-3 flex flex-wrap gap-2"><span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">{CONTENT_TYPE_LABELS[item.type] ?? item.type}</span>{item.status && <span className={`rounded-full px-2.5 py-1 text-xs ring-1 ring-inset ${statusClass(item.status)}`}>{item.status}</span>}</div>
    <h2 className="mb-2 line-clamp-2 text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100">{item.title}</h2>
    {item.author && <p className="mb-3 line-clamp-1 text-xs text-zinc-500">Tác giả: {item.author}</p>}
    {!!item.purityTags.length && <div className="mb-3 flex flex-wrap gap-1.5">{item.purityTags.slice(0, 3).map((tag) => <span key={tag} style={purityTagStyle(tag)} className="rounded-full px-2 py-1 text-[11px] ring-1 ring-inset">{tag}</span>)}</div>}
    {!!item.genres.length && <div className="flex flex-wrap gap-1.5">{item.genres.slice(0, 3).map((genre) => <span key={genre} className="rounded-full border border-zinc-200 px-2 py-1 text-[11px] text-zinc-500 dark:border-zinc-700">{genre}</span>)}</div>}
  </Link>;
}
