"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { themeKey, themeName } from "./theme";
import { Moon, Sun } from "lucide-react";

function subscribe(notify: () => void) {
  window.addEventListener("vk-settings", notify);
  window.addEventListener("storage", notify);
  window.addEventListener("pageshow", notify);
  return () => {
    window.removeEventListener("vk-settings", notify);
    window.removeEventListener("storage", notify);
    window.removeEventListener("pageshow", notify);
  };
}
export function useSetting(
  name: string,
  on: string,
  off: string,
  defaultOn = false,
) {
  const [fallback, set] = useState<boolean | null>(null);
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        const saved = localStorage.getItem(name);
        return name === themeKey
          ? themeName(saved) === "light"
          : saved === null
            ? defaultOn
            : saved === on;
      } catch {
        return defaultOn;
      }
    },
    () => defaultOn,
  );
  const current = fallback ?? value;
  return [
    current,
    () => {
      try {
        localStorage.setItem(name, current ? off : on);
        set(null);
        window.dispatchEvent(new Event("vk-settings"));
      } catch {
        set(!current);
      }
    },
  ] as const;
}

export function useTheme() {
  const state = useSetting(themeKey, "light", "dark", true);
  const light = state[0];
  useEffect(() => {
    const root = document.documentElement;
    delete root.dataset.vkFirst;
    const color = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (color) color.content = light ? "#ffffff" : "#0b2545";
  }, [light]);
  return state;
}

export function ThemeButton({
  light,
  toggle,
  className,
}: {
  light: boolean;
  toggle: () => void;
  className: string;
}) {
  const label = light ? "Bật giao diện tối" : "Bật giao diện sáng";
  const Icon = light ? Moon : Sun;
  return (
    <button
      type="button"
      className={"vk-theme " + className}
      title={label}
      aria-label={label}
      onClick={toggle}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}
