"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section className="mx-auto max-w-xl rounded-3xl border border-line bg-surface p-8 text-center sm:p-10">
    <p className="eyebrow mb-2">CÓ CHÚT TRỤC TRẶC</p><h1 className="text-2xl font-semibold">Chưa tải được trang này</h1><p className="mt-2 text-sm leading-6 text-ink-muted">Dữ liệu vẫn được giữ nguyên. Bạn có thể thử tải lại.</p>
    <button type="button" onClick={reset} className="button-primary mt-6">Thử lại</button>
  </section>;
}
