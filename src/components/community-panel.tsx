import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import prisma from "@/lib/prisma";
import { CommentActions, CommentComposer, DiscussionSortSelect, ReportReviewButton, ReviewEditorButton, SpoilerText } from "@/components/community-controls";
import { CommunityTabs } from "@/components/community-tabs";

export async function CommunityPanel({ contentId, discussionSort = "newest", reviewSort = "newest" }: { contentId: string; discussionSort?: string; reviewSort?: string }) {
  let user: User | null = null;
  let authFailed = false;
  try {
    const supabase = await createClient();
    const response = await supabase.auth.getUser();
    user = response.data.user;
  } catch (error) {
    console.error(`[community-panel][${contentId}] auth lookup failed`, error);
    authFailed = true;
  }
  if (authFailed) return <CommunityUnavailable />;

  let data: Awaited<ReturnType<typeof loadCommunityData>> | null = null;
  try {
    data = await loadCommunityData(contentId, user?.id ?? null, discussionSort, reviewSort);
  } catch (error) {
    console.error(`[community-panel][${contentId}] query failed`, error);
  }
  if (!data) return <CommunityUnavailable />;
  const { reviews, ownReview, stats, distribution, messages, byUser, reviewRows } = data;

  return <CommunityTabs
    ratings={<section id="ratings" className="scroll-mt-28">
      <div className="rounded-3xl border border-line bg-surface p-5 sm:p-7">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="eyebrow mb-1">CẢM NHẬN CỘNG ĐỒNG</p><h2 className="text-xl font-semibold">Đánh giá</h2></div>
          {user ? <ReviewEditorButton contentId={contentId} rating={ownReview?.rating ?? null} comment={ownReview?.comment ?? null} isSpoiler={ownReview?.isSpoiler ?? false} /> : <Link className="button-secondary" href="/dang-nhap">Viết đánh giá</Link>}
        </div>
        <div className="mb-6 flex items-end gap-3"><strong className="text-5xl font-semibold tracking-tight">{stats._avg.rating ? stats._avg.rating.toFixed(1) : "—"}</strong><div className="pb-1"><div className="text-clay">{"★".repeat(Math.round(stats._avg.rating ?? 0))}<span className="text-line">{"★".repeat(5 - Math.round(stats._avg.rating ?? 0))}</span></div><p className="mt-1 text-xs text-ink-muted">{stats._count._all} lượt đánh giá</p></div></div>
        <div className="space-y-2">{[5, 4, 3, 2, 1].map((rating) => { const count = distribution.find((item) => item.rating === rating)?._count._all ?? 0; return <div key={rating} className="flex items-center gap-3 text-xs"><span className="w-3 text-right">{rating}</span><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-clay" style={{ width: `${reviewRows ? (count / reviewRows) * 100 : 0}%` }} /></div><span className="w-5 text-right text-ink-muted">{count}</span></div>; })}</div>
        <div className="mt-8 border-t border-line pt-7">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><h3 className="text-lg font-semibold">Đánh giá cộng đồng</h3><div className="flex gap-1 rounded-full bg-paper p-1"><Link href={`/contents/${contentId}?reviews=newest#ratings`} className={`rounded-full px-3 py-1.5 text-xs ${reviewSort !== "oldest" ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink-muted"}`}>Mới nhất</Link><Link href={`/contents/${contentId}?reviews=oldest#ratings`} className={`rounded-full px-3 py-1.5 text-xs ${reviewSort === "oldest" ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink-muted"}`}>Cũ nhất</Link></div></div>
          {reviews.length ? <div className="grid gap-3 sm:grid-cols-2">{reviews.map((review) => { const profile = byUser.get(review.userId); return <article key={review.id} className="rounded-2xl border border-line bg-surface p-4"><div className="flex items-center gap-3"><Avatar src={profile?.avatarUrl} name={profile?.displayName ?? "Bạn đọc"} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{profile?.isPublic && profile.username ? <Link href={`/u/${profile.username}`} className="hover:text-moss">{profile.displayName}</Link> : profile?.displayName ?? "Bạn đọc Junai"}<span className="text-xs font-normal text-ink-muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(review.updatedAt)}</span></div><div className="text-sm text-clay" aria-label={`${review.rating} trên 5 sao`}>{"★".repeat(review.rating)}<span className="text-line">{"★".repeat(5 - review.rating)}</span><span className="ml-2 text-xs text-ink-muted">{review.rating}/5</span></div></div></div>{review.comment && <div className="ml-11 mt-2 text-ink-muted"><SpoilerText text={review.comment} isSpoiler={review.isSpoiler} /></div>}<div className="ml-11"><ReportReviewButton reviewId={review.id} owner={review.userId === user?.id} signedIn={Boolean(user)} /></div></article>; })}</div> : <p className="rounded-2xl bg-paper p-4 text-sm text-ink-muted">Chưa có đánh giá nào. Hãy là người đầu tiên chia sẻ cảm nhận.</p>}
        </div>
      </div>
    </section>}
    discussion={<section id="discussion" className="scroll-mt-28">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow mb-1">CỘNG ĐỒNG JUNAI</p><h2 className="text-xl font-semibold">Thảo luận về tác phẩm</h2></div><div className="flex items-center gap-3"><span className="text-sm text-ink-muted">{messages.length} gần đây</span><DiscussionSortSelect contentId={contentId} value={discussionSort} /></div></div>
      <div className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
        {user ? <div className="mb-6"><CommentComposer contentId={contentId} /></div> : <p className="mb-6 rounded-2xl bg-paper p-4 text-sm text-ink-muted"><Link href="/dang-nhap" className="font-semibold text-moss underline underline-offset-4">Đăng nhập</Link> để tham gia trò chuyện.</p>}
        {messages.length ? <div className="space-y-3">{messages.map((comment) => <article key={comment.id} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
          <Avatar src={byUser.get(comment.userId)?.avatarUrl} name={byUser.get(comment.userId)?.displayName ?? "Bạn đọc"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1"><strong className="text-sm">{byUser.get(comment.userId)?.isPublic && byUser.get(comment.userId)?.username ? <Link href={`/u/${byUser.get(comment.userId)!.username}`} className="hover:text-moss">{byUser.get(comment.userId)?.displayName}</Link> : byUser.get(comment.userId)?.displayName ?? "Bạn đọc Junai"}</strong><time className="text-xs text-ink-muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(comment.createdAt)}</time>{comment.edited && <span className="text-xs text-ink-muted">· Đã chỉnh sửa</span>}</div>
            <div className="mt-2"><SpoilerText text={comment.text} isSpoiler={comment.isSpoiler} /></div>
            <p className="mt-2 text-xs text-ink-muted">{comment._count.likes} lượt thích</p>
            <CommentActions id={comment.id} contentId={contentId} userId={comment.userId} currentUserId={user?.id ?? null} text={comment.text} isSpoiler={comment.isSpoiler} isLiked={comment.likes.length > 0} />
            {!!comment.replies.length && <div className="mt-4 space-y-4 border-l-2 border-line pl-4 sm:pl-5">{comment.replies.map((reply) => <article key={reply.id} className="flex gap-3"><Avatar src={byUser.get(reply.userId)?.avatarUrl} name={byUser.get(reply.userId)?.displayName ?? "Bạn đọc"} small /><div className="min-w-0 flex-1"><div className="flex flex-wrap gap-x-2 text-xs"><strong>{byUser.get(reply.userId)?.displayName ?? "Bạn đọc Junai"}</strong><time className="text-ink-muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(reply.createdAt)}</time>{reply.edited && <span className="text-ink-muted">· Đã sửa</span>}</div><div className="mt-1"><SpoilerText text={reply.text} isSpoiler={reply.isSpoiler} /></div><p className="mt-1 text-xs text-ink-muted">{reply._count.likes} lượt thích</p><CommentActions id={reply.id} contentId={contentId} userId={reply.userId} currentUserId={user?.id ?? null} text={reply.text} isSpoiler={reply.isSpoiler} isLiked={reply.likes.length > 0} /></div></article>)}</div>}
          </div>
        </article>)}</div> : <p className="rounded-2xl bg-paper p-4 text-sm text-ink-muted">Chưa có cuộc trò chuyện nào.</p>}
      </div>
    </section>}
  />;
}

async function loadCommunityData(contentId: string, userId: string | null, discussionSort: string, reviewSort: string) {
  const [reviews, ownReview, stats, distribution, messages] = await Promise.all([
    prisma.review.findMany({ where: { contentId, isHidden: false }, orderBy: { updatedAt: reviewSort === "oldest" ? "asc" : "desc" }, take: 8 }),
    userId ? prisma.review.findUnique({ where: { contentId_userId: { contentId, userId } } }) : Promise.resolve(null),
    prisma.review.aggregate({ where: { contentId, isHidden: false }, _avg: { rating: true }, _count: { _all: true } }),
    prisma.review.groupBy({ by: ["rating"], where: { contentId, isHidden: false }, _count: { _all: true } }),
    prisma.message.findMany({ where: { contentId, parentId: null, isHidden: false }, orderBy: discussionSort === "popular" ? [{ likes: { _count: "desc" } }, { createdAt: "desc" }] : [{ createdAt: discussionSort === "oldest" ? "asc" : "desc" }], take: 30, include: {
      _count: { select: { likes: true } },
      likes: userId ? { where: { userId }, select: { id: true } } : { where: { userId: "" }, select: { id: true } },
      replies: { where: { isHidden: false }, orderBy: { createdAt: "asc" }, take: 8, include: { _count: { select: { likes: true } }, likes: userId ? { where: { userId }, select: { id: true } } : { where: { userId: "" }, select: { id: true } } } },
    } }),
  ]);
  const profileIds = [...new Set([...reviews.map((item) => item.userId), ...messages.flatMap((item) => [item.userId, ...item.replies.map((reply) => reply.userId)])])];
  const profiles = await prisma.profile.findMany({ where: { userId: { in: profileIds } }, select: { userId: true, username: true, displayName: true, avatarUrl: true, isPublic: true } });
  const byUser = new Map(profiles.map((profile) => [profile.userId, profile]));
  const reviewRows = distribution.reduce((sum, row) => sum + row._count._all, 0);
  return { reviews, ownReview, stats, distribution, messages, byUser, reviewRows };
}

function CommunityUnavailable() {
  return <section className="mt-10 rounded-3xl border border-line bg-surface p-5"><p className="eyebrow mb-2">CỘNG ĐỒNG</p><h2 className="font-semibold">Phần đánh giá và thảo luận đang bận</h2><p className="mt-1 text-sm text-ink-muted">Thông tin tác phẩm vẫn hiển thị. Hãy tải lại sau để xem hoạt động cộng đồng.</p></section>;
}

function Avatar({ src, name, small = false }: { src?: string | null; name: string; small?: boolean }) {
  return <div className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-paper font-semibold text-moss ${small ? "size-8 text-xs" : "size-9 text-sm"}`}>{src ? <img src={src} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}</div>;
}
