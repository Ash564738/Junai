// src/app/layout.tsx
import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import Script from "next/script";
import Link from "next/link";
import "./globals.css";
import SiteNavbar from "@/components/site-navbar";

const beVietnamPro = Be_Vietnam_Pro({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "vietnamese"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Junai",
  description: "Khám phá truyện, manga, anime và fanfic theo gu đọc của bạn. Lưu kệ sách, đánh giá và trò chuyện cùng cộng đồng Junai.",
};

const themeBootstrap = `(()=>{try{const saved=localStorage.getItem("junai-theme");const theme=saved==="light"||saved==="dark"||saved==="system"?saved:"system";const dark=theme==="dark"||(theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);const root=document.documentElement;root.dataset.theme=theme;root.classList.toggle("dark",dark)}catch{}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} h-full`} suppressHydrationWarning>
      <head>
        <Script id="junai-theme-bootstrap" strategy="beforeInteractive">{themeBootstrap}</Script>
      </head>
      <body className="min-h-full [font-family:var(--font-be-vietnam-pro),system-ui,sans-serif]">
        <SiteNavbar />
        <main className="mx-auto min-h-[calc(100vh-4rem)] max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
        <footer className="border-t border-line bg-surface">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <Link href="/" className="font-semibold tracking-tight text-ink">Junai <span className="font-normal text-ink-muted">· một góc đọc của bạn</span></Link>
            <nav aria-label="Liên kết cuối trang" className="flex flex-wrap gap-x-5 gap-y-2"><Link href="/tim-kiem?q=" className="hover:text-moss">Khám phá</Link><Link href="/ke-sach" className="hover:text-moss">Kệ sách</Link><Link href="/dang-ky" className="hover:text-moss">Cộng đồng</Link></nav>
            <span>© {new Date().getFullYear()} Junai</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
