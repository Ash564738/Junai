// src/components/site-navbar.tsx
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions/auth";

const NAV_ITEMS = [
  { label: "Trang chủ", href: "/" },
  { label: "Truyện chữ", href: "/truyen-chu" },
  { label: "Manga", href: "/manga" },
  { label: "Manhwa", href: "/manhwa" },
  { label: "Manhua", href: "/manhua" },
  { label: "BL", href: "/truyen-tranh-bl" },
  { label: "Anime", href: "/phim-anime" },
  { label: "Doujinshi", href: "/doujinshi" },
  { label: "Fanfic", href: "/fanfic" },
] as const;

export default async function SiteNavbar() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <header className="sticky top-0 z-50 border-b border-zinc-200 bg-white/90 backdrop-blur">
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" className="text-lg font-bold tracking-tight text-zinc-900">
            Junai
          </Link>
          <nav className="flex items-center gap-1 overflow-x-auto text-sm">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
              >
                {item.label}
              </Link>
            ))}
            {user ? <>
              <Link href="/ke-sach" className="ml-2 whitespace-nowrap rounded-lg px-3 py-2 text-zinc-600 hover:bg-zinc-100">Kệ sách</Link>
              <form action={signOut}><button className="whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-2 font-medium text-white">Đăng xuất</button></form>
            </> : <>
              <Link href="/dang-nhap" className="ml-2 whitespace-nowrap rounded-lg px-3 py-2 text-zinc-600 hover:bg-zinc-100">Đăng nhập</Link>
              <Link href="/dang-ky" className="whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-2 font-medium text-white">Tham gia</Link>
            </>}
          </nav>
        </div>
      </div>
    </header>
  );
}
