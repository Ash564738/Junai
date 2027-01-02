import type { User } from "@supabase/supabase-js";
import prisma from "@/lib/prisma";

function readableName(user: User) {
  const value = user.user_metadata?.display_name ?? user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "Bạn đọc Junai";
  return String(value).replace(/[<>]/g, "").trim().slice(0, 60) || "Bạn đọc Junai";
}

export async function ensureProfile(user: User) {
  const suffix = user.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10).toLowerCase();
  return prisma.profile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      username: `docgia-${suffix}`,
      displayName: readableName(user),
    },
    update: {},
  });
}
