import { AuthForm } from "@/components/auth-form";

export default function SignInPage() {
  return <AuthCard title="Mừng bạn quay lại" subtitle="Đăng nhập để lưu tiến độ đọc, đánh giá và trò chuyện cùng cộng đồng."><AuthForm mode="sign-in" /></AuthCard>;
}

function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-md rounded-3xl border border-line bg-surface p-6 sm:p-8"><p className="eyebrow mb-3">JUNAI COMMUNITY</p><h1 className="mb-3 text-3xl font-semibold tracking-tight">{title}</h1><p className="mb-8 text-sm leading-6 text-ink-muted">{subtitle}</p>{children}</section>;
}
