import { useState } from "react";
import { type Punch, organs } from "./types";
import { useHr, Grid, Person, Badge, num } from "./ui";
import { range, endMonth, reviewState, stamp, summary, workday, vietnam, period } from "./logic/calendar";
import { maySeeProof, canVerifyPunch, proofUntil } from "./logic/punch-proof";
import { grants } from "./logic/access";
const channel = (v: Punch) =>
  v.offline
    ? "Gửi bù"
    : v.channel === "phone"
      ? "Điện thoại"
      : v.channel === "tablet"
        ? "Máy tính bảng"
        : "Web";
export function PunchInbox({ list, approval = false }: { list?: Punch[]; approval?: boolean }) {
  const { db, show, selected, me, today, busy, save } = useHr();
  const [dir, direction] = useState(""),
    [source, origin] = useState(""),
    [method, via] = useState(""),
    [issue, flag] = useState(""),
    [columns, configure] = useState(["Điểm", "Phương thức", "Lý do"]),
    [ids, select] = useState<string[]>([]),
    [why, set] = useState(""),
    [decision, confirm] = useState<boolean>();
  if (!grants(db, me.id, "Mốc công", "Xem")) return null;
  const people = new Map(selected.map((p) => [p.id, p]));
  const rows = (list ?? db.punches).filter(
    (v) =>
      people.has(v.employee) &&
      maySeeProof(db, me.id, v, today) &&
      (!approval || (reviewState(db, v) === "Chờ duyệt" && canVerifyPunch(db, me.id, v, today))),
  );
  if (approval && !rows.length) return null;
  const filtered = rows.filter(
    (x) =>
      (!dir || x.kind === dir) &&
      (!method || x.method === method) &&
      (!issue || x.issues.includes(issue)) &&
      (!source || source === channel(x)),
  );
  const can = (v: Punch) =>
    reviewState(db, v) === "Chờ duyệt" &&
    canVerifyPunch(db, me.id, v, today) &&
    !db.periods[period(v.day)]?.locked;
  const reviewable = filtered.filter(can);
  const chosen = reviewable.filter((x) => ids.includes(x.id)).map((x) => x.id);
  const visible = [
    "Mã NV",
    "Đơn vị",
    "Chức danh",
    "Mã chấm công",
    "Điểm",
    "Phương thức",
    "Nguồn",
    "Mã máy",
    "Ghi nhận",
    "Lý do",
    "Ảnh",
    "Wi-Fi",
    "Hết hạn",
    "Người duyệt",
  ];
  const headers = visible.filter((k) => columns.includes(k));
  function options(label: string, items: string[], value: string, change: (x: string) => void) {
    return (
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{label}</option>
        {[...new Set(items)].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    );
  }
  return (
    <section className="h-box h-stack h-pad" onChange={() => confirm(undefined)}>
      <b>
        {approval ? "Mốc chờ tôi duyệt" : "Dữ liệu trong phạm vi xem"} · {filtered.length}
      </b>
      <div className="h-wrap">
        <select aria-label="Chiều" value={dir} onChange={(e) => direction(e.target.value)}>
          <option value="">Vào và Ra</option>
          <option value="in">Vào</option>
          <option value="out">Ra</option>
        </select>
        {options("Mọi nguồn", rows.map(channel), source, origin)}
        {options(
          "Mọi phương thức",
          rows.map((x) => x.method),
          method,
          via,
        )}
        {options(
          "Mọi bất thường",
          rows.flatMap((x) => x.issues),
          issue,
          flag,
        )}
      </div>
      <details className="vk-options">
        <summary>Chọn cột</summary>
        <div className="hr-fields">
          {visible.map((k) => (
            <label key={k} className="h-check">
              <input
                type="checkbox"
                checked={columns.includes(k)}
                onChange={() =>
                  configure(columns.includes(k) ? columns.filter((x) => x !== k) : [...columns, k])
                }
              />
              {k}
            </label>
          ))}
        </div>
      </details>
      {reviewable.length > 0 && (
        <div className="h-wrap">
          <button
            onClick={() => {
              confirm(undefined);
              select(chosen.length === reviewable.length ? [] : reviewable.map((x) => x.id));
            }}
          >
            {chosen.length === reviewable.length ? "Bỏ chọn" : "Chọn tất cả mốc chờ"}
          </button>
          {chosen.length > 0 && (
            <>
              <input
                aria-label="Lý do xét mốc"
                maxLength={90}
                placeholder="Lý do xử lý *"
                value={why}
                onChange={(e) => set(e.target.value)}
              />
              <button disabled={!why.trim()} onClick={() => confirm(true)}>
                Công nhận {chosen.length} mốc
              </button>
              <button disabled={!why.trim()} onClick={() => confirm(false)}>
                Từ chối {chosen.length} mốc
              </button>
            </>
          )}
          {decision !== undefined && !!chosen.length && (
            <button
              className="h-main"
              disabled={busy}
              onClick={async () => {
                if (
                  await save(
                    { action: "reviewMany", ids: chosen, why, accept: decision },
                    "Đã ghi quyết định.",
                    true,
                  )
                ) {
                  select([]);
                  set("");
                  confirm(undefined);
                }
              }}
            >
              Xác nhận {decision ? "công nhận" : "từ chối"} {chosen.length} mốc
            </button>
          )}
        </div>
      )}
      <Grid
        heads={["Nhân viên", "Ngày công", "Mốc", "Trạng thái", ...headers]}
        rows={filtered.map((v) => {
          const p = people.get(v.employee)!,
            expired = today >= proofUntil(v),
            review = db.reviews.find((x) => x.id === v.id);
          const values = [
            p.id,
            organs[p.org],
            p.title,
            p.code,
            expired ? "Hết hạn" : organs[v.site],
            v.method,
            channel(v),
            v.device || "—",
            v.created ? stamp(vietnam(v.created)) + " " + vietnam(v.created).slice(11) : "—",
            v.issues.join(" · ") || "—",
            expired ? "Hết hạn" : v.photo ? "Có" : "Thiếu",
            v.proof?.includes("wifi") ? "Có" : "—",
            stamp(proofUntil(v)),
            review?.by || "—",
          ];
          return [
            <div key={v.id} className="h-wrap">
              {can(v) && (
                <input
                  type="checkbox"
                  aria-label={"Chọn mốc " + v.id}
                  checked={ids.includes(v.id)}
                  onChange={(e) => select(e.target.checked ? [...ids, v.id] : ids.filter((x) => x !== v.id))}
                />
              )}
              <Person p={p} />
            </div>,
            <button
              key={v.id}
              className="h-link"
              onClick={() => show({ type: "day", day: v.day, employee: p.id })}
            >
              {stamp(v.day)}
            </button>,
            <button key={v.id} className="h-link" onClick={() => show({ type: "review", id: v.id })}>
              {v.kind === "in" ? "VÀO" : "RA"} · {v.time}
              {v.nextDay ? " (+1)" : ""}
            </button>,
            <Badge
              key={v.id}
              text={
                !review && db.proofNotes?.findLast((x) => x.id === v.id)?.request
                  ? "Cần bổ sung"
                  : reviewState(db, v)
              }
              action={() => show({ type: "review", id: v.id })}
            />,
            ...headers.map((k) => values[visible.indexOf(k)]),
          ];
        })}
      />
    </section>
  );
}

export function MonthMatrix() {
  const { db, month, today, selected, filter, show } = useHr();
  const [open, expand] = useState(false);
  const days = range(month + "-01", endMonth(month));
  return (
    <details className="vk-options" onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>
        Lưới công tháng {month.split("-").reverse().join("/")} ·{" "}
        {db.periods[month]?.locked ? "Đã khóa" : "Đang mở"}
      </summary>
      {open && (
        <div className="vk-roster-grid-month">
          <small>
            Bấm ngày để xem ca, mốc gốc, đơn và cảnh báo. Tổng lấy cả tháng theo bộ tính công
            {filter.shift ? ", chỉ hiện ô của ca đang chọn" : ""}.
          </small>
          <Grid
            heads={[
              "Nhân viên",
              ...days.map((d) => d.slice(-2)),
              "Tổng công",
              "Muộn / sớm (phút)",
              "OT (phút)",
              "Suất ăn",
              "Điều động",
            ]}
            rows={selected.map((p) => {
              const rows = days.map((d) => workday(db, p, d, today)),
                total = db.periods[month]?.locked
                  ? db.periods[month].rows.find((x) => x.id === p.id)
                  : summary(p, rows, db, month);
              return [
                <Person key={p.id} p={p} />,
                ...rows.map((r) => {
                  if (
                    (filter.shift && r.shift.id !== filter.shift) ||
                    r.d < p.joined ||
                    (p.left && p.left <= r.d)
                  )
                    return "—";
                  const label = r.pending
                    ? "Chờ duyệt"
                    : r.missing
                      ? "Thiếu mốc"
                      : r.trip
                        ? "Công tác"
                        : r.remote
                          ? "Từ xa"
                          : r.dayType === "holiday"
                            ? "Lễ"
                            : r.unpaid
                              ? "Nghỉ không lương"
                              : r.leave
                                ? "Nghỉ có đơn"
                                : !r.scheduled
                                  ? "Nghỉ tuần"
                                  : r.status;
                  return (
                    <button
                      className="h-link"
                      key={r.d}
                      onClick={() => show({ type: "day", employee: p.id, day: r.d })}
                    >
                      <b>
                        {r.shift.id} · {num(r.credit)}
                      </b>
                      <br />
                      {r.arrive || "—"} – {r.depart || "—"}
                      <br />
                      <small>
                        {label}
                        {r.fix ? " · Điều chỉnh" : ""}
                      </small>
                    </button>
                  );
                }),
                total ? num(total.credit) : "—",
                rows.reduce((n, r) => n + r.late, 0) + " / " + rows.reduce((n, r) => n + r.early, 0),
                total?.ot.reduce((a, b) => a + b, 0) ?? "—",
                total?.meals ?? "—",
                total?.dispatch ?? "—",
              ];
            })}
          />
        </div>
      )}
    </details>
  );
}
