"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { menu } from "./layout";
import { useLayout } from "./appearance";
import { overview, readRoom, sharedSeat, viewKey } from "./marketing-data";

import { previewB } from "../../scripts/marketing-v10/flag";

const marketingPage = previewB ? "marketing-pheu.html" : "marketing-v10.html";
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .trim();

export function MarketingRecords({
  role,
  mode,
  query = "",
}: {
  role: string;
  mode: "alerts" | "sales" | "search";
  query?: string;
}) {
  const layout = useLayout();
  const enabled = !!sharedSeat(role) && !menu(layout, "marketing")?.hidden;
  const [state, set] = useState<{
    role: string;
    rows: ReturnType<typeof overview>;
    error?: boolean;
  }>();
  useEffect(() => {
    if (!enabled || "vkV5" in window) return;
    let stale = false;
    async function sync() {
      try {
        const current =
          sessionStorage.getItem("vk.group.position") ?? "director";
        const chosen = sessionStorage.getItem(viewKey + "." + role);
        if (current !== role || (chosen && chosen !== sharedSeat(role))) {
          if (!stale) set({ role, rows: [] });
          return;
        }
        const room = await readRoom(previewB ? "funnel" : "v10");
        if (!stale) set({ role, rows: overview(room, role) });
      } catch {
        if (!stale) set({ role, rows: [], error: true });
      }
    }
    void sync();
    window.addEventListener("focus", sync);
    return () => {
      stale = true;
      window.removeEventListener("focus", sync);
    };
  }, [enabled, role]);
  if (!enabled || state?.role !== role) return null;
  if (state.error)
    return <p role="status">Chưa đọc được bàn giao từ Marketing.</p>;
  const term = normalize(query);
  const list = state.rows.filter((row) =>
    mode === "alerts"
      ? row.late
      : normalize(row.id + " " + row.name + " " + row.brand).includes(term),
  );
  if (!list.length) return null;
  const label =
    mode === "alerts"
      ? "Marketing · Quá hạn theo dõi"
      : "Marketing · Nhu cầu đã bàn giao";
  const links = list.slice(0, 6).map((r) => (
    <a
      key={r.id}
      className="vh-line"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        padding: "10px 4px",
        color: "inherit",
        overflowWrap: "anywhere",
      }}
      href={marketingPage + "?ticket=" + encodeURIComponent(r.id) + "#sales"}
    >
      {r.id} · {r.name} · {r.brand}
      {r.late ? " · Quá hạn" : ""}
      <ArrowUpRight size={16} />
    </a>
  ));
  if (mode === "search")
    return (
      <section>
        <b>
          {label} ({list.length})
        </b>
        {links}
      </section>
    );
  return (
    <details
      style={{
        margin: "12px 0",
        border: "1px solid rgba(115,153,200,.45)",
        borderRadius: 12,
        padding: "14px 18px",
      }}
    >
      <summary style={{ fontWeight: 600, cursor: "pointer" }}>
        {label} ({list.length})
      </summary>
      {links}
      <a
        style={{ display: "inline-flex", paddingBlock: 10, color: "inherit" }}
        href={marketingPage + "#sales"}
      >
        Mở bảng bàn giao Marketing ↗
      </a>
    </details>
  );
}
