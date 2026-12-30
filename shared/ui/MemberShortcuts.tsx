"use client";
import { useSyncExternalStore } from "react";
import { usePinned } from "./PersonImage";

const subscribe = () => () => {};
export function MemberShortcuts({ className = "" }: { className?: string }) {
  const path = useSyncExternalStore(
    subscribe,
    () => location.pathname,
    () => "",
  );
  const pin = usePinned();
  // These are shortcuts between static previews. Signed-in pages keep their own account menus.
  if (
    !path.endsWith(".html") ||
    path.endsWith("/people.html") ||
    path.includes("/v5/")
  )
    return null;
  const id = encodeURIComponent(pin || "VNK01");
  return (
    <div style={{ display: "grid", gap: 4, paddingBlock: 6 }}>
      <a
        className={className}
        style={{ padding: "8px 10px", textAlign: "left" }}
        href={"people.html?tab=personal&role=" + id}
      >
        Hồ sơ cá nhân
      </a>
      <a
        className={className}
        style={{ padding: "8px 10px", textAlign: "left" }}
        href={"people.html?tab=groups&mine=1&role=" + id}
      >
        Nhóm của tôi
      </a>
    </div>
  );
}
