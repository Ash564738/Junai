import Link from "next/link";
import prisma from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions/auth";
import { GlobalSearch } from "@/components/global-search";
import { NavigationClient } from "@/components/navigation-client";
import { ensureProfile } from "@/lib/profile";
import { NotificationMenu } from "@/components/notification-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { BookHeart, Bookmark } from "lucide-react";
import { DirectMessageWidget } from "@/components/direct-message-widget";

const categories = [
  ["Truyện chữ", "/truyen-chu"], ["Manga", "/manga"], ["Manhwa", "/manhwa"], ["Manhua", "/manhua"],
  ["Truyện tranh BL", "/truyen-tranh-bl"], ["Phim / Anime", "/phim-anime"], ["Doujinshi", "/doujinshi"], ["Fanfic", "/fanfic"],
] as const;

export default async function SiteNavbar() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const profile = user ? await ensureProfile(user) : null;
  const notifications = user ? await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5, include: { content: { select: { title: true } } } }) : [];
  const actors = user && notifications.length ? await prisma.profile.findMany({ where: { userId: { in: [...new Set(notifications.map((item) => item.actorId))] } }, select: { userId: true, displayName: true } }) : [];
  const actorNames = new Map(actors.map((actor) => [actor.userId, actor.displayName]));
  return <>
    <header className="site-header sticky top-0 z-50 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Junai, về trang chủ">
          <BookHeart aria-hidden="true" className="size-7 text-moss" />
          <span className="text-lg font-semibold tracking-tight text-ink">Junai</span>
        </Link>
        <NavigationClient categories={categories} isSignedIn={Boolean(user)} username={profile?.username ?? null} />
        <div className="hidden min-w-0 flex-1 justify-end md:flex"><GlobalSearch /></div>
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <ThemeToggle />
          {user ? <>
            <NotificationMenu unread={notifications.filter((item) => !item.readAt).length} items={notifications.map((item) => ({ id: item.id, contentId: item.contentId, contentTitle: item.content.title, actorName: actorNames.get(item.actorId) ?? "Bạn đọc", createdAt: item.createdAt.toISOString(), read: Boolean(item.readAt) }))} />
            <Link href="/ke-sach" aria-label="Kệ sách" title="Kệ sách" className="header-link !px-3"><Bookmark aria-hidden="true" className="size-4" /></Link>
            <details className="relative">
              <summary aria-label="Menu tài khoản" className="flex cursor-pointer list-none items-center gap-2 rounded-xl p-1.5 hover:bg-paper">
                {profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" className="size-8 rounded-full object-cover" /> : <span className="grid size-8 place-items-center rounded-full bg-paper text-sm font-semibold text-moss">{(profile?.displayName ?? user.email ?? "J").slice(0, 1).toUpperCase()}</span>}
                <span className="max-w-28 truncate text-sm font-medium text-ink">{profile?.displayName ?? "Tài khoản"}</span>
              </summary>
              <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-line bg-surface p-2 shadow-lg">
                <Link href={profile ? `/u/${profile.username}` : "/tai-khoan"} className="menu-link">Hồ sơ cá nhân</Link>
                <Link href="/tai-khoan" className="menu-link">Cài đặt tài khoản</Link>
                <form action={signOut}><button className="menu-link w-full text-left text-danger">Đăng xuất</button></form>
              </div>
            </details>
          </> : <><Link href="/dang-nhap" className="header-link">Đăng nhập</Link><Link href="/dang-ky" className="button-primary !px-3 !py-2">Tham gia</Link></>}
        </div>
      </div>
      <div className="border-t border-line px-4 py-2 md:hidden"><GlobalSearch /></div>
      <div className="flex items-center justify-between border-t border-line px-4 py-1 md:hidden">
        <ThemeToggle />
        {user && <div className="flex items-center justify-end gap-2">
          <NotificationMenu unread={notifications.filter((item) => !item.readAt).length} items={notifications.map((item) => ({ id: item.id, contentId: item.contentId, contentTitle: item.content.title, actorName: actorNames.get(item.actorId) ?? "Bạn đọc", createdAt: item.createdAt.toISOString(), read: Boolean(item.readAt) }))} />
          <Link href="/ke-sach" aria-label="Kệ sách" title="Kệ sách" className="header-link !min-h-9 !px-3"><Bookmark aria-hidden="true" className="size-4" /></Link>
          <Link href={profile ? `/u/${profile.username}` : "/tai-khoan"} className="header-link !min-h-9">Hồ sơ</Link>
          <form action={signOut}><button className="header-link !min-h-9 text-danger">Đăng xuất</button></form>
        </div>}
      </div>
    </header>
    <DirectMessageWidget isSignedIn={Boolean(user)} />
  </>;
}
