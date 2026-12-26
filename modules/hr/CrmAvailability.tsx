import { useState } from "react";
import { availability } from "./logic/availability";
import { lastLink, mayLink } from "./logic/handoff";
import { endMonth } from "./logic/schedule";
import { useHr } from "./ui";
export function CrmAvailability() {
  const { me, db, today, staff, save, busy, month, notice, portable } = useHr();
  const [selected, choose] = useState<string[]>([]),
    [from, start] = useState(month + "-01"),
    [to, end] = useState(endMonth(month));
  if (!mayLink(db, me.id, today)) return null;
  const linked = staff.filter((p) => lastLink(db, p.id));
  const valid = selected.filter((id) => linked.some((p) => p.id === id));

  async function send() {
    try {
      const data = availability(db, me.id, today, from, to, valid);
      if (
        !(await save(
          { action: "exportAvailability", from, to, people: valid },
          "Đã xuất tệp đối chiếu mẫu.",
          true,
        ))
      )
        return;
      const file = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = file;
      a.download = "VinaKIN-lich-vang-" + from + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(file), 1000);
    } catch (e) {
      notice(e instanceof Error ? e.message : "Kiểm tra thông tin.");
    }
  }
  return (
    <details className="ho-result">
      <summary>
        Ghép mã CRM · {linked.length} đã xác minh · {staff.length - linked.length} chưa ghép
      </summary>
      <p>
        Chọn mã cần đối chiếu. Tệp chỉ có mã hồ sơ, khoảng ngày có đơn vắng đã duyệt và tổng nhân công theo
        công trình gắn đơn hàng. Ngày vắng một buổi cũng được đánh dấu để kiểm tra lịch. Chưa tự đồng bộ.
      </p>
      <div className="h-wrap">
        <label>
          Từ ngày
          <input type="date" value={from} onChange={(e) => start(e.target.value)} />
        </label>
        <label>
          Đến ngày
          <input type="date" value={to} onChange={(e) => end(e.target.value)} />
        </label>
      </div>
      {linked.map((p) => (
        <label key={p.id}>
          <input
            type="checkbox"
            checked={selected.includes(p.id)}
            onChange={(e) =>
              choose(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id))
            }
          />
          {p.name} · {lastLink(db, p.id)?.code}
        </label>
      ))}
      <div className="h-wrap">
        <button type="button" disabled={busy || !from || !to || from > to} onClick={send}>
          Xuất tệp mẫu · {valid.length} mã
        </button>
        <a
          href={
            (portable ? "business.html#crm-all" : "/crm/all") +
            "?" +
            new URLSearchParams({ tab: "Thiết lập", section: "availability" })
          }
        >
          Mở ghép mã trong CRM
        </a>
      </div>
    </details>
  );
}
