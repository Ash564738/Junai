import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import prisma from "@/lib/prisma";
import { DirectMessageBlockButton, DirectMessageComposer, DirectMessageControls } from "@/components/direct-messages";

export const dynamic = "force-dynamic";

export default async function DirectMessagesPage({ searchParams }: { searchParams: Promise<{ voi?: string }> }) {
  const { voi } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <section className="mx-auto max-w-xl rounded-3xl border border-line bg-surface p-8 text-center"><MessageCircle className="mx-auto size-8 text-moss" /><h1 className="mt-4 text-2xl font-semibold">Tin nhắn riêng</h1><p className="mt-2 text-sm text-ink-muted">Đăng nhập để trò chuyện riêng với bạn đọc Junai.</p><Link className="button-primary mt-5" href="/dang-nhap">Đăng nhập</Link></section>;

  const conversations = await prisma.directConversation.findMany({
    where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1, select: { text: true, senderId: true, createdAt: true } } },
  });
  const counterpartIds = conversations.map((item) => item.userAId === user.id ? item.userBId : item.userAId);
  const profiles = await prisma.profile.findMany({ where: { userId: { in: counterpartIds } }, select: { userId: true, username: true, displayName: true, avatarUrl: true } });
  const profileById = new Map(profiles.map((profile) => [profile.userId, profile]));
  const listed = conversations.flatMap((conversation) => {
    const peerId = conversation.userAId === user.id ? conversation.userBId : conversation.userAId;
    const profile = profileById.get(peerId);
    return profile ? [{ conversation, profile, latest: conversation.messages[0] ?? null }] : [];
  });

  const selectedProfile = voi ? await prisma.profile.findUnique({ where: { username: voi.toLowerCase() }, select: { userId: true, username: true, displayName: true, avatarUrl: true, isPublic: true } }) : null;
  if (voi && (!selectedProfile || selectedProfile.userId === user.id)) notFound();
  const selectedConversation = selectedProfile
    ? await prisma.directConversation.findUnique({ where: { userAId_userBId: { userAId: [user.id, selectedProfile.userId].sort()[0], userBId: [user.id, selectedProfile.userId].sort()[1] } }, select: { id: true } })
    : null;
  if (selectedProfile && !selectedProfile.isPublic && !selectedConversation) notFound();
  const thread = selectedConversation ? await prisma.directMessage.findMany({ where: { conversationId: selectedConversation.id }, orderBy: { createdAt: "desc" }, take: 100 }) : [];
  thread.reverse();
  const block = selectedProfile ? await prisma.directMessageBlock.findFirst({
    where: { OR: [{ blockerId: user.id, blockedId: selectedProfile.userId }, { blockerId: selectedProfile.userId, blockedId: user.id }] },
    select: { blockerId: true },
  }) : null;
  const blockedByMe = block?.blockerId === user.id;
  const blockedByPeer = Boolean(block && !blockedByMe);

  return <div className="mx-auto max-w-6xl">
    <div className="mb-6 flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-moss/10 text-moss"><MessageCircle className="size-5" /></span><div><p className="eyebrow">JUNAI</p><h1 className="text-2xl font-semibold">Tin nhắn riêng</h1></div></div>
    <div className="grid min-h-[70vh] overflow-hidden rounded-3xl border border-line bg-surface md:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="border-b border-line md:border-b-0 md:border-r">
        <h2 className="px-4 py-4 text-sm font-semibold">Cuộc trò chuyện</h2>
        {listed.length ? <div className="max-h-[70vh] overflow-y-auto">{listed.map(({ conversation, profile, latest }) => <Link key={conversation.id} href={`/tin-nhan?voi=${encodeURIComponent(profile.username)}`} className={`flex gap-3 border-t border-line px-4 py-3 transition-colors hover:bg-paper ${selectedProfile?.userId === profile.userId ? "bg-paper" : ""}`}>
          <Avatar src={profile.avatarUrl} name={profile.displayName} />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{profile.displayName}</span><span className="mt-1 block truncate text-xs text-ink-muted">{latest ? `${latest.senderId === user.id ? "Bạn: " : ""}${latest.text}` : "Chưa có tin nhắn"}</span></span>
        </Link>)}</div> : <p className="border-t border-line px-4 py-4 text-sm text-ink-muted">Chưa có cuộc trò chuyện. Mở hồ sơ bạn đọc để bắt đầu.</p>}
      </aside>
      <section className="flex min-h-[55vh] min-w-0 flex-col">
        {selectedProfile ? <>
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3"><Avatar src={selectedProfile.avatarUrl} name={selectedProfile.displayName} /><div className="min-w-0"><h2 className="truncate text-sm font-semibold">{selectedProfile.displayName}</h2>{selectedProfile.isPublic ? <Link href={`/u/${selectedProfile.username}`} className="text-xs text-ink-muted hover:text-moss">@{selectedProfile.username}</Link> : <span className="text-xs text-ink-muted">@{selectedProfile.username}</span>}</div></div>
            <DirectMessageBlockButton username={selectedProfile.username} blockedByMe={blockedByMe} blockedByPeer={blockedByPeer} />
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
            {thread.length ? thread.map((message) => <article key={message.id} className={`flex ${message.senderId === user.id ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${message.senderId === user.id ? "bg-moss text-white" : "bg-paper text-ink"}`}>
                <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>
                <div className={`mt-1 flex items-center gap-2 text-[10px] ${message.senderId === user.id ? "text-white/75" : "text-ink-muted"}`}>
                  <time>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(message.createdAt)}</time>
                  {message.edited && <span>· Đã sửa</span>}
                  {message.senderId === user.id && <DirectMessageControls id={message.id} text={message.text} />}
                </div>
              </div>
            </article>) : <div className="grid h-full min-h-48 place-items-center text-center"><div><MessageCircle className="mx-auto size-7 text-moss/70" /><p className="mt-3 text-sm text-ink-muted">Hãy gửi lời chào đầu tiên.</p></div></div>}
          </div>
          {blockedByMe || blockedByPeer ? <p className="border-t border-line p-4 text-center text-sm text-ink-muted">{blockedByMe ? "Bạn đã chặn người dùng này. Bỏ chặn để tiếp tục trò chuyện." : "Bạn không thể gửi tin nhắn trong cuộc trò chuyện này."}</p> : <DirectMessageComposer username={selectedProfile.username} />}
        </> : <div className="grid flex-1 place-items-center p-8 text-center"><div><MessageCircle className="mx-auto size-8 text-moss/70" /><h2 className="mt-4 font-semibold">Chọn một cuộc trò chuyện</h2><p className="mt-2 text-sm text-ink-muted">Bạn có thể nhắn tin từ hồ sơ công khai của bạn đọc Junai.</p></div></div>}
      </section>
    </div>
  </div>;
}

function Avatar({ src, name }: { src: string | null; name: string }) {
  return <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-paper text-sm font-semibold text-moss">{src ? <img src={src} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}</span>;
}
