import { AuthForm } from "@/components/auth-form";

export default function SignInPage() {
  return <AuthCard title="Mừng bạn quay lại" subtitle="Đăng nhập để lưu tiến độ đọc, đánh giá và trò chuyện cùng cộng đồng."><AuthForm mode="sign-in" /></AuthCard>;
}

function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-900"><p className="mb-3 text-sm font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">JUNAI COMMUNITY</p><h1 className="mb-3 text-3xl font-bold tracking-tight">{title}</h1><p className="mb-8 text-sm leading-6 text-zinc-500">{subtitle}</p>{children}</section>;
}
