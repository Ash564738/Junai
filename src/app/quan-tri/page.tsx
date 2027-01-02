import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import prisma from "@/lib/prisma";
import { moderateReport } from "@/app/actions/community";

export const dynamic = "force-dynamic";

export default async function ModerationPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/dang-nhap?next=/quan-tri");
  const admins = new Set((process.env.JUNAI_ADMIN_USER_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean));
  if (!admins.has(user.id)) redirect("/");
  const reports = await prisma.communityReport.findMany({ where: { status: "open" }, orderBy: { createdAt: "asc" }, take: 100 });
  const [messageIds, reviewIds] = [reports.filter((report) => report.targetType === "message").map((report) => report.targetId), reports.filter((report) => report.targetType === "review").map((report) => report.targetId)];
  const [messages, reviews, profiles] = await Promise.all([
    prisma.message.findMany({ where: { id: { in: messageIds } }, include: { content: { select: { id: true, title: true } } } }),
    prisma.review.findMany({ where: { id: { in: reviewIds } }, include: { content: { select: { id: true, title: true } } } }),
    prisma.profile.findMany({ where: { userId: { in: [...new Set(reports.map((report) => report.userId))] } }, select: { userId: true, displayName: true, username: true } }),
  ]);
  const targets = new Map<string, { text: string; title: string }>();
  for (const item of messages) targets.set(item.id, { text: item.text, title: item.content.title });
  for (const item of reviews) targets.set(item.id, { text: `${item.rating}/5 · ${item.comment ?? "Không kèm nhận xét"}`, title: item.content.title });
  const names = new Map(profiles.map((profile) => [profile.userId, profile.displayName]));
  return <section className="mx-auto max-w-5xl">
    <header className="mb-7 border-b border-line pb-6"><p className="eyebrow mb-2">QUẢN TRỊ CỘNG ĐỒNG</p><h1 className="text-3xl font-semibold tracking-tight">Báo cáo cần xem</h1><p className="mt-2 text-sm text-ink-muted">Ẩn nội dung vi phạm hoặc đóng báo cáo. Dữ liệu nguồn của thư viện không được sửa ở đây.</p></header>
    {reports.length ? <div className="divide-y divide-line">{reports.map((report) => { const target = targets.get(report.targetId); return <article key={report.id} className="grid gap-4 py-5 md:grid-cols-[minmax(0,1fr)_auto]"><div className="min-w-0"><p className="text-xs text-ink-muted">Báo cáo bởi {names.get(report.userId) ?? "Bạn đọc"} · {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(report.createdAt)}</p><h2 className="mt-1 font-semibold">{target?.title ?? "Nội dung đã bị xóa"}</h2><p className="mt-1 text-sm font-medium text-clay">{report.reason}</p><p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-paper p-3 text-sm text-ink-muted">{target?.text ?? "Không còn nội dung để xem."}</p></div><div className="flex items-start gap-2"><form action={moderateReport}><input type="hidden" name="reportId" value={report.id} /><input type="hidden" name="decision" value="dismiss" /><button className="button-secondary">Đóng báo cáo</button></form><form action={moderateReport}><input type="hidden" name="reportId" value={report.id} /><input type="hidden" name="decision" value="hide" /><button className="button-primary !bg-danger">Ẩn nội dung</button></form></div></article>; })}</div> : <div className="rounded-2xl border border-dashed border-line p-10 text-center"><h2 className="font-semibold">Không có báo cáo chờ xử lý</h2><p className="mt-2 text-sm text-ink-muted">Các báo cáo mới sẽ xuất hiện tại đây.</p></div>}
  </section>;
}
