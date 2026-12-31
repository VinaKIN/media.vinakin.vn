"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { menu } from "./layout";
import { useLayout } from "./appearance";
import {
  handoffs,
  matchesHandoff,
  readRoom,
  sharedSeat,
  viewKey,
  type Handoff,
} from "./marketing-data";

import { previewB } from "../../scripts/marketing-v10/flag";
const marketingPage = previewB ? "marketing-pheu.html" : "marketing-v10.html";

export function MarketingRecords({
  role,
  mode,
  query = "",
  action,
}: {
  role: string;
  mode: "alerts" | "sales" | "search" | "calls";
  action?: (row: Handoff) => React.ReactNode;
  query?: string;
}) {
  const layout = useLayout();
  const [filter, type] = useState("");
  const enabled = !!sharedSeat(role) && !menu(layout, "marketing")?.hidden;
  const [state, set] = useState<{
    role: string;
    rows: Handoff[];
    missing?: boolean;
    error?: boolean;
  }>();
  useEffect(() => {
    if (!enabled || "vkV5" in window) return;
    let stale = false;
    let request = 0;
    async function sync() {
      const id = ++request;
      try {
        const current =
          sessionStorage.getItem("vk.group.position") ?? "director";
        const chosen = sessionStorage.getItem(viewKey + "." + role);
        if (current !== role || (chosen && chosen !== sharedSeat(role))) {
          if (!stale) set({ role, rows: [] });
          return;
        }
        const room = await readRoom(previewB ? "funnel" : "v10");
        if (!stale && request === id)
          set({ role, rows: handoffs(room, role), missing: room === null });
      } catch {
        if (!stale && request === id) set({ role, rows: [], error: true });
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
  const term = mode === "search" ? query : filter;
  const list = state.rows.filter((row) =>
    mode === "alerts"
      ? row.late
      : (mode !== "calls" || row.callAt !== undefined) &&
        matchesHandoff(row, term),
  );
  if (
    !list.length &&
    (mode === "alerts" || mode === "search" || (mode === "calls" && !term))
  )
    return null;
  const label =
    mode === "calls"
      ? "Marketing · Lịch gọi lại"
      : mode === "alerts"
        ? "Marketing · Quá hạn theo dõi"
        : "Marketing · Nhu cầu đã bàn giao";
  const links = (mode === "search" ? list.slice(0, 6) : list).map((r) => (
    <div key={r.id} className="sx-line">
      <a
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
        href={
          marketingPage + "?ticket=" + encodeURIComponent(r.id) + "#sales"
        }
      >
        MKT · {r.id} · {r.name} · {r.brand}
        {r.callAt !== undefined &&
          " · Gọi lại " +
            new Date(r.callAt).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
              dateStyle: "short",
              timeStyle: "short",
            })}
        {r.late ? " · Quá hạn" : ""}
        <ArrowUpRight size={16} />
      </a>
      {action?.(r)}
    </div>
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
      <label>
        Tìm phiếu Marketing
        <input
          type="search"
          placeholder="Mã, tên, email, điện thoại"
          value={filter}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      <p>
        Hạn theo đồng hồ Marketing từ 28/12/2026. CRM Kinh doanh chốt số ngày
        18/12/2026.
      </p>
      {!list.length && (
        <p role="status">
          {state.missing
            ? "Chưa khởi tạo dữ liệu Marketing trên trình duyệt này."
            : term
              ? "Không tìm thấy phiếu phù hợp."
              : "Chưa có phiếu được bàn giao trong phạm vi của bạn."}
        </p>
      )}
      <div style={{ maxHeight: 360, overflow: "auto" }}>{links}</div>
      <a
        style={{ display: "inline-flex", paddingBlock: 10, color: "inherit" }}
        href={marketingPage + "#sales"}
      >
        Mở bảng bàn giao Marketing ↗
      </a>
    </details>
  );
}
