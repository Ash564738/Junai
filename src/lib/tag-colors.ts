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
  "Äá»c ká»¹ NOTE",
]);

const GREEN = makeSet([
  "CÃ¡c cp SK tÃ¢m thÃ¢n",
  "CÃ¡c cp SK",
  "1/vÃ i cp SK tÃ¢m thÃ¢n",
  "1/vÃ i cp SK",
  "ToÃ n khiáº¿t tÃ¢m thÃ¢n",
  "ToÃ n khiáº¿t",
  "ToÃ n khiáº¿t cÃ¡c kiáº¿p",
  "ToÃ n khiáº¿t 1/vÃ i kiáº¿p",
  "ToÃ n khiáº¿t kiáº¿p trÆ°á»›c",
  "ToÃ n khiáº¿t kiáº¿p nÃ y",
  "SK tÃ¢m thÃ¢n",
  "SK",
  "SK cÃ¡c kiáº¿p",
  "SK 1/vÃ i kiáº¿p",
  "SK kiáº¿p trÆ°á»›c",
  "SK kiáº¿p nÃ y",
  "Cp phá»¥ SK tÃ¢m thÃ¢n",
  "Cp phá»¥ SK",
]);

const GRAY = makeSet([
  "CÃ¡c cp SK tÃ¢m",
  "1/vÃ i cp SK tÃ¢m",
  "CÃ¡c nam9 khiáº¿t tÃ¢m",
  "CÃ¡c nam9 khiáº¿t dÆ°a",
  "CÃ¡c nam9 khiáº¿t cÃºc",
  "1/vÃ i nam9 khiáº¿t",
  "1/vÃ i nam9 khiáº¿t tÃ¢m",
  "1/vÃ i nam9 khiáº¿t dÆ°a",
  "1/vÃ i nam9 khiáº¿t cÃºc",
  "CÃ¡c cÃ´ng khiáº¿t",
  "CÃ¡c cÃ´ng khiáº¿t tÃ¢m",
  "CÃ¡c cÃ´ng khiáº¿t dÆ°a",
  "CÃ¡c cÃ´ng khiáº¿t cÃºc",
  "1/vÃ i cÃ´ng khiáº¿t",
  "1/vÃ i cÃ´ng khiáº¿t tÃ¢m",
  "1/vÃ i cÃ´ng khiáº¿t dÆ°a",
  "1/vÃ i cÃ´ng khiáº¿t cÃºc",
  "CÃ¡c thá»¥ khiáº¿t",
  "CÃ¡c thá»¥ khiáº¿t tÃ¢m",
  "CÃ¡c thá»¥ khiáº¿t dÆ°a",
  "CÃ¡c thá»¥ khiáº¿t cÃºc",
  "1/vÃ i thá»¥ khiáº¿t",
  "1/vÃ i thá»¥ khiáº¿t tÃ¢m",
  "1/vÃ i thá»¥ khiáº¿t dÆ°a",
  "1/vÃ i thá»¥ khiáº¿t cÃºc",
  "SK tÃ¢m",
  "Top khiáº¿t",
  "Top khiáº¿t cÃ¡c kiáº¿p",
  "Top khiáº¿t 1/vÃ i kiáº¿p",
  "Top khiáº¿t kiáº¿p trÆ°á»›c",
  "Top khiáº¿t kiáº¿p nÃ y",
  "Top khiáº¿t tÃ¢m",
  "Top khiáº¿t dÆ°a",
  "Top khiáº¿t cÃºc",
  "Bot khiáº¿t",
  "Bot khiáº¿t cÃ¡c kiáº¿p",
  "Bot khiáº¿t 1/vÃ i kiáº¿p",
  "Bot khiáº¿t kiáº¿p trÆ°á»›c",
  "Bot khiáº¿t kiáº¿p nÃ y",
  "Bot khiáº¿t tÃ¢m",
  "Bot khiáº¿t dÆ°a",
  "Bot khiáº¿t cÃºc",
  "Nam1 khiáº¿t",
  "Nam1 khiáº¿t cÃ¡c kiáº¿p",
  "Nam1 khiáº¿t 1/vÃ i kiáº¿p",
  "Nam1 khiáº¿t kiáº¿p trÆ°á»›c",
  "Nam1 khiáº¿t kiáº¿p nÃ y",
  "Nam1 khiáº¿t tÃ¢m",
  "Nam1 khiáº¿t cÃºc",
  "Nam1 khiáº¿t dÆ°a",
  "Nam2 khiáº¿t",
  "Nam2 khiáº¿t cÃ¡c kiáº¿p",
  "Nam2 khiáº¿t 1/vÃ i kiáº¿p",
  "Nam2 khiáº¿t kiáº¿p trÆ°á»›c",
  "Nam2 khiáº¿t kiáº¿p nÃ y",
  "Nam2 khiáº¿t tÃ¢m",
  "Nam2 khiáº¿t dÆ°a",
  "Nam2 khiáº¿t cÃºc",
  "Nam3 khiáº¿t",
  "Nam3 khiáº¿t cÃ¡c kiáº¿p",
  "Nam3 khiáº¿t 1/vÃ i kiáº¿p",
  "Nam3 khiáº¿t kiáº¿p trÆ°á»›c",
  "Nam3 khiáº¿t kiáº¿p nÃ y",
  "Nam3 khiáº¿t tÃ¢m",
  "Nam3 khiáº¿t dÆ°a",
  "Nam3 khiáº¿t cÃºc",
  "Nam4 khiáº¿t",
  "Nam4 khiáº¿t cÃ¡c kiáº¿p",
  "Nam4 khiáº¿t 1/vÃ i kiáº¿p",
  "Nam4 khiáº¿t kiáº¿p trÆ°á»›c",
  "Nam4 khiáº¿t kiáº¿p nÃ y",
  "Nam4 khiáº¿t tÃ¢m",
  "Nam4 khiáº¿t dÆ°a",
  "Nam4 khiáº¿t cÃºc",
  "CÃ´ng cp phá»¥ khiáº¿t",
  "CÃ´ng cp phá»¥ khiáº¿t tÃ¢m",
  "CÃ´ng cp phá»¥ khiáº¿t dÆ°a",
  "CÃ´ng cp phá»¥ khiáº¿t cÃºc",
  "Thá»¥ cp phá»¥ khiáº¿t",
  "Thá»¥ cp phá»¥ khiáº¿t tÃ¢m",
  "Thá»¥ cp phá»¥ khiáº¿t dÆ°a",
  "Thá»¥ cp phá»¥ khiáº¿t cÃºc",
  "Top cp phá»¥ khiáº¿t",
  "Top cp phá»¥ khiáº¿t tÃ¢m",
  "Top cp phá»¥ khiáº¿t dÆ°a",
  "Top cp phá»¥ khiáº¿t cÃºc",
  "Bot cp phá»¥ khiáº¿t",
  "Bot cp phá»¥ khiáº¿t tÃ¢m",
  "Bot cp phá»¥ khiáº¿t dÆ°a",
  "Bot cp phá»¥ khiáº¿t cÃºc",
]);

const AMBER = makeSet([
  "CÃ¡c cp KK tÃ¢m",
  "1/vÃ i cp KK tÃ¢m",
  "CÃ¡c nam9 KK tÃ¢m",
  "1/vÃ i nam9 KK tÃ¢m",
  "CÃ¡c cÃ´ng KK tÃ¢m",
  "1/vÃ i cÃ´ng KK tÃ¢m",
  "CÃ¡c thá»¥ KK tÃ¢m",
  "1/vÃ i thá»¥ KK tÃ¢m",
  "Cáº£ 2 KK tÃ¢m",
  "CÃ´ng KK tÃ¢m",
  "Thá»¥ KK tÃ¢m",
  "Nam1 KK tÃ¢m",
  "Nam2 KK tÃ¢m",
  "Nam3 KK tÃ¢m",
  "Nam4 KK tÃ¢m",
  "CÃ´ng cp phá»¥ KK tÃ¢m",
  "Thá»¥ cp phá»¥ KK tÃ¢m",
  "CÃ¡c top KK tÃ¢m",
  "1/vÃ i top KK tÃ¢m",
  "CÃ¡c bot KK tÃ¢m",
  "1/vÃ i bot KK tÃ¢m",
  "Top KK tÃ¢m",
  "Bot KK tÃ¢m",
  "Top cp phá»¥ KK tÃ¢m",
  "Bot cp phá»¥ KK tÃ¢m",
]);

const RED = makeSet([
  "CÃ³ LÃ”I",
  "Cp phá»¥ cÃ³ LÃ”I",
  "KK",
  "KK cÃ¡c kiáº¿p",
  "KK 1/vÃ i kiáº¿p",
  "KK kiáº¿p trÆ°á»›c",
  "KK kiáº¿p nÃ y",
  "CÃ¡c cp KK",
  "CÃ¡c cp KK dÆ°a",
  "CÃ¡c cp KK cÃºc",
  "1/vÃ i cp KK",
  "1/vÃ i cp KK dÆ°a",
  "1/vÃ i cp KK cÃºc",
  "CÃ¡c nam9 KK",
  "CÃ¡c nam9 KK dÆ°a",
  "CÃ¡c nam9 KK cÃºc",
  "1/vÃ i nam9 KK",
  "1/vÃ i nam9 KK dÆ°a",
  "1/vÃ i nam9 KK cÃºc",
  "CÃ¡c cÃ´ng KK",
  "CÃ¡c cÃ´ng KK dÆ°a",
  "CÃ¡c cÃ´ng KK cÃºc",
  "1/vÃ i cÃ´ng KK",
  "1/vÃ i cÃ´ng KK dÆ°a",
  "1/vÃ i cÃ´ng KK cÃºc",
  "CÃ¡c thá»¥ KK",
  "CÃ¡c thá»¥ KK dÆ°a",
  "CÃ¡c thá»¥ KK cÃºc",
  "1/vÃ i thá»¥ KK",
  "1/vÃ i thá»¥ KK dÆ°a",
  "1/vÃ i thá»¥ KK cÃºc",
  "Cáº£ 2 KK dÆ°a",
  "Cáº£ 2 KK cÃºc",
  "Top KK",
  "Top KK cÃ¡c kiáº¿p",
  "Top KK 1/vÃ i kiáº¿p",
  "Top KK kiáº¿p trÆ°á»›c",
  "Top KK kiáº¿p nÃ y",
  "Top KK dÆ°a",
  "Top KK cÃºc",
  "Bot KK",
  "Bot KK cÃ¡c kiáº¿p",
  "Bot KK 1/vÃ i kiáº¿p",
  "Bot KK kiáº¿p trÆ°á»›c",
  "Bot KK kiáº¿p nÃ y",
  "Bot KK dÆ°a",
  "Bot KK cÃºc",
  "Nam1 KK",
  "Nam1 KK cÃ¡c kiáº¿p",
  "Nam1 KK 1/vÃ i kiáº¿p",
  "Nam1 KK kiáº¿p trÆ°á»›c",
  "Nam1 KK kiáº¿p nÃ y",
  "Nam1 KK dÆ°a",
  "Nam1 KK cÃºc",
  "Nam2 KK",
  "Nam2 KK cÃ¡c kiáº¿p",
  "Nam2 KK 1/vÃ i kiáº¿p",
  "Nam2 KK kiáº¿p trÆ°á»›c",
  "Nam2 KK kiáº¿p nÃ y",
  "Nam2 KK dÆ°a",
  "Nam2 KK cÃºc",
  "Nam3 KK",
  "Nam3 KK cÃ¡c kiáº¿p",
  "Nam3 KK 1/vÃ i kiáº¿p",
  "Nam3 KK kiáº¿p trÆ°á»›c",
  "Nam3 KK kiáº¿p nÃ y",
  "Nam3 KK dÆ°a",
  "Nam3 KK cÃºc",
  "Nam4 KK",
  "Nam4 KK cÃ¡c kiáº¿p",
  "Nam4 KK 1/vÃ i kiáº¿p",
  "Nam4 KK kiáº¿p trÆ°á»›c",
  "Nam4 KK kiáº¿p nÃ y",
  "Nam4 KK dÆ°a",
  "Nam4 KK cÃºc",
  "CÃ´ng cp phá»¥ KK",
  "CÃ´ng cp phá»¥ KK dÆ°a",
  "CÃ´ng cp phá»¥ KK cÃºc",
  "Thá»¥ cp phá»¥ KK",
  "Thá»¥ cp phá»¥ KK dÆ°a",
  "Thá»¥ cp phá»¥ KK cÃºc",
  "Top cp phá»¥ KK",
  "Top cp phá»¥ KK dÆ°a",
  "Top cp phá»¥ KK cÃºc",
  "Bot cp phá»¥ KK",
  "Bot cp phá»¥ KK dÆ°a",
  "Bot cp phá»¥ KK cÃºc",
]);

const PURPLE = makeSet([
  "SK?",
  "Truyá»‡n khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c kiáº¿p khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c kiáº¿p top khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c kiáº¿p bot khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i kiáº¿p khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i kiáº¿p top khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i kiáº¿p bot khÃ´ng nháº¯c (rÃµ)",
  "Kiáº¿p trÆ°á»›c khÃ´ng nháº¯c (rÃµ)",
  "Kiáº¿p trÆ°á»›c top khÃ´ng nháº¯c (rÃµ)",
  "Kiáº¿p trÆ°á»›c bot khÃ´ng nháº¯c (rÃµ)",
  "Kiáº¿p nÃ y khÃ´ng nháº¯c (rÃµ)",
  "Kiáº¿p nÃ y top khÃ´ng nháº¯c (rÃµ)",
  "Kiáº¿p nÃ y bot khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c cp khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i cp khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c nam9 khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i nam9 khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c cÃ´ng khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i cÃ´ng khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c thá»¥ khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i thá»¥ khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c top khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i top khÃ´ng nháº¯c (rÃµ)",
  "CÃ¡c bot khÃ´ng nháº¯c (rÃµ)",
  "1/vÃ i bot khÃ´ng nháº¯c (rÃµ)",
  "Cáº£ 2 khÃ´ng nháº¯c (rÃµ)",
  "Top khÃ´ng nháº¯c (rÃµ)",
  "Bot khÃ´ng nháº¯c (rÃµ)",
  "Nam1 khÃ´ng nháº¯c (rÃµ)",
  "Nam2 khÃ´ng nháº¯c (rÃµ)",
  "Nam3 khÃ´ng nháº¯c (rÃµ)",
  "Nam4 khÃ´ng nháº¯c (rÃµ)",
  "Cp phá»¥ khÃ´ng nháº¯c (rÃµ)",
  "Top cp phá»¥ khÃ´ng nháº¯c (rÃµ)",
  "Bot cp phá»¥ khÃ´ng nháº¯c (rÃµ)",
  "CÃ´ng khÃ´ng nháº¯c (rÃµ)",
  "Thá»¥ khÃ´ng nháº¯c (rÃµ)",
]);

const BLACK = makeSet([
  "LÃ”I náº·ng",
  "KhÃ´ng khuyáº¿n khÃ­ch Ä‘á»c",
]);

export function purityTagStyle(tag: string): CSSProperties {
  const t = normalizeTag(tag);

  if (hasTag(BLACK, t)) {
    return style("#000000", "#ffffff", "#000000", 0.92);
  }

  if (hasTag(BLUE, t)) {
    return style("#99e1ff", "#0f172a", "#99e1ff", 0.18);
  }

  if (hasTag(GREEN, t)) {
    return style("#a5ffa5", "#14532d", "#a5ffa5", 0.18);
  }

  if (hasTag(GRAY, t)) {
    return style("#e8eaed", "#374151", "#e8eaed", 0.88);
  }

  if (hasTag(AMBER, t)) {
    return style("#ffe5a0", "#7c4a03", "#ffe5a0", 0.18);
  }

  if (hasTag(RED, t)) {
    return style("#ff7c7c", "#7f1d1d", "#ff7c7c", 0.18);
  }

  if (hasTag(PURPLE, t)) {
    return style("#dd9cff", "#5b21b6", "#dd9cff", 0.18);
  }

  return style("#f4f4f5", "#52525b", "#e4e4e7", 0.8);
}

export function statusClass(status?: string | null) {
  const s = (status ?? "").trim().toLowerCase();
  if (s === "hoÃ n" || s.includes("end"))
    return "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-400/20";
  if (s.includes("chÆ°a cÃ³ báº£n dá»‹ch") || s.includes("on-going"))
    return "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-400/20";
  if (s.includes("drop") || s.includes("bay mÃ u"))
    return "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-400/20";
  return "bg-zinc-100 text-zinc-600 ring-zinc-500/20";
}