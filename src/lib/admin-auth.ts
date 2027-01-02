import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function getAdminUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/dang-nhap?next=/quan-tri");
  const adminIds = new Set(
    (process.env.JUNAI_ADMIN_USER_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean),
  );
  if (!adminIds.has(user.id)) redirect("/");
  return user;
}
