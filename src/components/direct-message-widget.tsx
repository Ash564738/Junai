"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ArrowLeft, ArrowUpRight, MessageCircle, Send, X } from "lucide-react";
import { loadDirectMessageWidget, sendDirectMessage } from "@/app/actions/direct-messages";

type WidgetData = Awaited<ReturnType<typeof loadDirectMessageWidget>>;

export function DirectMessageWidget({ isSignedIn }: { isSignedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<WidgetData | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const username = data?.selected?.username;
    if (!open || !isSignedIn || !username) return;
    const interval = window.setInterval(async () => {
      try {
        setData(await loadDirectMessageWidget(username));
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Không tải được tin nhắn.");
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [data?.selected?.username, isSignedIn, open]);

  async function load(username?: string) {
    setLoading(true);
    setError("");
    try {
      setData(await loadDirectMessageWidget(username));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không tải được tin nhắn.");
    } finally {
      setLoading(false);
    }
  }

  function show() {
    setOpen(true);
    if (!isSignedIn || data || loading) return;
    const username = new URLSearchParams(window.location.search).get("voi") ?? undefined;
    void load(username);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data?.selected || !draft.trim()) return;
    const formData = new FormData();
    formData.set("username", data.selected.username);
    formData.set("text", draft);
    startTransition(async () => {
      try {
        await sendDirectMessage(formData);
        setDraft("");
        await load(data.selected?.username);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Không gửi được tin nhắn.");
      }
    });
  }

  return <div className="fixed bottom-4 right-4 z-[60]">
    {open && <section aria-label="Tin nhắn riêng" className="mb-3 flex h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl">
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          {data?.selected && <button type="button" onClick={() => void load()} aria-label="Quay lại danh sách" className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-paper"><ArrowLeft className="size-4" /></button>}
          <div className="min-w-0"><p className="eyebrow">JUNAI</p><h2 className="truncate text-sm font-semibold">{data?.selected?.displayName ?? "Tin nhắn riêng"}</h2></div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link href={data?.selected ? `/tin-nhan?voi=${encodeURIComponent(data.selected.username)}` : "/tin-nhan"} aria-label="Mở tin nhắn toàn trang" title="Mở toàn trang" className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-paper hover:text-moss"><ArrowUpRight className="size-4" /></Link>
          <button type="button" onClick={() => setOpen(false)} aria-label="Đóng tin nhắn" className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-paper"><X className="size-4" /></button>
        </div>
      </header>
      {!isSignedIn ? <div className="grid flex-1 place-items-center p-6 text-center"><div><MessageCircle className="mx-auto size-8 text-moss" /><p className="mt-3 text-sm text-ink-muted">Đăng nhập để trò chuyện riêng.</p><Link href="/dang-nhap?next=%2Ftin-nhan" className="button-primary mt-4">Đăng nhập</Link></div></div>
        : loading ? <div className="grid flex-1 place-items-center text-sm text-ink-muted">Đang tải tin nhắn…</div>
          : data?.selected ? <>
            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              {data.selected.messages.length ? data.selected.messages.map((message) => <div key={message.id} className={`flex ${message.senderId === data.userId ? "justify-end" : "justify-start"}`}>
                <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-5 ${message.senderId === data.userId ? "bg-moss text-white" : "bg-paper text-ink"}`}>{message.text}</p>
              </div>) : <div className="grid h-full min-h-32 place-items-center text-center text-sm text-ink-muted">Hãy gửi lời chào đầu tiên.</div>}
            </div>
            {data.selected.blocked ? <p className="border-t border-line p-3 text-center text-xs text-ink-muted">Bạn không thể gửi tin nhắn trong cuộc trò chuyện này.</p> : <form onSubmit={submit} className="flex items-end gap-2 border-t border-line p-3">
              <label className="min-w-0 flex-1"><span className="sr-only">Tin nhắn</span><textarea value={draft} onChange={(event) => setDraft(event.target.value)} required maxLength={2000} rows={2} placeholder="Viết tin nhắn…" className="field max-h-24 min-h-11 resize-y" /></label>
              <button disabled={pending || !draft.trim()} className="button-primary !min-h-11 !px-3" aria-label="Gửi tin nhắn"><Send className="size-4" /></button>
            </form>}
          </> : data ? <div className="flex-1 overflow-y-auto">
            {data.conversations.length ? data.conversations.map((conversation) => <button key={conversation.username} type="button" onClick={() => void load(conversation.username)} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left hover:bg-paper">
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-paper font-semibold text-moss">{conversation.avatarUrl ? <img src={conversation.avatarUrl} alt="" className="size-full object-cover" /> : conversation.displayName.slice(0, 1).toUpperCase()}</span>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{conversation.displayName}</span><span className="mt-1 block truncate text-xs text-ink-muted">{conversation.latestText || "Chưa có tin nhắn"}</span></span>
            </button>) : <div className="grid h-full min-h-48 place-items-center p-6 text-center"><div><MessageCircle className="mx-auto size-7 text-moss/70" /><p className="mt-3 text-sm text-ink-muted">Chưa có cuộc trò chuyện. Mở hồ sơ bạn đọc để bắt đầu.</p></div></div>}
          </div> : <div className="grid flex-1 place-items-center text-sm text-ink-muted">Đang chờ…</div>}
      {error && <p role="status" className="border-t border-line px-3 py-2 text-xs text-danger">{error}</p>}
    </section>}
    <button type="button" onClick={open ? () => setOpen(false) : show} aria-label={open ? "Đóng tin nhắn" : "Mở tin nhắn"} aria-expanded={open} className="ml-auto grid size-14 place-items-center rounded-full bg-moss text-white shadow-lg transition-transform hover:scale-105 hover:bg-moss/90">
      {open ? <X className="size-6" /> : <MessageCircle className="size-6" />}
    </button>
  </div>;
}
