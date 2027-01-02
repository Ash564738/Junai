"use client";

import Link from "next/link";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Result = { id: string; title: string; author: string | null; type: string; imageUrl: string | null };
const HISTORY_KEY = "junai-search-history-v1";

export function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Result[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]").slice(0, 6)); } catch { setHistory([]); }
  }, []);
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (query.trim().length < 2) { setItems([]); return; }
      setBusy(true);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        const data = await response.json();
        setItems(Array.isArray(data.items) ? data.items : []);
      } catch { setItems([]); }
      finally { setBusy(false); }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, []);

  function remember(value: string) {
    const next = [value.trim(), ...history.filter((entry) => entry.toLocaleLowerCase() !== value.trim().toLocaleLowerCase())].slice(0, 6);
    setHistory(next);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  }
  const showSuggestions = open && (query.trim().length >= 2 || history.length > 0);

  return <div ref={root} className="relative w-full max-w-md">
    <form action="/tim-kiem" className="relative" onSubmit={() => query.trim() && remember(query)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
      <input name="q" value={query} onFocus={() => setOpen(true)} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm truyện, tác giả, thể loại…" aria-label="Tìm kiếm toàn bộ Junai" autoComplete="off" className="h-10 w-full rounded-xl border border-line bg-canvas pl-9 pr-9 text-sm outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/15" />
      {query && <button type="button" onClick={() => { setQuery(""); setItems([]); }} aria-label="Xóa tìm kiếm" className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-ink-muted hover:bg-paper"><X className="size-4" /></button>}
    </form>
    {showSuggestions && <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-line bg-surface p-2 shadow-lg">
      {query.trim().length >= 2 ? <>
        {busy && <p className="px-3 py-2 text-sm text-ink-muted">Đang tìm…</p>}
        {!busy && !items.length && <p className="px-3 py-3 text-sm text-ink-muted">Không có gợi ý phù hợp.</p>}
        {items.map((item) => <Link onClick={() => { remember(query); setOpen(false); }} key={item.id} href={`/contents/${item.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-paper">
          <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-paper text-xs text-ink-muted">{item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover" /> : "J"}</div>
          <span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{item.title}</span><span className="block truncate text-xs text-ink-muted">{item.author || item.type}</span></span>
        </Link>)}
        <Link href={`/tim-kiem?q=${encodeURIComponent(query)}`} onClick={() => { remember(query); setOpen(false); }} className="mt-1 block rounded-xl px-3 py-2 text-sm font-semibold text-moss hover:bg-paper">Xem tất cả kết quả →</Link>
      </> : <>
        <div className="flex items-center justify-between px-3 py-2"><span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Tìm gần đây</span><button type="button" onClick={() => { setHistory([]); localStorage.removeItem(HISTORY_KEY); }} className="text-xs font-medium text-moss">Xóa lịch sử</button></div>
        {history.map((entry) => <button type="button" key={entry} onClick={() => setQuery(entry)} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-paper">{entry}</button>)}
      </>}
    </div>}
  </div>;
}
