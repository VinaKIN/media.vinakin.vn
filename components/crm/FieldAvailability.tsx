import { useState } from "react";
import { reps } from "../../lib/crm/presentation";
import {
  absent,
  canReadAvailability,
  installation,
  readAvailability,
  type Availability,
  type SalesViewer,
} from "../../shared/data/logic/field-availability";
import { useSales } from "./useSales";
type Session = { data: Availability; links: Record<string, string> };
// The sample projection only exists in page memory. Nothing goes in the CRM database or a URL.
let imported: { role: SalesViewer; view: Session } | undefined;
function current(role: SalesViewer) {
  return canReadAvailability(role) && imported?.role === role ? imported.view : undefined;
}
export function AvailabilityPanel() {
  const m = useSales();
  const [session, set] = useState(() => current(m.role)),
    [error, warn] = useState("");
  if (!canReadAvailability(m.role)) return null;
  function update(view?: Session) {
    imported = view ? { role: m.role, view } : undefined;
    set(view);
    warn("");
  }
  async function load(file: File) {
    try {
      if (file.size > 1024 * 1024) throw Error("Chọn tệp đối chiếu nhỏ hơn 1 MB.");
      const data = readAvailability(JSON.parse(await file.text()), m.role, false);
      update({ data, links: {} });
    } catch {
      update();
      warn("Tệp không đúng mẫu. Xuất lại từ Chấm công, mục Kết nối.");
    }
  }
  const href = m.href("crm-all").startsWith("#") ? "hr.html" : "/hr";
  return (
    <div className="st-links">
      <a href={href + "#settings?section=connections"}>Hồ sơ nhân viên và chấm công</a>
      <p>
        Nhân sự xuất tệp tại Thiết lập → Kết nối. Chọn mã đối chiếu thủ công cho từng người phụ trách. Dữ liệu
        chỉ giữ trong bộ nhớ trang đến khi tải lại. Chỉ sử dụng dữ liệu mẫu.
      </p>
      <label>
        Tệp đối chiếu đã xác minh
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void load(file);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {!session ? (
        <p>Chưa có dữ liệu nhân sự.</p>
      ) : (
        <>
          <p>
            {session.data.from} – {session.data.to} · {Object.values(session.links).filter(Boolean).length}/
            {reps.length} người phụ trách đã ghép
          </p>
          {reps.map((rep) => {
            const linked = session.links[rep],
              person = session.data.people.find((p) => p.code === linked);
            return (
              <div key={rep}>
                <label>
                  {rep}
                  <select
                    value={linked ?? ""}
                    onChange={(e) =>
                      update({ ...session, links: { ...session.links, [rep]: e.target.value } })
                    }
                  >
                    <option value="">Chưa ghép</option>
                    {session.data.people.map((p) => (
                      <option
                        value={p.code}
                        key={p.code}
                        disabled={p.code !== linked && Object.values(session.links).includes(p.code)}
                      >
                        {p.code}
                      </option>
                    ))}
                  </select>
                </label>
                {person?.away.map((d) => (
                  <p key={d.from}>
                    Vắng mặt · {d.from} – {d.to}
                  </p>
                ))}
              </div>
            );
          })}
          <p>
            Chưa ghép phía Chấm công ·{" "}
            {session.data.people
              .filter((p) => !Object.values(session.links).includes(p.code))
              .map((p) => p.code)
              .join(", ") || "Không có"}
          </p>
          <button type="button" onClick={() => update()}>
            Bỏ tệp khỏi phiên
          </button>
        </>
      )}
    </div>
  );
}
export function AvailabilityWarning({ owner, date }: { owner: string; date: string }) {
  const m = useSales(),
    s = current(m.role);
  if (!s || !s.links[owner] || !absent(s.data, m.role, false, s.links[owner], date)) return null;
  return (
    <small role="status" className="red">
      Vắng mặt trong ngày {date}. Kiểm tra người nhận bàn giao trước khi giao việc.
    </small>
  );
}
export function ProjectLabor({ order }: { order: string }) {
  const m = useSales(),
    s = current(m.role);
  if (!canReadAvailability(m.role)) return null;
  const projects = s ? installation(s.data, m.role, false, order) : [];
  const base = m.href("crm-all").startsWith("#") ? "hr.html" : "/hr";
  const hours = (n: number) => (n / 60).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
  return (
    <details>
      <summary>Nhân công lắp đặt</summary>
      {!s ? (
        <p>Chưa có dữ liệu nhân sự.</p>
      ) : !projects.length ? (
        <p>Chưa ghép công trình với đơn này.</p>
      ) : (
        projects.map((x) => (
          <p key={x.site}>
            <a href={base + "#home?site=" + encodeURIComponent(x.site)}>{x.site}</a> · {s.data.from} –{" "}
            {s.data.to} · {x.people} người · Kế hoạch {hours(x.planned)} giờ · Đã phân bổ {hours(x.allocated)}{" "}
            giờ · {x.planned ? Math.round((100 * x.allocated) / x.planned) + "%" : "Chưa có định mức"}
          </p>
        ))
      )}
    </details>
  );
}
