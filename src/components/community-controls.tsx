"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, Heart, MessageCircle, Send, Star, Trash2 } from "lucide-react";
import { addComment, deleteComment, deleteReview, editComment, reportCommunityItem, saveReadingStatus, saveReview, toggleCommentLike } from "@/app/actions/community";
import { deleteReadingStatus } from "@/app/actions/community";
import { ConfirmButton } from "@/components/confirmation-dialog";

const ratingLabels = ["", "Không thích", "Chưa hợp", "Ổn", "Hay", "Rất thích"];
const readStates = [
  { value: "want", label: "Muốn đọc", icon: BookOpen },
  { value: "reading", label: "Đang đọc", icon: BookOpen },
  { value: "completed", label: "Đã đọc", icon: Check },
  { value: "dropped", label: "Đã drop", icon: Trash2 },
] as const;

export function ReadingStatusEditor({ contentId, status, progress, note }: { contentId: string; status: string | null; progress: number | null; note: string | null }) {
  const [selected, setSelected] = useState(status ?? "want");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("contentId", contentId); data.set("status", selected);
    startTransition(async () => { try { await saveReadingStatus(data); setMessage("Đã lưu vào kệ sách."); } catch (error) { setMessage(error instanceof Error ? error.message : "Không lưu được."); } });
  }
  async function remove() {
    const data = new FormData(); data.set("contentId", contentId);
    await deleteReadingStatus(data);
    setMessage("Đã xóa khỏi kệ sách.");
    setSelected("want");
  }
  return <form onSubmit={save} className="space-y-4">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{readStates.map(({ value, label, icon: Icon }) => <button key={value} type="button" onClick={() => setSelected(value)} aria-pressed={selected === value} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors ${selected === value ? "border-moss bg-moss/10 text-moss" : "border-line bg-surface text-ink-muted hover:bg-paper"}`}><Icon className="size-4" />{label}</button>)}</div>
    <div className="grid gap-3 sm:grid-cols-[140px_1fr]"><label className="space-y-1 text-xs font-medium text-ink-muted">Tiến độ %<input name="progress" defaultValue={progress ?? ""} type="number" min="0" max="100" placeholder="Chưa đặt" className="field mt-1" /></label><label className="space-y-1 text-xs font-medium text-ink-muted">Ghi chú riêng<textarea name="note" defaultValue={note ?? ""} maxLength={2000} rows={2} placeholder="Chỉ bạn nhìn thấy ghi chú này" className="field mt-1 resize-y" /></label></div>
    <div className="flex flex-wrap items-center gap-3"><button disabled={pending} className="button-primary">{pending ? "Đang lưu…" : "Lưu kệ sách"}</button>{status && <ConfirmButton title="Xóa khỏi kệ sách?" description="Trạng thái đọc, tiến độ và ghi chú riêng của tác phẩm này sẽ bị xóa khỏi kệ sách của bạn." confirmLabel="Xóa khỏi kệ" onConfirm={remove} className="button-secondary">Xóa khỏi kệ</ConfirmButton>}{message && <p role="status" className="text-sm text-ink-muted">{message}</p>}</div>
  </form>;
}

export function StarRatingForm({ contentId, rating, comment }: { contentId: string; rating: number | null; comment: string | null }) {
  const [selected, setSelected] = useState(rating ?? 0);
  const [hovered, setHovered] = useState(0);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("contentId", contentId); data.set("rating", String(selected));
    startTransition(async () => { try { await saveReview(data); setMessage("Đánh giá của bạn đã được lưu."); } catch (error) { setMessage(error instanceof Error ? error.message : "Không lưu được đánh giá."); } });
  }
  async function remove() {
    const data = new FormData(); data.set("contentId", contentId);
    await deleteReview(data);
    setSelected(0);
    setMessage("Đã xóa đánh giá.");
  }
  return <form onSubmit={submit} className="space-y-4">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div role="radiogroup" aria-label="Đánh giá từ 1 đến 5 sao" onMouseLeave={() => setHovered(0)} className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={selected === value} aria-label={`${value} sao`} onMouseEnter={() => setHovered(value)} onFocus={() => setHovered(value)} onBlur={() => setHovered(0)} onClick={() => setSelected(value)} className={`grid size-10 place-items-center rounded-lg transition-transform duration-150 hover:scale-110 focus-visible:ring-2 focus-visible:ring-moss ${value <= (hovered || selected) ? "text-clay" : "text-line"}`}><Star className="size-7" fill={value <= (hovered || selected) ? "currentColor" : "none"} /></button>)}
      </div>
      <span className="text-sm font-medium text-ink">{ratingLabels[hovered || selected] || "Chọn số sao"}</span>
    </div>
    <label className="block"><span className="sr-only">Nhận xét</span><textarea name="comment" defaultValue={comment ?? ""} maxLength={3000} rows={3} placeholder="Chia sẻ cảm nhận của bạn (không bắt buộc)" className="field resize-y" /></label>
    <div className="flex flex-wrap items-center gap-3"><button disabled={pending || selected === 0} className="button-primary">{pending ? "Đang gửi…" : rating ? "Cập nhật đánh giá" : "Gửi đánh giá"}</button>{rating !== null && <ConfirmButton title="Xóa đánh giá?" description="Đánh giá và nhận xét của bạn về tác phẩm này sẽ bị xóa khỏi cộng đồng." confirmLabel="Xóa đánh giá" onConfirm={remove} className="button-secondary">Xóa đánh giá</ConfirmButton>}{message && <p role="status" className="text-sm text-ink-muted">{message}</p>}</div>
  </form>;
}

export function CommentComposer({ contentId, parentId, onDone, compact = false }: { contentId: string; parentId?: string; onDone?: () => void; compact?: boolean }) {
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); data.set("contentId", contentId); if (parentId) data.set("parentId", parentId);
    startTransition(async () => { try { await addComment(data); setMessage("Đã gửi bình luận."); form.reset(); onDone?.(); } catch (error) { setMessage(error instanceof Error ? error.message : "Không gửi được bình luận."); } });
  }
  return <form onSubmit={submit} className={compact ? "space-y-2" : "space-y-3"}><textarea name="text" required maxLength={2000} rows={compact ? 2 : 3} placeholder={parentId ? "Viết phản hồi…" : "Bắt đầu một cuộc trò chuyện tử tế…"} className="field resize-y" /><div className="flex items-center gap-3"><button disabled={pending} className="button-primary !min-h-9 !px-3 !py-2"><Send className="mr-2 size-4" />{pending ? "Đang gửi…" : parentId ? "Trả lời" : "Gửi bình luận"}</button>{message && <span role="status" className="text-xs text-ink-muted">{message}</span>}</div></form>;
}

export function CommentActions({ id, contentId, userId, currentUserId, text, isLiked = false }: { id: string; contentId: string; userId: string; currentUserId: string | null; text: string; isLiked?: boolean }) {
  const [reply, setReply] = useState(false); const [editing, setEditing] = useState(false); const [pending, startTransition] = useTransition(); const [message, setMessage] = useState("");
  const owner = currentUserId === userId;
  function like() { const data = new FormData(); data.set("messageId", id); startTransition(async () => { try { await toggleCommentLike(data); } catch (error) { setMessage(error instanceof Error ? error.message : "Không thích được."); } }); }
  function edit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); data.set("messageId", id); startTransition(async () => { try { await editComment(data); setEditing(false); setMessage("Đã cập nhật."); } catch (error) { setMessage(error instanceof Error ? error.message : "Không sửa được."); } }); }
  async function remove() { const data = new FormData(); data.set("messageId", id); await deleteComment(data); }
  function report(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); data.set("targetType", "message"); data.set("targetId", id); startTransition(async () => { try { await reportCommunityItem(data); setMessage("Đã gửi báo cáo để xem xét."); } catch (error) { setMessage(error instanceof Error ? error.message : "Không gửi được báo cáo."); } }); }
  return <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
    {currentUserId && <button type="button" onClick={like} disabled={pending} className={`inline-flex items-center gap-1.5 ${isLiked ? "text-clay" : "text-ink-muted hover:text-clay"}`}><Heart className="size-4" fill={isLiked ? "currentColor" : "none"} />{isLiked ? "Đã thích" : "Thích"}</button>}
    {currentUserId && <button type="button" onClick={() => setReply(!reply)} className="inline-flex items-center gap-1.5 text-ink-muted hover:text-moss"><MessageCircle className="size-4" />Phản hồi</button>}
    {owner && <button type="button" onClick={() => setEditing(!editing)} className="text-ink-muted hover:text-ink">Sửa</button>}
    {owner && <ConfirmButton title="Xóa bình luận này?" description="Bình luận và các phản hồi bên dưới sẽ bị xóa khỏi cuộc thảo luận. Hành động này không thể hoàn tác." onConfirm={remove}>Xóa</ConfirmButton>}
    {currentUserId && !owner && <details className="relative"><summary className="cursor-pointer text-ink-muted">Báo cáo</summary><form onSubmit={report} className="absolute left-0 top-full z-20 mt-2 w-64 rounded-xl border border-line bg-surface p-3 shadow-lg"><label className="mb-2 block text-xs font-medium">Lý do<textarea name="reason" required maxLength={1000} rows={2} className="field mt-1" /></label><button className="button-secondary !min-h-8 !px-2 !py-1 text-xs">Gửi báo cáo</button></form></details>}
    {message && <span role="status" className="text-ink-muted">{message}</span>}
    {editing && <form onSubmit={edit} className="basis-full space-y-2"><textarea name="text" defaultValue={text} required maxLength={2000} rows={3} className="field" /><button disabled={pending} className="button-secondary">Lưu sửa đổi</button></form>}
    {reply && <div className="basis-full"><CommentComposer contentId={contentId} parentId={id} compact onDone={() => setReply(false)} /></div>}
  </div>;
}

export function ReportReviewButton({ reviewId, owner, signedIn }: { reviewId: string; owner: boolean; signedIn: boolean }) {
  const [message, setMessage] = useState(""); const [pending, startTransition] = useTransition();
  function report(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); data.set("targetType", "review"); data.set("targetId", reviewId);
    startTransition(async () => { try { await reportCommunityItem(data); setMessage("Đã gửi báo cáo."); } catch (error) { setMessage(error instanceof Error ? error.message : "Không gửi được báo cáo."); } });
  }
  if (!signedIn || owner) return null;
  return <details className="relative mt-2"><summary className="w-fit cursor-pointer text-xs text-ink-muted hover:text-danger">Báo cáo đánh giá</summary><form onSubmit={report} className="mt-2 max-w-sm space-y-2 rounded-xl border border-line bg-paper p-3"><label className="block text-xs font-medium">Lý do<textarea name="reason" required maxLength={1000} rows={2} className="field mt-1 bg-surface" /></label><button disabled={pending} className="button-secondary !min-h-8 !px-3 !py-1.5 text-xs">Gửi</button>{message && <p role="status" className="text-xs text-ink-muted">{message}</p>}</form></details>;
}

export function DiscussionSortSelect({ contentId, value }: { contentId: string; value: string }) {
  const router = useRouter();
  return <select
    aria-label="Sắp xếp thảo luận"
    value={value}
    onChange={(event) => router.push(`/contents/${contentId}?discussion=${event.target.value}#discussion`)}
    className="field min-h-9 w-auto py-1.5 text-xs"
  >
    <option value="newest">Mới nhất</option>
    <option value="oldest">Cũ nhất</option>
    <option value="popular">Nhiều lượt thích</option>
  </select>;
}
