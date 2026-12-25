import { useState } from "react";
import { History, PencilLine } from "lucide-react";
import { Drawer, Panel, field, useHr, type Page, num } from "./ui";
import { organs, PolicySchema, type Policy, type Org } from "./types";
import { stamp, vietnam } from "./logic/calendar";
import { changedFields, impact, isRule, policyKeys, sections, type Rule } from "./logic/settings";
import { actionNames } from "./storage";

const titles: Record<keyof Policy, string> = {
  standard: "Công chuẩn tháng",
  annual: "Phép năm cho hồ sơ mới (ngày)",
  longAbsence: "Cảnh báo vắng liên tục (ngày)",
  tolerance: "Dung sai mỗi đầu ca (phút)",
  weekday: "Ngày thường (%)",
  rest: "Ngày nghỉ (%)",
  holiday: "Ngày lễ (%)",
  radius: "Bán kính mặc định",
  accuracy: "Sai số GPS tối đa (m)",
  outside: "Cho chấm ngoài khung giờ, không gắn cờ về giờ",
  holidays: "Lịch nghỉ lễ",
  remote: "Cho đăng ký làm từ xa",
};
const areas = Object.keys(organs) as Org[];
const display = (p: Policy, k: keyof Policy) => {
  const v = p[k];
  if (typeof v === "number") return num(v);
  if (typeof v === "boolean") return v ? "Bật" : "Tắt";
  if (Array.isArray(v)) return v.map(stamp).join(", ") || "Chưa đặt";
  return areas.map((a) => a + " " + v[a] + " m").join(" · ");
};
const guide: Record<Rule, { text: string; notes: string[]; pages: [Page, string][] }> = {
  attendance: {
    text: "Xác minh vị trí tại văn phòng, xưởng gia công và điểm lắp đặt.",
    notes: [
      "Mỗi người dùng một máy đã đăng ký. Lấy GPS và ảnh lúc Vào hoặc Ra. QR hỗ trợ xác định điểm.",
      "Bán kính riêng của công trình được ưu tiên. Sai điều kiện hoặc mất mạng thì chuyển quản lý xem. Mốc đã ghi giữ nguyên.",
      "Mỗi ngày một cặp Vào/Ra. Check-in đi tuyến của nhân viên kinh doanh không thay cho chấm công.",
    ],
    pages: [
      ["punch", "Chấm công"],
      ["devices", "Thiết bị"],
      ["shifts", "Ca làm việc"],
    ],
  },
  overtime: {
    text: "Đối chiếu giờ gia công, vận chuyển và lắp đặt ngoài ca.",
    notes: [
      "Giờ làm thêm tính theo phần giao giữa thời gian được duyệt và cặp mốc Vào/Ra hợp lệ.",
      "Tách ngày thường, ngày nghỉ và ngày lễ. Hệ số mẫu dùng trên bảng công. Tiền lương chưa được tính ở đây.",
    ],
    pages: [
      ["requests", "Đơn từ"],
      ["summary", "Bảng công tổng hợp"],
    ],
  },
  leave: {
    text: "Theo dõi quỹ phép và bàn giao việc khi vắng mặt.",
    notes: [
      "Phép năm mẫu chỉ áp dụng khi tạo hồ sơ. Đơn chờ duyệt giữ chỗ trong quỹ phép, chỉ tính công sau khi duyệt đủ cấp.",
      "Thứ Bảy tính nửa ngày. Nhắc báo trước hai ngày làm việc khi nghỉ phép năm, không lương hoặc kết hôn. Đơn nộp muộn vẫn được tiếp nhận.",
      "Kết hôn tối đa 3 ngày, con kết hôn tối đa 1 ngày, tính riêng với phép năm. Nghỉ từ một ngày có phân công cần bàn giao.",
    ],
    pages: [
      ["leaves", "Quỹ phép"],
      ["plan", "Kế hoạch nghỉ"],
      ["reports", "Báo cáo vắng"],
    ],
  },
  punctuality: {
    text: "Đối chiếu giờ vào và ra theo ca, kể cả ca kho và ca công trình.",
    notes: [
      "Chỉ điều chỉnh giờ theo đơn được duyệt. Tính riêng từng đầu ca và không tự trừ tiền.",
      "Ca sáng thứ Bảy dùng mốc kết thúc riêng. Ngày có nghỉ nửa buổi dùng giờ của buổi còn lại.",
    ],
    pages: [
      ["detail", "Bảng công chi tiết"],
      ["shifts", "Danh mục ca"],
    ],
  },
  requests: {
    text: "Phân luồng nghỉ phép, đổi ca, đi công tác và làm từ xa.",
    notes: [
      "Trưởng bộ phận duyệt trước. Nghỉ từ 3 ngày làm việc thêm Giám đốc. Đơn của trưởng bộ phận chuyển Giám đốc.",
      "Công tác đạt ngưỡng mẫu cần thêm Kế toán và Giám đốc. Người lập không tự duyệt, kể cả khi được ủy quyền.",
      "Đơn một cấp đủ điều kiện được chuyển Giám đốc khi quá 24 giờ hoặc có ủy quyền. Đơn nhiều cấp giữ đúng trình tự.",
    ],
    pages: [
      ["requests", "Đơn từ"],
      ["approval", "Phê duyệt"],
    ],
  },
};
function Example() {
  const { db } = useHr();
  const [minutes, setMinutes] = useState("15");
  return (
    <div className="hs-example">
      <label>
        Thử số phút trễ hoặc về sớm sau khi trừ thời gian đã duyệt
        <input
          type="number"
          min="0"
          max="1440"
          step="1"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </label>
      <output>
        {minutes && Number.isInteger(+minutes) && +minutes >= 0 && +minutes <= 1440
          ? "Cần đối chiếu " + Math.max(0, +minutes - db.policy.tolerance) + " phút"
          : "Nhập từ 0 đến 1.440 phút"}
      </output>
    </div>
  );
}
export function RulePage({ section }: { section: Rule }) {
  const { db, go, hr, show, label } = useHr();
  const p = db.policy,
    meta = guide[section];
  const keys: readonly (keyof Policy)[] = policyKeys[section];
  const history = (db.policyHistory ?? [])
    .map((v, i) => ({
      ...v,
      number: i + 2,
      changes: changedFields(v.before, v.after).filter((k) => keys.includes(k)),
    }))
    .filter((v) => v.changes.length)
    .reverse();
  const last = history[0];
  return (
    <div className="h-stack">
      <Panel
        title={sections[section]}
        action={
          hr ? (
            <button className="h-main" onClick={() => show({ type: "settings", id: section })}>
              <PencilLine size={15} /> Điều chỉnh
            </button>
          ) : (
            <small>Chỉ xem</small>
          )
        }
      >
        <div className="hs-body">
          <div className="hs-meta">
            <span>Quy định mẫu · v{last?.number ?? 1}</span>
            <small>
              {last
                ? "Áp dụng từ " + stamp(vietnam(last.at)) + " · " + label(last.actor)
                : "Thiết lập ban đầu"}
            </small>
          </div>
          <p>{meta.text}</p>
          <div className="hs-values">
            {keys.map((k) =>
              k === "radius" ? (
                areas.map((a) => (
                  <div key={a}>
                    <small>{organs[a]}</small>
                    <b>{p.radius[a]} m</b>
                  </div>
                ))
              ) : (
                <div key={k} className={typeof p[k] === "boolean" || k === "holidays" ? "hs-full" : ""}>
                  <small>{titles[k]}</small>
                  <b>{display(p, k)}</b>
                </div>
              ),
            )}
          </div>
          {section === "punctuality" && <Example />}
          {section === "attendance" && (
            <button className="hs-go" onClick={() => show({ type: "projects" })}>
              Kiểm tra bán kính riêng · {db.sites?.length ?? 0} điểm
            </button>
          )}
          {section === "requests" && (
            <button className="hs-go" onClick={() => show({ type: "groups" })}>
              Mở nhóm đề xuất
            </button>
          )}
          <h4>Tác động tới đâu</h4>
          <ul>
            {meta.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <h4>Đang được dùng ở</h4>
          <div className="h-wrap">
            {meta.pages.map(([k, n]) => (
              <button key={k} onClick={() => go(k)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      </Panel>
      <details className="h-box hs-history">
        <summary>
          <History size={16} /> Lịch sử thay đổi ({history.length})
        </summary>
        {!last && <p>Chưa có thay đổi ở mục này.</p>}
        {history.map((v) => (
          <div key={v.number}>
            <b>
              v{v.number} · {label(v.actor)} · {actionNames[v.source]}
            </b>
            <small>
              {stamp(vietnam(v.at))} · {vietnam(v.at).slice(11)}
            </small>
            {v.changes.map((k) => (
              <p key={k}>
                {titles[k]} · {display(v.before, k)} → {display(v.after, k)}
              </p>
            ))}
          </div>
        ))}
      </details>
    </div>
  );
}
export function PolicyEditor() {
  const { db, overlay, hr, save, notice, today } = useHr();
  const [base] = useState(db);
  const [review, check] = useState<Policy>();
  const section = overlay?.id ?? "";
  if (!hr || !isRule(section)) return <Drawer title="Quy định">Bạn chưa có quyền chỉnh quy định.</Drawer>;
  const p = base.policy,
    keys: readonly (keyof Policy)[] = policyKeys[section];
  const info = review && impact(base, review, today);
  function submit(d: FormData) {
    if (base.rev !== db.rev) return notice("Dữ liệu đã đổi. Đóng và mở lại để kiểm tra.");
    if (review) {
      void save({ action: "policy", policy: review }, "Đã áp dụng quy định cho kỳ mở.");
      return;
    }
    const data: Record<string, unknown> = { ...p };
    for (const k of keys) {
      if (k === "radius") data.radius = Object.fromEntries(areas.map((a) => [a, Number(field(d, a))]));
      else if (k === "holidays")
        data.holidays = [
          ...new Set(
            field(d, k)
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ].sort();
      else if (typeof p[k] === "boolean") data[k] = d.has(k);
      else data[k] = Number(field(d, k));
    }
    const parsed = PolicySchema.safeParse(data);
    if (!parsed.success)
      return notice("Kiểm tra lại các giá trị và ngày nghỉ theo định dạng năm-tháng-ngày.");
    if (!changedFields(p, parsed.data).length) return notice("Chưa có thay đổi.");
    if (Object.values(db.periods).some((m) => !m.locked))
      return notice("Có kỳ đang xác nhận. Hoàn tất chốt công trước khi thay đổi.");
    notice("");
    check(parsed.data);
  }
  return (
    <Drawer title={sections[section]} submit={review ? "Xác nhận áp dụng" : "Xem tác động"} onSubmit={submit}>
      <div className="h-note">Chỉ áp dụng cho bản mẫu. Kỳ công đã khóa giữ số liệu cũ.</div>
      <fieldset className="hs-editor" hidden={!!review} disabled={!!review}>
        {keys.map((k) =>
          k === "radius" ? (
            <div key={k} className="h-stack">
              <b>Bán kính mặc định theo nơi làm việc</b>
              {areas.map((a) => (
                <label key={a}>
                  {organs[a]} (m)
                  <input type="number" required name={a} min={1} defaultValue={p.radius[a]} />
                </label>
              ))}
            </div>
          ) : k === "holidays" ? (
            <label key={k}>
              Ngày nghỉ lễ, cách nhau bằng dấu phẩy
              <input name={k} defaultValue={p.holidays.join(", ")} placeholder="2027-01-01, 2027-04-30" />
            </label>
          ) : typeof p[k] === "boolean" ? (
            <label key={k} className="h-check">
              <input type="checkbox" defaultChecked={!!p[k]} name={k} />
              {titles[k]}
            </label>
          ) : (
            <label key={k}>
              {titles[k]}
              <input
                name={k}
                type="number"
                required
                step={k === "annual" || k === "standard" ? 0.5 : 1}
                min={k === "tolerance" || k === "annual" ? 0 : 1}
                max={
                  (
                    {
                      annual: 365,
                      standard: 31,
                      longAbsence: 31,
                      tolerance: 180,
                    } as Partial<Record<keyof Policy, number>>
                  )[k]
                }
                defaultValue={String(p[k])}
              />
            </label>
          ),
        )}
      </fieldset>
      {review && info && (
        <div className="h-stack" aria-live="polite">
          <h3>Tác động trước khi lưu</h3>
          {info.changes.map((k) => (
            <div className="h-note" key={k}>
              <b>{titles[k]}</b>
              <p>
                {display(p, k)} → {display(review, k)}
              </p>
            </div>
          ))}
          <p>
            {info.days} ngày công cần đối chiếu của {info.people} người · {info.ot} đơn làm thêm dùng hệ số
            thay đổi · {info.locked} kỳ đã khóa giữ nguyên.
          </p>
          {info.days > 0 && (
            <details>
              <summary>Xem ngày cần đối chiếu</summary>
              {info.affected.map((a) => (
                <p key={a.employee}>
                  <b>
                    {base.employees.find((p) => p.id === a.employee)?.name} · {a.employee}
                  </b>
                  {" · "}
                  {a.dates.map(stamp).join(", ")}
                </p>
              ))}
            </details>
          )}
          <p>{guide[section].text} Không sửa mốc đã ghi, số phép đã cấp hoặc quyết định duyệt.</p>
          <button
            type="button"
            onClick={() => {
              check(undefined);
              notice("");
            }}
          >
            Chỉnh lại
          </button>
        </div>
      )}
    </Drawer>
  );
}
