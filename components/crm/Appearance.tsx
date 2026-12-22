"use client";
import { useState, useSyncExternalStore } from "react";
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
        return saved === null ? defaultOn : saved === on;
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

export function useTheme(defaultLight = false) {
  return useSetting("vk-cc-theme", "light", "dark", defaultLight);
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
