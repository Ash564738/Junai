"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { markNotificationsRead } from "@/app/actions/community";

type NotificationItem = { id: string; contentId: string; contentTitle: string; actorName: string; createdAt: string; read: boolean };

export function NotificationMenu({ items, unread }: { items: NotificationItem[]; unread: number }) {
  return <details className="relative">
    <summary aria-label={`Thông báo${unread ? `, ${unread} chưa đọc` : ""}`} className="relative grid size-10 cursor-pointer list-none place-items-center rounded-xl text-ink-muted hover:bg-paper hover:text-ink"><Bell className="size-5" />{unread > 0 && <span className="absolute right-1 top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-moss px-1 text-[10px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}</summary>
    <div className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-2 shadow-lg">
      <div className="flex items-center justify-between px-3 py-2"><strong className="text-sm">Thông báo</strong>{unread > 0 && <form action={markNotificationsRead}><button className="text-xs font-semibold text-moss">Đánh dấu đã đọc</button></form>}</div>
      {items.length ? items.map((item) => <Link key={item.id} href={`/contents/${item.contentId}#discussion`} className={`block rounded-xl px-3 py-3 text-sm hover:bg-paper ${!item.read ? "bg-moss/5" : ""}`}><span className="font-semibold">{item.actorName}</span> đã phản hồi trong <span className="font-medium">{item.contentTitle}</span><span className="mt-1 block text-xs text-ink-muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))}</span></Link>) : <p className="px-3 py-5 text-sm text-ink-muted">Chưa có thông báo mới.</p>}
    </div>
  </details>;
}
