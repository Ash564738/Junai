"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send, Shield, ShieldOff } from "lucide-react";
import { blockDirectMessages, deleteDirectMessage, editDirectMessage, sendDirectMessage, unblockDirectMessages } from "@/app/actions/direct-messages";
import { ConfirmButton } from "@/components/confirmation-dialog";

export function DirectMessageComposer({ username }: { username: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("username", username);
    startTransition(async () => {
      try {
        await sendDirectMessage(data);
        form.reset();
        setMessage("Đã gửi tin nhắn.");
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Không gửi được tin nhắn.");
      }
    });
  }
  return <form onSubmit={submit} className="flex items-end gap-2 border-t border-line p-3 sm:p-4">
    <label className="min-w-0 flex-1"><span className="sr-only">Tin nhắn</span><textarea name="text" required maxLength={2000} rows={2} placeholder="Viết tin nhắn riêng…" className="field max-h-32 min-h-11 resize-y" /></label>
    <button disabled={pending} className="button-primary !min-h-11 !px-3" aria-label="Gửi tin nhắn"><Send className="size-4" /></button>
    {message && <span role="status" className="sr-only">{message}</span>}
  </form>;
}

export function DirectMessageControls({ id, text }: { id: string; text: string }) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("messageId", id);
    startTransition(async () => {
      try {
        await editDirectMessage(data);
        setEditing(false);
        setMessage("Đã sửa.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Không sửa được tin nhắn.");
      }
    });
  }
  async function remove() {
    const data = new FormData();
    data.set("messageId", id);
    await deleteDirectMessage(data);
  }
  return <div className="mt-1 flex items-center gap-3 text-xs">
    {!editing && <button type="button" onClick={() => setEditing(true)} className="text-ink-muted hover:text-ink">Sửa</button>}
    <ConfirmButton title="Xóa tin nhắn?" description="Tin nhắn này sẽ bị xóa khỏi cuộc trò chuyện của cả hai người." onConfirm={remove}>Xóa</ConfirmButton>
    {message && <span role="status" className="text-ink-muted">{message}</span>}
    {editing && <form onSubmit={save} className="basis-full space-y-2"><textarea name="text" defaultValue={text} required maxLength={2000} rows={2} className="field" /><div className="flex gap-2"><button disabled={pending} className="button-secondary !min-h-8 !px-3 !py-1.5 text-xs">Lưu</button><button type="button" onClick={() => setEditing(false)} className="text-xs text-ink-muted">Hủy</button></div></form>}
  </div>;
}

export function DirectMessageBlockButton({ username, blockedByMe, blockedByPeer }: { username: string; blockedByMe: boolean; blockedByPeer: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  if (blockedByPeer) return <p className="text-xs text-ink-muted">Bạn không thể gửi tin nhắn trong cuộc trò chuyện này.</p>;
  function toggle() {
    const data = new FormData();
    data.set("username", username);
    startTransition(async () => {
      try {
        if (blockedByMe) await unblockDirectMessages(data);
        else await blockDirectMessages(data);
        setMessage(blockedByMe ? "Đã bỏ chặn." : "Đã chặn người dùng.");
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Không cập nhật được.");
      }
    });
  }
  return <div className="flex items-center gap-3">
    <button type="button" disabled={pending} onClick={toggle} className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-danger">{blockedByMe ? <ShieldOff className="size-3.5" /> : <Shield className="size-3.5" />}{blockedByMe ? "Bỏ chặn" : "Chặn"}</button>
    {message && <span role="status" className="text-xs text-ink-muted">{message}</span>}
  </div>;
}
