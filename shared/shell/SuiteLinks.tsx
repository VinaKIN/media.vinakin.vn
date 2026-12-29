"use client";
import { Bell, Network, Search, UserRound } from "lucide-react";
import { useLayout } from "./appearance";
import { menu } from "./layout";

export const suiteActions = [
  ["suite-search", "Tìm kiếm", Search],
  ["suite-alerts", "Cảnh báo", Bell],
  ["suite-account", "Tài khoản", UserRound],
] as const;

export function SuiteLinks() {
  const settings = useLayout();
  if (typeof window !== "undefined" && "vkV5" in window) return null;
  const link = {
    display: "flex",
    alignItems: "center",
    gap: 7,
    minHeight: 42,
    padding: "8px 10px",
    color: "inherit",
    textDecoration: "none",
    fontSize: 14,
    borderRadius: 9,
    background: "rgba(90,148,225,.12)",
  };
  return (
    <section
      className="vk-suite-links"
      aria-label="Bàn Làm Việc chung"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,128px),1fr))",
        width: "100%",
        gridColumn: "1/-1",
        gap: 6,
        paddingBlock: 10,
      }}
    >
      {suiteActions.map(([key, label, Icon]) => (
        <a key={key} href={"home.html#" + key} style={link}>
          <Icon size={17} />
          {label}
        </a>
      ))}
      {!menu(settings, "marketing")?.hidden && (
        <a href="marketing-v10.html#map" style={link}>
          <Network size={17} />
          Sơ đồ MKT
        </a>
      )}
    </section>
  );
}
