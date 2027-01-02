import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/profile";
import { ProfileEditor } from "@/components/profile-editor";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/dang-nhap?next=/tai-khoan");
  const profile = await ensureProfile(user);
  return <section className="mx-auto max-w-4xl">
    <header className="mb-8 border-b border-line pb-6"><p className="eyebrow mb-2">TÀI KHOẢN</p><h1 className="text-3xl font-semibold tracking-tight">Hồ sơ của bạn</h1><p className="mt-2 text-sm text-ink-muted">Quản lý thông tin hiển thị và quyền riêng tư.</p></header>
    <ProfileEditor profile={profile} />
  </section>;
}
