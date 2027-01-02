"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type ThemeChoice = "system" | "light" | "dark";

function isThemeChoice(value: string | undefined): value is ThemeChoice {
  return value === "system" || value === "light" || value === "dark";
}

function applyTheme(choice: ThemeChoice) {
  const dark = choice === "dark" ||
    (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = choice;
  document.documentElement.classList.toggle("dark", dark);
}

function getThemeChoice(): ThemeChoice {
  const choice = document.documentElement.dataset.theme;
  return isThemeChoice(choice) ? choice : "system";
}

function subscribeToThemeChoice(callback: () => void) {
  window.addEventListener("junai-theme-change", callback);
  return () => window.removeEventListener("junai-theme-change", callback);
}

export function ThemeToggle() {
  const choice = useSyncExternalStore<ThemeChoice>(subscribeToThemeChoice, getThemeChoice, () => "system");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncSystemTheme = () => {
      if (document.documentElement.dataset.theme === "system") applyTheme("system");
    };
    media.addEventListener("change", syncSystemTheme);
    return () => media.removeEventListener("change", syncSystemTheme);
  }, []);

  const nextChoice: Record<ThemeChoice, ThemeChoice> = {
    system: "light",
    light: "dark",
    dark: "system",
  };
  const label = choice === "system" ? "theo thiết bị" : choice === "light" ? "sáng" : "tối";
  const Icon = choice === "system" ? Monitor : choice === "light" ? Sun : Moon;

  return (
    <button
      type="button"
      className="header-link !size-10 !min-h-10 justify-center !px-0"
      aria-label={`Giao diện ${label}; bấm để đổi`}
      title={`Giao diện ${label}`}
      onClick={() => {
        const next = nextChoice[choice];
        localStorage.setItem("junai-theme", next);
        applyTheme(next);
        window.dispatchEvent(new Event("junai-theme-change"));
      }}
    >
      <Icon aria-hidden="true" className="size-[18px]" />
    </button>
  );
}
