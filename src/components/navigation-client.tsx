"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";

export function NavigationClient({ categories, isSignedIn, username }: {
  categories: readonly (readonly [string, string])[];
  isSignedIn: boolean;
  username: string | null;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  return <>
    <nav className="hidden items-center gap-1 lg:flex" aria-label="Điều hướng chính">
      <Link className={`header-link ${pathname === "/" ? "header-link-active" : ""}`} href="/">Trang chủ</Link>
      <details className="relative">
        <summary className="header-link flex cursor-pointer list-none items-center gap-1">Khám phá <ChevronDown className="size-3.5" /></summary>
        <div className="absolute left-0 top-full mt-2 grid w-64 grid-cols-2 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-lg">
          {categories.map(([label, href]) => <Link key={href} href={href} onClick={() => setMobileOpen(false)} className={`menu-link ${pathname === href ? "bg-paper text-moss" : ""}`}>{label}</Link>)}
        </div>
      </details>
    </nav>
    <button type="button" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)} className="ml-auto grid size-10 shrink-0 place-items-center rounded-xl border border-line text-ink lg:hidden">{mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}</button>
    {mobileOpen && <div className="absolute inset-x-0 top-full z-50 border-b border-line bg-surface p-4 shadow-lg lg:hidden">
      <div className="mb-4 grid grid-cols-2 gap-2">{categories.map(([label, href]) => <Link key={href} href={href} onClick={() => setMobileOpen(false)} className={`rounded-xl px-3 py-3 text-sm font-medium ${pathname === href ? "bg-moss/10 text-moss" : "bg-paper text-ink"}`}>{label}</Link>)}</div>
      {isSignedIn ? <div className="flex gap-2"><Link onClick={() => setMobileOpen(false)} className="button-secondary flex-1 justify-center" href="/ke-sach">Kệ sách</Link><Link onClick={() => setMobileOpen(false)} className="button-primary flex-1 justify-center" href={username ? `/u/${username}` : "/tai-khoan"}>Hồ sơ cá nhân</Link></div> : <div className="flex gap-2"><Link onClick={() => setMobileOpen(false)} className="button-secondary flex-1 justify-center" href="/dang-nhap">Đăng nhập</Link><Link onClick={() => setMobileOpen(false)} className="button-primary flex-1 justify-center" href="/dang-ky">Tham gia Junai</Link></div>}
    </div>}
  </>;
}
