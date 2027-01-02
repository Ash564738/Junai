"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteAccount, saveProfile } from "@/app/actions/profile";
import { createClient } from "@/lib/supabase/client";
import { ConfirmButton } from "@/components/confirmation-dialog";

type ProfileData = { username: string; displayName: string; bio: string | null; avatarUrl: string | null; isPublic: boolean };

export function ProfileEditor({ profile }: { profile: ProfileData }) {
  const router = useRouter();
  const [preview, setPreview] = useState(profile.avatarUrl);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  useEffect(() => () => { if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  async function handleAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setMessage("Chọn ảnh JPEG, PNG hoặc WebP nhỏ hơn 5 MB.");
      return;
    }
    const sourceUrl = URL.createObjectURL(file);
    try {
      const image = new Image(); image.src = sourceUrl; await image.decode();
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 512;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Trình duyệt không thể xử lý ảnh này.");
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 512, 512);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Không cắt được ảnh.")), "image/jpeg", 0.88));
      const cropped = new File([blob], "junai-avatar.jpg", { type: "image/jpeg" });
      setPreview(URL.createObjectURL(cropped));
      setMessage("");
      const formData = new FormData(); formData.set("avatar", cropped);
      setUploading(true); setUploadProgress(0);
      const request = new XMLHttpRequest();
      request.open("POST", "/api/profile/avatar");
      request.upload.onprogress = (progressEvent) => { if (progressEvent.lengthComputable) setUploadProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100)); };
      request.onload = () => {
        setUploading(false);
        const response = JSON.parse(request.responseText || "{}");
        if (request.status >= 200 && request.status < 300) { setMessage("Ảnh đại diện đã được lưu."); setPreview(response.avatarUrl); router.refresh(); }
        else { setMessage(response.error || "Không tải được ảnh lên."); setPreview(profile.avatarUrl); }
      };
      request.onerror = () => { setUploading(false); setMessage("Mạng đang gián đoạn. Hãy thử lại."); setPreview(profile.avatarUrl); };
      request.send(formData);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không thể xử lý ảnh này."); }
    finally { URL.revokeObjectURL(sourceUrl); }
  }

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try { const result = await saveProfile(formData); router.push(`/u/${result.username}`); router.refresh(); }
      catch (error) { setMessage(error instanceof Error ? error.message : "Không lưu được hồ sơ."); }
    });
  }

  async function handleDelete() {
    await deleteAccount();
    router.replace("/");
    router.refresh();
  }

  return <div className="space-y-6">
    <section className="flex flex-wrap items-center gap-5 rounded-3xl border border-line bg-surface p-5 sm:p-7">
      <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full bg-paper text-2xl font-semibold text-moss">
        {preview ? <img src={preview} alt="Xem trước ảnh đại diện" className="h-full w-full object-cover" /> : profile.displayName.slice(0, 1).toUpperCase()}
      </div>
      <div><h2 className="text-lg font-semibold">Ảnh đại diện</h2><p className="mt-1 text-sm text-ink-muted">JPG, PNG hoặc WebP · tối đa 5 MB. Ảnh được cắt vuông tự động.</p><label className="button-secondary mt-3 cursor-pointer">{uploading ? `Đang tải ${uploadProgress}%` : "Chọn ảnh"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={handleAvatar} className="sr-only" /></label>{uploading && <div className="mt-3 h-1.5 w-56 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-moss transition-all duration-200" style={{ width: `${uploadProgress}%` }} /></div>}</div>
    </section>
    <form onSubmit={handleSave} className="max-w-none space-y-5 rounded-3xl border border-line bg-surface p-5 sm:p-7">
      <label className="block space-y-2"><span className="text-sm font-semibold">Tên hiển thị</span><input name="displayName" defaultValue={profile.displayName} required maxLength={60} className="field" /></label>
      <label className="block space-y-2"><span className="text-sm font-semibold">Username</span><div className="flex items-center rounded-xl border border-line bg-surface pl-3 text-sm text-ink-muted"><span>@</span><input name="username" defaultValue={profile.username} required minLength={3} maxLength={24} pattern="[a-zA-Z0-9_]{3,24}" className="min-w-0 flex-1 rounded-xl bg-transparent px-2 py-3 text-ink outline-none" /></div><span className="text-xs text-ink-muted">3–24 ký tự, chữ không dấu, số hoặc gạch dưới.</span></label>
      <label className="block space-y-2"><span className="text-sm font-semibold">Giới thiệu</span><textarea name="bio" defaultValue={profile.bio ?? ""} rows={4} maxLength={500} placeholder="Chia sẻ một chút về gu đọc của bạn…" className="field resize-y" /></label>
      <label className="flex items-start gap-3 rounded-xl bg-paper p-4"><input type="checkbox" name="isPublic" defaultChecked={profile.isPublic} className="mt-1 size-4 accent-moss" /><span><span className="block text-sm font-semibold">Hồ sơ công khai</span><span className="mt-1 block text-xs text-ink-muted">Cho phép mọi người xem hồ sơ và hoạt động cộng đồng của bạn.</span></span></label>
      {message && <p role="status" className="rounded-xl bg-paper px-4 py-3 text-sm">{message}</p>}
      <button className="button-primary" disabled={pending}>{pending ? "Đang lưu…" : "Lưu thay đổi"}</button>
    </form>
    <section className="rounded-3xl border border-danger/25 bg-surface p-5 sm:p-7"><p className="mb-3 text-sm font-semibold text-danger">Vùng nguy hiểm</p><p className="mb-4 max-w-xl text-sm text-ink-muted">Xóa tài khoản sẽ xóa dữ liệu cộng đồng thuộc về bạn. Nội dung thư viện không bị ảnh hưởng.</p><ConfirmButton title="Xóa tài khoản Junai?" description="Tài khoản, hồ sơ, kệ sách, đánh giá, bình luận và tin nhắn riêng của bạn sẽ bị xóa. Thao tác này không thể hoàn tác." confirmLabel="Xóa tài khoản" onConfirm={handleDelete} className="button-secondary border-danger/40 text-danger hover:bg-danger/5">Xóa tài khoản</ConfirmButton></section>
    <AccountSecurity />
  </div>;
}

function AccountSecurity() {
  const [message, setMessage] = useState(""); const [pending, startTransition] = useTransition();
  function change(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    const password = String(data.get("password") ?? ""); const confirmation = String(data.get("confirmation") ?? "");
    if (password.length < 8) { setMessage("Mật khẩu cần ít nhất 8 ký tự."); return; }
    if (password !== confirmation) { setMessage("Hai mật khẩu chưa trùng nhau."); return; }
    startTransition(async () => { const { error } = await createClient().auth.updateUser({ password }); setMessage(error ? error.message : "Đã cập nhật mật khẩu."); if (!error) form.reset(); });
  }
  return <section className="rounded-3xl border border-line bg-surface p-5 sm:p-7"><h2 className="mb-2 text-lg font-semibold">Bảo mật tài khoản</h2><p className="mb-4 text-sm text-ink-muted">Đổi mật khẩu cho tài khoản Junai.</p><form onSubmit={change} className="grid max-w-3xl gap-3 sm:grid-cols-2"><label className="space-y-2 text-sm font-medium">Mật khẩu mới<input name="password" type="password" minLength={8} autoComplete="new-password" required className="field" /></label><label className="space-y-2 text-sm font-medium">Nhập lại mật khẩu<input name="confirmation" type="password" minLength={8} autoComplete="new-password" required className="field" /></label><div className="flex items-center gap-3 sm:col-span-2"><button disabled={pending} className="button-secondary">{pending ? "Đang lưu…" : "Đổi mật khẩu"}</button>{message && <p role="status" className="text-sm text-ink-muted">{message}</p>}</div></form></section>;
}
