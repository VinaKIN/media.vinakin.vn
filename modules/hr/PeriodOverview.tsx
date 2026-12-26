import { useState } from "react";
import { ArrowRight, CheckCircle2, ChevronUp, CircleDashed } from "lucide-react";
import { type Page, Panel, useHr } from "./ui";
import { canSign, lateApproval, endMonth, period, reviewState, stamp, workday } from "./logic/calendar";
import { activeLot } from "./logic/handoff";
import { grants } from "./logic/access";
import { canVerifyPunch, supervises } from "./logic/punch-proof";
import { holidayWarning } from "./logic/leave";
import { annualAccount } from "./logic/ledger";
import { isLeave, kinds } from "./types";
const charts = [
  "Nghỉ theo ngày",
  "Nghỉ theo đơn vị",
  "Loại nghỉ",
  "Muộn và sớm theo ngày",
  "Phút OT theo ngày",
  "Phút OT theo đơn vị",
  "Phút OT theo nhân viên",
];
export function PeriodOverview() {
  const { db, selected, month, me, today, time, role, go, show, forms, rows } = useHr();
  const [tab, open] = useState(0),
    key = "vk.hr.widgets." + me.id;
  const [order, arrange] = useState<number[]>(() => {
    try {
      const a = JSON.parse(localStorage.getItem(key) ?? "null");
      if (Array.isArray(a) && a.every((i) => Number.isInteger(i) && charts[i])) return a;
    } catch {}
    return [3, 4];
  });
  const change = (a: number[]) => {
    arrange(a);
    try {
      localStorage.setItem(key, JSON.stringify(a));
    } catch {}
  };
  const date = { from: month + "-01", to: endMonth(month) };
  const p = db.periods[month],
    lot = activeLot(db, month);
  const allowed = new Set(selected.map((x) => x.id));
  const mine = forms.filter((f) => canSign(f, me.id, time, db.cover));
  const overdue = mine.filter((f) => lateApproval(f, time));
  const missing = selected.filter((p) => !db.shifts.some((s) => s.id === p.shift));
  const wait = db.punches.filter(
    (v) =>
      allowed.has(v.employee) &&
      period(v.day) === month &&
      reviewState(db, v) === "Chờ duyệt" &&
      canVerifyPunch(db, me.id, v, today),
  );
  const issues =
    db.periodMessages?.filter(
      (x) =>
        x.month === month &&
        allowed.has(x.employee) &&
        !x.reply &&
        !db.periodMessages?.some((y) => y.reply === x.id),
    ) ?? [];
  const confirm = p?.rows.filter((r) => allowed.has(r.id) && !p.confirmed.includes(r.id)).length ?? 0;
  const closed = !!p?.locked,
    manager = role === "manager" || role === "director",
    isHR = role === "hr";
  const personal = role === "employee";
  const shift = workday(db, me, today, today).shift;
  const head = personal
    ? shift.name +
      " · " +
      shift.start +
      " – " +
      shift.end +
      " · Phép còn " +
      annualAccount(db, me, today).remaining.toLocaleString("vi-VN") +
      " ngày"
    : role === "accountant"
      ? lot?.receipt
        ? "Đã đối chiếu"
        : lot
          ? "Chờ nhận tệp"
          : closed
            ? "Đã chốt, chờ xuất"
            : "Chưa có kỳ khóa"
      : isHR
        ? closed
          ? "Đã khóa kỳ"
          : p
            ? "Còn " + confirm + " xác nhận"
            : "Chuẩn bị bảng công"
        : "Chờ tôi duyệt · " + mine.length;
  const steps: [string, Page, string, boolean][] = [
    ["Danh mục ca", "shifts", db.shifts.length + " ca", !!db.shifts.length],
    ["Phân ca", "roster", missing.length + " người thiếu ca", !!selected.length && !missing.length],
    [
      "Bảng chi tiết",
      "detail",
      month,
      !!p || db.punches.some((x) => period(x.day) === month && allowed.has(x.employee)),
    ],
    ["Mốc và đơn", "approval", wait.length + " mốc · " + mine.length + " đơn", !wait.length && !mine.length],
    ["Tổng hợp", "summary", p ? "Đã lập" : "Chưa gửi", !!p],
    ["Xác nhận", "summary", p ? confirm + " còn chờ" : "Chưa mở", !!p && !confirm],
    ["Khóa công", "summary", closed ? "Đã khóa" : "Chưa khóa", closed],
    [
      "Bàn giao Kế toán",
      "summary",
      lot?.receipt ? "Đã đối chiếu" : lot ? "Chờ xác nhận" : "Chưa nhận",
      !!lot?.receipt,
    ],
  ];
  const tasks: [string, Page][] = [];
  if (missing.length) tasks.push([missing.length + " người thiếu ca", "roster"]);
  if (wait.length) tasks.push([wait.length + " mốc cần xác minh", "approval"]);
  if (overdue.length) tasks.push([overdue.length + " đơn quá hạn", "approval"]);
  if (issues.length) tasks.push([issues.length + " thắc mắc chưa trả lời", "summary"]);
  if (!p && db.invalidations?.some((x) => x.month === month))
    tasks.push(["Cập nhật lại bảng công", "summary"]);
  if (isHR && holidayWarning(db, selected, today)) tasks.push(["Kiểm tra lịch lễ", "settings"]);
  const first: [string, Page, boolean][] = [
    ["Đơn vị", "people", !!db.units?.length],
    ["Nhân viên", "people", !!selected.length],
    ["Ca làm việc", "shifts", !!db.shifts.length],
    ["Lịch lễ", "settings", !holidayWarning(db, selected, today)],
    ["Quy định", "settings", !!db.regulations?.history.length],
    ["Phân ca", "roster", !missing.length && !!selected.length],
  ];
  const view = (page: Page) => go(page, ["detail", "summary", "roster"].includes(page) ? date : {});
  function bars(i: number) {
    const data = new Map<string, number>();
    for (const r of rows) {
      const label =
        i === 1 || i === 5
          ? (r.p.unit ?? r.p.org)
          : i === 6
            ? r.p.name
            : i === 2
              ? r.forms
                  .filter((f) => isLeave(f.kind) && f.status === "Đã duyệt")
                  .map((f) => kinds[f.kind])
                  .join(", ")
              : stamp(r.d);
      const count =
        i <= 2 ? r.leave : i === 3 ? +!!(r.late || r.early) : r.otParts.reduce((n, x) => n + x.minutes, 0);
      if (!label || !count || (i === 6 && !isHR && !supervises(me.id, r.p))) continue;
      data.set(label, (data.get(label) ?? 0) + count);
    }
    const top = Math.max(...data.values(), 1);
    return (
      <div className="ho-result" key={i}>
        <b>{charts[i]}</b>
        <button
          aria-label={"Đưa lên đầu · " + charts[i]}
          onClick={() => change([i, ...order.filter((x) => x !== i)])}
        >
          <ChevronUp size={15} />
        </button>
        {!data.size ? (
          <p>Chưa có phát sinh trong khoảng đã chọn.</p>
        ) : (
          [...data]
            .sort((a, b) => b[1] - a[1])
            .map(([label, value]) => (
              <div className="vk-bar" key={label}>
                <span>{label}</span>
                <i style={{ width: (100 * value) / top + "%" }} />
                <b>{value.toLocaleString("vi-VN")}</b>
              </div>
            ))
        )}
      </div>
    );
  }
  return (
    <Panel
      title={head}
      action={
        <button onClick={() => (personal ? go("punch") : manager ? go("approval") : view("summary"))}>
          {personal ? "Ca hôm nay" : manager ? "Phê duyệt" : "Bảng công"} <ArrowRight size={15} />
        </button>
      }
    >
      <div className="h-pad">
        {personal ? (
          <div className="h-wrap">
            <button onClick={() => view("detail")}>Lịch công {month}</button>
            <button onClick={() => go("requests")}>Đơn của tôi</button>
            <button onClick={() => show({ type: "form", kind: "NGHI_PHEP" })}>Xin nghỉ</button>
          </div>
        ) : (
          <div className="h-wrap">
            {["Việc trong kỳ", "Quy trình", "Biểu đồ", "Bắt đầu sử dụng"].map(
              (t, i) =>
                (i === 0 || i === 2 || isHR || manager) && (
                  <button
                    key={i}
                    aria-pressed={tab === i}
                    onClick={() => open(i)}
                    className={tab === i ? "h-main" : ""}
                  >
                    {t}
                  </button>
                ),
            )}
          </div>
        )}
        {p && !closed && p.rows.some((r) => r.id === me.id) && !p.confirmed.includes(me.id) && (
          <button onClick={() => view("summary")}>Phiếu công {month} cần xác nhận</button>
        )}
        {tab === 0 && !personal && (
          <div className="h-wrap">
            {tasks.length ? (
              tasks.map(([name, page]) => (
                <button className="h-link" key={name} onClick={() => view(page)}>
                  {name}
                </button>
              ))
            ) : (
              <small>Chưa có việc cần đối chiếu · {month}</small>
            )}
          </div>
        )}
        {tab === 1 && !personal && (
          <div className="vk-steps">
            {steps.map(([name, page, detail, done], i) => (
              <button key={name} onClick={() => view(page)}>
                {done ? <CheckCircle2 size={18} /> : <CircleDashed size={18} />}
                <span>
                  {i + 1}. {name}
                  <small>{detail}</small>
                </span>
              </button>
            ))}
          </div>
        )}
        {tab === 2 && !personal && (
          <>
            <div className="h-wrap">
              {charts.map((c, i) =>
                i !== 6 || manager || isHR ? (
                  <label key={c}>
                    <input
                      type="checkbox"
                      checked={order.includes(i)}
                      onChange={() =>
                        change(order.includes(i) ? order.filter((x) => x !== i) : [...order, i])
                      }
                    />
                    {c}
                  </label>
                ) : null,
              )}
            </div>
            <div className="h-fields">{order.map(bars)}</div>
          </>
        )}
        {tab === 3 && (
          <div className="h-wrap">
            <b>
              {first.filter((x) => x[2]).length}/{first.length}
            </b>
            {first.map(([name, page, done]) => (
              <button
                key={name}
                disabled={page === "settings" && !grants(db, me.id, "Quy định", "Xem")}
                onClick={() => view(page)}
              >
                {done ? <CheckCircle2 size={16} /> : <CircleDashed size={16} />} {name}
              </button>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
