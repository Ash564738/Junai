"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const isSignUp = mode === "sign-up";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const displayName = String(data.get("displayName") ?? "").trim();
    const supabase = createClient();

    try {
    if (isSignUp) {
      if (!displayName || displayName.length > 60) { setMessage("Tên hiển thị cần từ 1 đến 60 ký tự."); setBusy(false); return; }
      const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
      const siteUrl = configuredSiteUrl || window.location.origin;
      const { data: result, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${siteUrl}/auth/callback`, data: { display_name: displayName } },
      });
      if (error) setMessage(error.message);
      else if (!result.session) setMessage("Tạo tài khoản xong. Hãy kiểm tra email để xác nhận rồi đăng nhập.");
      else { router.push("/"); router.refresh(); }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
      else { router.push("/"); router.refresh(); }
    }
    } catch { setMessage("Có lỗi kết nối. Hãy kiểm tra mạng rồi thử lại."); }
    setBusy(false);
  }

  return <form onSubmit={submit} className="space-y-4">
    {isSignUp && <label className="block space-y-2 text-sm font-medium">Tên hiển thị<input name="displayName" type="text" autoComplete="name" maxLength={60} required className="field" /></label>}
    <label className="block space-y-2 text-sm font-medium">Email<input name="email" type="email" autoComplete="email" required className="field" /></label>
    <label className="block space-y-2 text-sm font-medium">Mật khẩu<input name="password" type="password" minLength={8} autoComplete={isSignUp ? "new-password" : "current-password"} required className="field" /></label>
    {message && <p role="status" className="rounded-xl bg-paper p-3 text-sm text-ink-muted">{message}</p>}
    <button disabled={busy} className="button-primary w-full justify-center">{busy ? "Đang xử lý…" : isSignUp ? "Tạo tài khoản" : "Đăng nhập"}</button>
    <p className="text-center text-sm text-ink-muted">{isSignUp ? "Đã có tài khoản?" : "Chưa có tài khoản?"} <Link className="font-semibold text-moss underline underline-offset-4" href={isSignUp ? "/dang-nhap" : "/dang-ky"}>{isSignUp ? "Đăng nhập" : "Đăng ký"}</Link></p>
  </form>;
}
