import { useEffect, useState } from "react";
import { readRoom, sharedSeat } from "../../../shared/shell/marketing-data";
import { menu } from "../../../shared/shell/layout";
import { useLayout } from "../../../shared/shell/appearance";
import { handoffs } from "../handoff";
export function Handoff({ role, query }: { role: string; query: string }) {
  const layout = useLayout();
  const enabled = !!sharedSeat(role) && !menu(layout, "marketing")?.hidden;
  const [result, show] = useState<{
    role: string;
    query: string;
    items: ReturnType<typeof handoffs>;
    error?: boolean;
  }>();
  useEffect(() => {
    if (!enabled) return;
    let stale = false;
    let seq = 0;
    async function sync() {
      const seqNow = ++seq;
      try {
        const data = await readRoom("funnel");
        if (stale || seqNow !== seq) return;
        const current =
          sessionStorage.getItem("vk.group.position") ?? "director";
        show({
          role,
          query,
          items: current === role ? handoffs(data, role, query) : [],
        });
      } catch {
        if (!stale && seqNow === seq)
          show({ role, query, items: [], error: true });
      }
    }
    void sync();
    const timer = window.setInterval(sync, 20000);
    window.addEventListener("focus", sync);
    return () => {
      stale = true;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [enabled, role, query]);
  if (!enabled || result?.role !== role || result.query !== query) return null;
  if (result.error)
    return (
      <p role="status">
        Chưa đối soát được nguồn Marketing. Giữ nguyên yêu cầu để kiểm tra lại.
      </p>
    );
  const list = result.items;
  if (!list.length) return null;
  return (
    <details
      key={query}
      open={!!query.trim()}
      style={{ width: "100%", padding: "10px 0", overflowWrap: "anywhere" }}
    >
      <summary style={{ cursor: "pointer" }}>
        Marketing B · {list.length} nhu cầu bàn giao · Tách riêng danh sách tiềm
        năng nhập tay
      </summary>
      {list.map((r) => (
        <a
          key={r.id}
          style={{ display: "block", padding: "10px 0", color: "inherit" }}
          href={
            "marketing-pheu.html?ticket=" + encodeURIComponent(r.id) + "#sales"
          }
        >
          {r.id} · {r.name} · {r.brand} · {r.interest} · {r.owner} ·{" "}
          {r.stage === 4 ? "Chờ nhận" : "Đã nhận"} ↗
        </a>
      ))}
    </details>
  );
}
