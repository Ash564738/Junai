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
    const supabase = createClient();

    if (isSignUp) {
      const { data: result, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) setMessage(error.message);
      else if (!result.session) setMessage("Tạo tài khoản xong. Hãy kiểm tra email để xác nhận rồi đăng nhập.");
      else { router.push("/"); router.refresh(); }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
      else { router.push("/"); router.refresh(); }
    }
    setBusy(false);
  }

  return <form onSubmit={submit} className="space-y-4">
    <label className="block space-y-2 text-sm font-medium">Email<input name="email" type="email" autoComplete="email" required className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 font-normal outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950" /></label>
    <label className="block space-y-2 text-sm font-medium">Mật khẩu<input name="password" type="password" minLength={8} autoComplete={isSignUp ? "new-password" : "current-password"} required className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 font-normal outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950" /></label>
    {message && <p role="status" className="rounded-xl bg-zinc-100 p-3 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">{message}</p>}
    <button disabled={busy} className="w-full rounded-xl bg-zinc-900 px-4 py-3 font-semibold text-white transition-all duration-200 hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900">{busy ? "Đang xử lý…" : isSignUp ? "Tạo tài khoản" : "Đăng nhập"}</button>
    <p className="text-center text-sm text-zinc-500">{isSignUp ? "Đã có tài khoản?" : "Chưa có tài khoản?"} <Link className="font-medium text-zinc-900 underline underline-offset-4 dark:text-zinc-100" href={isSignUp ? "/dang-nhap" : "/dang-ky"}>{isSignUp ? "Đăng nhập" : "Đăng ký"}</Link></p>
  </form>;
}
