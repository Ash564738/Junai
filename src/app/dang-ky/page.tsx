import { AuthForm } from "@/components/auth-form";

export default function SignUpPage() {
  return <section className="mx-auto max-w-md rounded-3xl border border-line bg-surface p-6 sm:p-8"><p className="eyebrow mb-3">JUNAI COMMUNITY</p><h1 className="mb-3 text-3xl font-semibold tracking-tight">Tạo tài khoản</h1><p className="mb-8 text-sm leading-6 text-ink-muted">Lưu truyện vào kệ cá nhân, ghi tiến độ và chia sẻ cảm nhận.</p><AuthForm mode="sign-up" /></section>;
}
