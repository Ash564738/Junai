import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import prisma from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const profile = await prisma.profile.findUnique({ where: { username: username.toLowerCase() } });
  if (!profile || !profile.isPublic) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [savedCount, reviewCount, commentCount, recentReviews, recentComments, saved] = await Promise.all([
    prisma.readingStatus.count({ where: { userId: profile.userId } }),
    prisma.review.count({ where: { userId: profile.userId } }),
    prisma.message.count({ where: { userId: profile.userId } }),
    prisma.review.findMany({ where: { userId: profile.userId }, orderBy: { updatedAt: "desc" }, take: 5, include: { content: { select: { id: true, title: true, type: true } } } }),
    prisma.message.findMany({ where: { userId: profile.userId }, orderBy: { createdAt: "desc" }, take: 5, include: { content: { select: { id: true, title: true } } } }),
    prisma.readingStatus.findMany({ where: { userId: profile.userId }, orderBy: { updatedAt: "desc" }, take: 12, include: { content: { select: { id: true, title: true, imageUrl: true, type: true } } } }),
  ]);
  const activity = [
    ...recentReviews.map((review) => ({ id: `review-${review.id}`, date: review.updatedAt, label: `Đánh giá ${review.rating}/5`, content: review.content })),
    ...recentComments.map((comment) => ({ id: `comment-${comment.id}`, date: comment.createdAt, label: "Bình luận trong", content: comment.content })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 8);

  return <div className="mx-auto max-w-6xl">
    <header className="relative mb-7 overflow-hidden rounded-3xl border border-line bg-surface p-6 sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end"><div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-surface bg-paper text-3xl font-semibold text-moss shadow-sm">{profile.avatarUrl ? <img src={profile.avatarUrl} alt={profile.displayName} className="h-full w-full object-cover" /> : profile.displayName.slice(0, 1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="eyebrow">HỒ SƠ BẠN ĐỌC</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">{profile.displayName}</h1><p className="mt-1 text-sm text-ink-muted">@{profile.username} · Tham gia {new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(profile.createdAt)}</p>{profile.bio && <p className="mt-3 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-ink-muted">{profile.bio}</p>}</div>{user && user.id !== profile.userId && <Link href={`/tin-nhan?voi=${encodeURIComponent(profile.username)}`} className="button-primary"><MessageCircle aria-hidden="true" className="mr-2 size-4" />Nhắn tin</Link>}</div>
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-sm"><span><strong>{savedCount}</strong> truyện lưu</span><span><strong>{reviewCount}</strong> đánh giá</span><span><strong>{commentCount}</strong> bình luận</span></div>
    </header>
    <section className="rounded-3xl border border-line bg-canvas p-5 sm:p-7"><div className="mb-5 flex items-end justify-between"><div><p className="eyebrow mb-1">KỆ SÁCH</p><h2 className="text-xl font-semibold">Đang theo dõi</h2></div><span className="text-sm text-ink-muted">{savedCount} mục</span></div>
      {saved.length ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{saved.map(({ content, status }) => <Link key={content.id} href={`/contents/${content.id}`} className="group flex min-w-0 gap-3 rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-moss"><div className="h-24 w-16 shrink-0 overflow-hidden rounded-xl bg-paper">{content.imageUrl ? <img src={content.imageUrl} alt="" className="h-full w-full object-cover" /> : null}</div><div className="min-w-0 self-center"><span className="text-xs font-medium text-moss">{status}</span><h3 className="mt-1 line-clamp-3 text-sm font-semibold">{content.title}</h3><p className="mt-1 text-xs text-ink-muted">{content.type}</p></div></Link>)}</div> : <p className="rounded-2xl border border-dashed border-line p-6 text-sm text-ink-muted">Chưa có truyện công khai trong kệ sách.</p>}
    </section>
    <section className="mt-6 rounded-3xl border border-line bg-canvas p-5 sm:p-7"><p className="eyebrow mb-1">HOẠT ĐỘNG</p><h2 className="mb-4 text-xl font-semibold">Gần đây</h2>{activity.length ? <div className="grid gap-3 sm:grid-cols-2">{activity.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"><p className="text-sm text-ink-muted">{item.label} <Link href={`/contents/${item.content.id}`} className="font-semibold text-ink hover:text-moss">{item.content.title}</Link></p><time className="text-xs text-ink-muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(item.date)}</time></article>)}</div> : <p className="rounded-2xl bg-surface p-4 text-sm text-ink-muted">Chưa có hoạt động công khai.</p>}</section>
  </div>;
}
