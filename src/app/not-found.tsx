// src/app/not-found.tsx
import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center px-4">
      <div className="w-full rounded-3xl border border-line bg-surface p-8 text-center">
        <p className="eyebrow mb-2">404 · CHƯA TÌM THẤY</p><h1 className="text-2xl font-semibold">Không tìm thấy nội dung</h1>
        <p className="mt-3 text-sm text-ink-muted">
          Trang hoặc mục bạn mở không còn tồn tại.
        </p>
        <Link
          href="/"
          className="button-primary mt-6"
        >
          Về trang chủ
        </Link>
      </div>
    </section>
  );
}
