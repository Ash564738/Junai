"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: `Junai · ${title}`, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    } catch { /* User closed the native share dialog. */ }
  }
  return <button type="button" onClick={share} className="button-secondary"><Share2 className="mr-2 size-4" />{copied ? "Đã chép liên kết" : "Chia sẻ"}</button>;
}

export function CoverImage({ src, title }: { src: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  return <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-paper">{src && !failed ? <img src={src} alt={`Bìa ${title}`} onError={() => setFailed(true)} className="h-full w-full object-cover" /> : <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-moss"><span className="grid size-12 place-items-center rounded-full bg-moss/10 text-xl font-semibold">J</span><span className="text-sm font-medium">Bìa đang cập nhật</span></div>}</div>;
}

export function ExpandableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 620;
  return <><p className={`whitespace-pre-wrap break-words text-sm leading-7 text-ink-muted ${long && !expanded ? "line-clamp-8" : ""}`}>{text}</p>{long && <button type="button" onClick={() => setExpanded(!expanded)} className="mt-3 text-sm font-semibold text-moss">{expanded ? "Thu gọn" : "Xem thêm"}</button>}</>;
}
