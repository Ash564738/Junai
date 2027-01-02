// src/lib/tag-colors.ts
import type { CSSProperties } from "react";

function hexToRgba(hex: string, alpha = 0.14): string {
  const clean = hex.replace("#", "").trim();

  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean;

  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);

  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function style(bg: string, text: string, ringColor?: string, alpha = 0.14): CSSProperties {
  return {
    backgroundColor: hexToRgba(bg, alpha),
    color: text,
    ["--tw-ring-color" as any]: hexToRgba(ringColor ?? bg, 0.2),
  } as CSSProperties;
}

function normalizeTag(tag: string): string {
  return tag
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function makeSet(tags: string[]) {
  return new Set(tags.map(normalizeTag));
}

function hasTag(set: Set<string>, tag: string): boolean {
  return set.has(tag);
}

const BLUE = makeSet([
  "Đọc kỹ NOTE",
]);

const GREEN = makeSet([
  "Các cp SK tâm thân",
  "Các cp SK",
  "1/vài cp SK tâm thân",
  "1/vài cp SK",
  "Toàn khiết tâm thân",
  "Toàn khiết",
  "Toàn khiết các kiếp",
  "Toàn khiết 1/vài kiếp",
  "Toàn khiết kiếp trước",
  "Toàn khiết kiếp này",
  "SK tâm thân",
  "SK",
  "SK các kiếp",
  "SK 1/vài kiếp",
  "SK kiếp trước",
  "SK kiếp này",
  "Cp phụ SK tâm thân",
  "Cp phụ SK",
]);

const GRAY = makeSet([
  "Các cp SK tâm",
  "1/vài cp SK tâm",
  "Các nam9 khiết tâm",
  "Các nam9 khiết dưa",
  "Các nam9 khiết cúc",
  "1/vài nam9 khiết",
  "1/vài nam9 khiết tâm",
  "1/vài nam9 khiết dưa",
  "1/vài nam9 khiết cúc",
  "Các công khiết",
  "Các công khiết tâm",
  "Các công khiết dưa",
  "Các công khiết cúc",
  "1/vài công khiết",
  "1/vài công khiết tâm",
  "1/vài công khiết dưa",
  "1/vài công khiết cúc",
  "Các thụ khiết",
  "Các thụ khiết tâm",
  "Các thụ khiết dưa",
  "Các thụ khiết cúc",
  "1/vài thụ khiết",
  "1/vài thụ khiết tâm",
  "1/vài thụ khiết dưa",
  "1/vài thụ khiết cúc",
  "SK tâm",
  "Top khiết",
  "Top khiết các kiếp",
  "Top khiết 1/vài kiếp",
  "Top khiết kiếp trước",
  "Top khiết kiếp này",
  "Top khiết tâm",
  "Top khiết dưa",
  "Top khiết cúc",
  "Bot khiết",
  "Bot khiết các kiếp",
  "Bot khiết 1/vài kiếp",
  "Bot khiết kiếp trước",
  "Bot khiết kiếp này",
  "Bot khiết tâm",
  "Bot khiết dưa",
  "Bot khiết cúc",
  "Nam1 khiết",
  "Nam1 khiết các kiếp",
  "Nam1 khiết 1/vài kiếp",
  "Nam1 khiết kiếp trước",
  "Nam1 khiết kiếp này",
  "Nam1 khiết tâm",
  "Nam1 khiết cúc",
  "Nam1 khiết dưa",
  "Nam2 khiết",
  "Nam2 khiết các kiếp",
  "Nam2 khiết 1/vài kiếp",
  "Nam2 khiết kiếp trước",
  "Nam2 khiết kiếp này",
  "Nam2 khiết tâm",
  "Nam2 khiết dưa",
  "Nam2 khiết cúc",
  "Nam3 khiết",
  "Nam3 khiết các kiếp",
  "Nam3 khiết 1/vài kiếp",
  "Nam3 khiết kiếp trước",
  "Nam3 khiết kiếp này",
  "Nam3 khiết tâm",
  "Nam3 khiết dưa",
  "Nam3 khiết cúc",
  "Nam4 khiết",
  "Nam4 khiết các kiếp",
  "Nam4 khiết 1/vài kiếp",
  "Nam4 khiết kiếp trước",
  "Nam4 khiết kiếp này",
  "Nam4 khiết tâm",
  "Nam4 khiết dưa",
  "Nam4 khiết cúc",
  "Công cp phụ khiết",
  "Công cp phụ khiết tâm",
  "Công cp phụ khiết dưa",
  "Công cp phụ khiết cúc",
  "Thụ cp phụ khiết",
  "Thụ cp phụ khiết tâm",
  "Thụ cp phụ khiết dưa",
  "Thụ cp phụ khiết cúc",
  "Top cp phụ khiết",
  "Top cp phụ khiết tâm",
  "Top cp phụ khiết dưa",
  "Top cp phụ khiết cúc",
  "Bot cp phụ khiết",
  "Bot cp phụ khiết tâm",
  "Bot cp phụ khiết dưa",
  "Bot cp phụ khiết cúc",
]);

const AMBER = makeSet([
  "Các cp KK tâm",
  "1/vài cp KK tâm",
  "Các nam9 KK tâm",
  "1/vài nam9 KK tâm",
  "Các công KK tâm",
  "1/vài công KK tâm",
  "Các thụ KK tâm",
  "1/vài thụ KK tâm",
  "Cả 2 KK tâm",
  "Công KK tâm",
  "Thụ KK tâm",
  "Nam1 KK tâm",
  "Nam2 KK tâm",
  "Nam3 KK tâm",
  "Nam4 KK tâm",
  "Công cp phụ KK tâm",
  "Thụ cp phụ KK tâm",
  "Các top KK tâm",
  "1/vài top KK tâm",
  "Các bot KK tâm",
  "1/vài bot KK tâm",
  "Top KK tâm",
  "Bot KK tâm",
  "Top cp phụ KK tâm",
  "Bot cp phụ KK tâm",
]);

const RED = makeSet([
  "Có LÔI",
  "Cp phụ có LÔI",
  "KK",
  "KK các kiếp",
  "KK 1/vài kiếp",
  "KK kiếp trước",
  "KK kiếp này",
  "Các cp KK",
  "Các cp KK dưa",
  "Các cp KK cúc",
  "1/vài cp KK",
  "1/vài cp KK dưa",
  "1/vài cp KK cúc",
  "Các nam9 KK",
  "Các nam9 KK dưa",
  "Các nam9 KK cúc",
  "1/vài nam9 KK",
  "1/vài nam9 KK dưa",
  "1/vài nam9 KK cúc",
  "Các công KK",
  "Các công KK dưa",
  "Các công KK cúc",
  "1/vài công KK",
  "1/vài công KK dưa",
  "1/vài công KK cúc",
  "Các thụ KK",
  "Các thụ KK dưa",
  "Các thụ KK cúc",
  "1/vài thụ KK",
  "1/vài thụ KK dưa",
  "1/vài thụ KK cúc",
  "Cả 2 KK dưa",
  "Cả 2 KK cúc",
  "Top KK",
  "Top KK các kiếp",
  "Top KK 1/vài kiếp",
  "Top KK kiếp trước",
  "Top KK kiếp này",
  "Top KK dưa",
  "Top KK cúc",
  "Bot KK",
  "Bot KK các kiếp",
  "Bot KK 1/vài kiếp",
  "Bot KK kiếp trước",
  "Bot KK kiếp này",
  "Bot KK dưa",
  "Bot KK cúc",
  "Nam1 KK",
  "Nam1 KK các kiếp",
  "Nam1 KK 1/vài kiếp",
  "Nam1 KK kiếp trước",
  "Nam1 KK kiếp này",
  "Nam1 KK dưa",
  "Nam1 KK cúc",
  "Nam2 KK",
  "Nam2 KK các kiếp",
  "Nam2 KK 1/vài kiếp",
  "Nam2 KK kiếp trước",
  "Nam2 KK kiếp này",
  "Nam2 KK dưa",
  "Nam2 KK cúc",
  "Nam3 KK",
  "Nam3 KK các kiếp",
  "Nam3 KK 1/vài kiếp",
  "Nam3 KK kiếp trước",
  "Nam3 KK kiếp này",
  "Nam3 KK dưa",
  "Nam3 KK cúc",
  "Nam4 KK",
  "Nam4 KK các kiếp",
  "Nam4 KK 1/vài kiếp",
  "Nam4 KK kiếp trước",
  "Nam4 KK kiếp này",
  "Nam4 KK dưa",
  "Nam4 KK cúc",
  "Công cp phụ KK",
  "Công cp phụ KK dưa",
  "Công cp phụ KK cúc",
  "Thụ cp phụ KK",
  "Thụ cp phụ KK dưa",
  "Thụ cp phụ KK cúc",
  "Top cp phụ KK",
  "Top cp phụ KK dưa",
  "Top cp phụ KK cúc",
  "Bot cp phụ KK",
  "Bot cp phụ KK dưa",
  "Bot cp phụ KK cúc",
]);

const PURPLE = makeSet([
  "SK?",
  "Truyện không nhắc (rõ)",
  "Các kiếp không nhắc (rõ)",
  "Các kiếp top không nhắc (rõ)",
  "Các kiếp bot không nhắc (rõ)",
  "1/vài kiếp không nhắc (rõ)",
  "1/vài kiếp top không nhắc (rõ)",
  "1/vài kiếp bot không nhắc (rõ)",
  "Kiếp trước không nhắc (rõ)",
  "Kiếp trước top không nhắc (rõ)",
  "Kiếp trước bot không nhắc (rõ)",
  "Kiếp này không nhắc (rõ)",
  "Kiếp này top không nhắc (rõ)",
  "Kiếp này bot không nhắc (rõ)",
  "Các cp không nhắc (rõ)",
  "1/vài cp không nhắc (rõ)",
  "Các nam9 không nhắc (rõ)",
  "1/vài nam9 không nhắc (rõ)",
  "Các công không nhắc (rõ)",
  "1/vài công không nhắc (rõ)",
  "Các thụ không nhắc (rõ)",
  "1/vài thụ không nhắc (rõ)",
  "Các top không nhắc (rõ)",
  "1/vài top không nhắc (rõ)",
  "Các bot không nhắc (rõ)",
  "1/vài bot không nhắc (rõ)",
  "Cả 2 không nhắc (rõ)",
  "Top không nhắc (rõ)",
  "Bot không nhắc (rõ)",
  "Nam1 không nhắc (rõ)",
  "Nam2 không nhắc (rõ)",
  "Nam3 không nhắc (rõ)",
  "Nam4 không nhắc (rõ)",
  "Cp phụ không nhắc (rõ)",
  "Top cp phụ không nhắc (rõ)",
  "Bot cp phụ không nhắc (rõ)",
  "Công không nhắc (rõ)",
  "Thụ không nhắc (rõ)",
]);

const BLACK = makeSet([
  "LÔI nặng",
  "Không khuyến khích đọc",
]);

export function purityTagStyle(tag: string): CSSProperties {
  const t = normalizeTag(tag);

  if (hasTag(BLACK, t)) {
    return style("#30322f", "#ffffff", "#30322f", 0.92);
  }

  if (hasTag(BLUE, t)) {
    return style("#d9e7ec", "#394f5a", "#d9e7ec", 0.8);
  }

  if (hasTag(GREEN, t)) {
    return style("#dce8dc", "#385342", "#dce8dc", 0.8);
  }

  if (hasTag(GRAY, t)) {
    return style("#e8eaed", "#374151", "#e8eaed", 0.88);
  }

  if (hasTag(AMBER, t)) {
    return style("#efe4ce", "#6e5732", "#efe4ce", 0.8);
  }

  if (hasTag(RED, t)) {
    return style("#efdfdc", "#744944", "#efdfdc", 0.8);
  }

  if (hasTag(PURPLE, t)) {
    return style("#e5e0ea", "#5c5367", "#e5e0ea", 0.8);
  }

  return style("#f4f4f5", "#52525b", "#e4e4e7", 0.8);
}

export function statusClass(status?: string | null) {
  const s = (status ?? "").trim().toLowerCase();
  if (s === "hoàn" || s.includes("end"))
    return "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-400/20";
  if (s.includes("chưa có bản dịch") || s.includes("on-going"))
    return "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-400/20";
  if (s.includes("drop") || s.includes("bay màu"))
    return "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-400/20";
  return "bg-zinc-100 text-zinc-600 ring-zinc-500/20";
}
