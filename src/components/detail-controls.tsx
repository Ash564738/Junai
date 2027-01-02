"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { ContentCover } from "@/components/content-cover";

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
  return <ContentCover src={src} alt={`Bìa ${title}`} className="aspect-[2/3] rounded-2xl" loading="eager" />;
}

export function ExpandableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 620;
  return <><p className={`whitespace-pre-wrap break-words text-sm leading-7 text-ink-muted ${long && !expanded ? "line-clamp-8" : ""}`}>{text}</p>{long && <button type="button" onClick={() => setExpanded(!expanded)} className="mt-3 text-sm font-semibold text-moss">{expanded ? "Thu gọn" : "Xem thêm"}</button>}</>;
}
