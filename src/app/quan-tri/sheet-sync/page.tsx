import Link from "next/link";
import prisma from "@/lib/prisma";
import { getAdminUser } from "@/lib/admin-auth";
import { resolveSheetSyncReview } from "@/app/actions/sheet-sync";

export const dynamic = "force-dynamic";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function candidateIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export default async function SheetSyncIntegrityPage() {
  await getAdminUser();
  const [pendingCount, matchedCount, duplicateCount, unresolvedImageCount, latestRuns, pendingReviews, audit, imageErrors] = await Promise.all([
    prisma.sheetSyncReview.count({ where: { status: "pending" } }),
    prisma.sheetRowSnapshot.count({ where: { status: "matched" } }),
    prisma.sheetSyncReview.count({ where: { status: "pending", reason: "duplicate-source-row" } }),
    prisma.sheetSyncError.count({ where: { code: "image_unresolved" } }),
    prisma.sheetSyncRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 8,
      select: { id: true, sheetName: true, status: true, expectedRows: true, processedRows: true, savedRows: true, reviewRows: true, startedAt: true, errorMessage: true },
    }),
    prisma.sheetSyncReview.findMany({
      where: { status: "pending" },
      orderBy: { createdAt: "asc" },
      take: 50,
      include: { snapshot: { include: { syncRun: true } } },
    }),
    prisma.sheetSyncAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.sheetSyncError.findMany({
      where: { code: { in: ["image_unresolved", "review_image_unresolved"] } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, sourceRow: true, code: true, message: true, createdAt: true, syncRun: { select: { sheetName: true } } },
    }),
  ]);
  const ids = [...new Set(pendingReviews.flatMap((review) => candidateIds(review.candidateContentIds)))];
  const candidates = ids.length
    ? await prisma.content.findMany({
        where: { id: { in: ids } },
        select: { id: true, title: true, author: true, imageUrl: true, type: true },
      })
    : [];
  const imageHistory = ids.length
    ? await prisma.contentImageHistory.findMany({
        where: { contentId: { in: ids } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, contentId: true, previousImageUrl: true, nextImageUrl: true, createdAt: true },
      })
    : [];
  const candidateById = new Map(candidates.map((content) => [content.id, content]));
  const historyByContent = new Map<string, typeof imageHistory>();
  for (const entry of imageHistory) {
    const entries = historyByContent.get(entry.contentId) ?? [];
    entries.push(entry);
    historyByContent.set(entry.contentId, entries);
  }

  return (
    <section className="mx-auto max-w-6xl">
      <header className="mb-7 border-b border-line pb-6">
        <Link href="/quan-tri" className="text-sm text-ink-muted hover:text-ink">← Quản trị cộng đồng</Link>
        <p className="eyebrow mb-2 mt-4">SHEET SYNC INTEGRITY CENTER</p>
        <h1 className="text-3xl font-semibold tracking-tight">Đối soát dữ liệu Sheet</h1>
        <p className="mt-2 max-w-3xl text-sm text-ink-muted">
          Hàng chưa xác định chỉ được lưu vào hàng chờ. Không có nội dung hoặc ảnh nào được ghi vào Content cho đến khi admin xác nhận.
          Mọi thao tác tại đây chỉ thay đổi PostgreSQL của Junai, không ghi ngược lên Google Sheets.
        </p>
      </header>

      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Cần đối soát", pendingCount],
          ["Snapshot đã khớp", matchedCount],
          ["Trùng trong nguồn", duplicateCount],
          ["Ảnh chưa xử lý", unresolvedImageCount],
        ].map(([label, count]) => (
          <div key={String(label)} className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-sm text-ink-muted">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{count}</p>
          </div>
        ))}
      </div>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Hàng chờ đối soát ({pendingReviews.length})</h2>
        {pendingReviews.length ? <div className="space-y-5">
          {pendingReviews.map((review) => {
            const snapshot = review.snapshot;
            const data = record(snapshot.normalizedData);
            const image = record(snapshot.imageData);
            const sourceImageUrl = typeof image.sourceUrl === "string" ? image.sourceUrl : null;
            const reviewCandidates = candidateIds(review.candidateContentIds)
              .map((id) => candidateById.get(id))
              .filter((item) => item !== undefined);
            return (
              <article key={review.id} className="overflow-hidden rounded-2xl border border-line">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper px-4 py-3 text-sm">
                  <span className="font-medium">{snapshot.sheetName} · hàng {snapshot.sourceRow}</span>
                  <span className="text-ink-muted">{review.reason} · {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(review.createdAt)}</span>
                </header>
                <div className="grid gap-5 p-4 lg:grid-cols-2">
                  <section>
                    <h3 className="mb-3 font-semibold">Dữ liệu vừa đọc</h3>
                    <dl className="grid gap-2 text-sm sm:grid-cols-2">
                      {Object.entries(data).map(([key, value]) => (
                        <div key={key} className="rounded-lg bg-paper p-2">
                          <dt className="text-xs text-ink-muted">{key}</dt>
                          <dd className="mt-1 break-words">{formatValue(value)}</dd>
                        </div>
                      ))}
                    </dl>
                    {sourceImageUrl ? <a className="mt-3 inline-block text-sm underline" href={sourceImageUrl} target="_blank" rel="noreferrer">Mở ảnh nguồn</a> : <p className="mt-3 text-sm text-ink-muted">Ảnh nguồn chưa xác định.</p>}
                    <p className="mt-3 break-all text-xs text-ink-muted">Fingerprint: {snapshot.rowFingerprint}</p>
                  </section>
                  <section>
                    <h3 className="mb-3 font-semibold">Bản ghi có thể liên quan</h3>
                    {reviewCandidates.length ? <div className="space-y-3">
                      {reviewCandidates.map((content) => (
                        <div key={content.id} className="rounded-xl border border-line p-3">
                          <p className="font-medium">{content.title}</p>
                          <p className="mt-1 text-sm text-ink-muted">{content.author ?? "Chưa có tác giả"} · {content.type}</p>
                          <p className="mt-1 break-all text-xs text-ink-muted">Content ID: {content.id}</p>
                          {content.imageUrl ? <a href={content.imageUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs underline">Mở ảnh đang dùng</a> : <p className="mt-1 text-xs text-ink-muted">Chưa có ảnh đang dùng</p>}
                          {historyByContent.get(content.id)?.length ? <ul className="mt-2 space-y-1 text-xs text-ink-muted">
                            {historyByContent.get(content.id)?.slice(0, 3).map((entry) => <li key={entry.id}>
                              Lịch sử ảnh · {new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(entry.createdAt)}
                              {entry.previousImageUrl ? <> · <a href={entry.previousImageUrl} target="_blank" rel="noreferrer" className="underline">ảnh trước</a></> : null}
                              {entry.nextImageUrl ? <> · <a href={entry.nextImageUrl} target="_blank" rel="noreferrer" className="underline">ảnh sau</a></> : null}
                            </li>)}
                          </ul> : null}
                          <form action={resolveSheetSyncReview} className="mt-3">
                            <input type="hidden" name="reviewId" value={review.id} />
                            <input type="hidden" name="decision" value="link" />
                            <input type="hidden" name="contentId" value={content.id} />
                            <button className="button-secondary">Xác nhận là bản ghi này</button>
                          </form>
                        </div>
                      ))}
                    </div> : <p className="rounded-xl bg-paper p-3 text-sm text-ink-muted">Không có ứng viên đủ căn cứ. Không tự gán theo tên, tác giả, URL ảnh hoặc số hàng.</p>}
                    {snapshot.syncRun.status === "completed" ? <div className="mt-4 flex flex-wrap gap-2">
                      <form action={resolveSheetSyncReview}>
                        <input type="hidden" name="reviewId" value={review.id} />
                        <input type="hidden" name="decision" value="new" />
                        <button className="button-primary">Xác nhận đây là bản ghi mới</button>
                      </form>
                      <form action={resolveSheetSyncReview}>
                        <input type="hidden" name="reviewId" value={review.id} />
                        <input type="hidden" name="decision" value="ignore" />
                        <button className="button-secondary">Bỏ qua snapshot</button>
                      </form>
                    </div> : <p className="mt-4 rounded-lg bg-paper p-3 text-sm text-ink-muted">Lượt đồng bộ chưa hoàn tất nhất quán ({snapshot.syncRun.status}); chưa thể áp dụng snapshot này.</p>}
                  </section>
                </div>
              </article>
            );
          })}
        </div> : <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">Không có hàng nào đang chờ đối soát.</p>}
      </section>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Ảnh chưa xác minh</h2>
        {imageErrors.length ? <ul className="divide-y divide-line rounded-2xl border border-line">
          {imageErrors.map((error) => <li key={error.id} className="p-3 text-sm">
            <p className="font-medium">{error.syncRun.sheetName}{error.sourceRow ? ` · hàng ${error.sourceRow}` : ""} · {error.code}</p>
            <p className="mt-1 text-ink-muted">{error.message}</p>
            <time className="mt-1 block text-xs text-ink-muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(error.createdAt)}</time>
          </li>)}
        </ul> : <p className="text-sm text-ink-muted">Không có lỗi ảnh được ghi nhận.</p>}
      </section>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Lượt đồng bộ gần đây</h2>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-paper text-ink-muted"><tr><th className="p-3">Sheet</th><th className="p-3">Trạng thái</th><th className="p-3">Đã đọc</th><th className="p-3">Khớp</th><th className="p-3">Review</th><th className="p-3">Bắt đầu</th></tr></thead>
            <tbody>{latestRuns.map((run) => <tr key={run.id} className="border-t border-line"><td className="p-3">{run.sheetName}</td><td className="p-3">{run.status}{run.errorMessage ? ` · ${run.errorMessage}` : ""}</td><td className="p-3">{run.processedRows}/{run.expectedRows}</td><td className="p-3">{run.savedRows}</td><td className="p-3">{run.reviewRows}</td><td className="p-3">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(run.startedAt)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Audit log gần đây</h2>
        {audit.length ? <ul className="divide-y divide-line rounded-2xl border border-line">
          {audit.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm"><span>{entry.action} · {entry.actorId}</span><time className="text-ink-muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(entry.createdAt)}</time></li>)}
        </ul> : <p className="text-sm text-ink-muted">Chưa có thao tác đối soát.</p>}
      </section>
    </section>
  );
}
