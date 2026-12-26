"use client";
import { Eye, EyeOff } from "lucide-react";
import { useSetting } from "./Appearance";

export type MascotAction = "sales" | "clock" | "tasks" | "profile" | "payslip" | "message" | "calendar";

// Store the display preference only. It must never affect role, filters or data.
export function TaskMascot({ action, portable }: { action: MascotAction; portable: boolean }) {
  const src = (portable ? "" : "/") + "assets/mascot2/actions/" + action;
  const [hidden, toggle] = useSetting("vk.ui.mascot.hidden.v1", "1", "0");
  const label = hidden ? "Hiện linh vật VinaKIN" : "Ẩn linh vật VinaKIN";
  const Icon = hidden ? Eye : EyeOff;
  return (
    <>
      {!hidden && (
        <picture className="vk-character" data-action={action}>
          <source media="(prefers-reduced-motion: no-preference) and (min-width: 361px)" srcSet={src + ".gif"} />
          {/* The same relative files must work directly from disk and in the offline worker. */}
          <img width="253" height="264" src={src + ".webp"} alt="" decoding="async" />
        </picture>
      )}
      <button className="vk-character-toggle" type="button" onClick={toggle} aria-label={label} title={label}>
        <Icon size={16} aria-hidden="true" />
      </button>
    </>
  );
}
