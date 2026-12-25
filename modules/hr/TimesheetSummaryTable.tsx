import { Download, LockKeyhole, Send, CheckCircle2 } from "lucide-react";
import { monthAt, reviewState, stamp, totals, type Day } from "./logic/calendar";
import { organs, type Summary } from "./types";
import { Panel, Grid, Person, useHr, num, Badge, Drawer } from "./ui";
import { download } from "./ImportWizard3Step";
export function filterDay(r: Day, s: string) {
  if (!s) return true;
  if (s === "Muộn hoặc sớm") return !!(r.late || r.early);
  if (s === "Có mốc vào") return r.scheduled > r.leave && (!!r.fix || r.items.some((v) => v.kind === "in"));
  if (s === "Nghỉ cả ca") return r.scheduled > 0 && r.leave === r.scheduled;
  if (s === "Chưa có mốc") return !r.fix && !r.items.some((v) => v.kind === "in") && r.scheduled > r.leave;
  if (s === "Đối chiếu")
    return !!(r.pending || r.missing || r.late || r.early || (r.scheduled > r.leave && !r.arrive));
  if (s === "Nghỉ") return r.leave > 0;
  if (s === "Cần xử lý") return r.pending || r.missing;
  return r.status === s;
}
export function Detail() {
  const { rows, show, page, filter, db, go, from, to, selected } = useHr();
  const log = page === "logs";
  const data = rows.filter((r) => filterDay(r, filter.status));
  const punches = db.punches
    .filter(
      (v) =>
        v.day >= from &&
        v.day <= to &&
        selected.some((p) => p.id === v.employee) &&
        (!filter.shift || rows.some((r) => r.p.id === v.employee && r.d === v.day)) &&
        (!filter.status || reviewState(db, v) === filter.status || v.issues.includes(filter.status)),
    )
    .sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time));
  return (
    <Panel
      title={log ? "Dữ liệu gốc · " + punches.length + " mốc" : "Bảng công chi tiết · " + data.length + " dòng"}
      action={
        <button className="h-main" onClick={() => go("punch")}>
          Chấm công
        </button>
      }
    >
      {log ? (
        <>
          <p className="h-pad h-muted">
            Lưu trên trình duyệt · Chỉ dùng dữ liệu giả. Thời hạn ảnh và vị trí theo thiết kế là 12 tháng. Bản thử
            không lưu ảnh hoặc GPS thật.
          </p>
          <Grid
            heads={["Họ tên", "Ngày", "Vào/Ra", "Phương thức", "Địa điểm", "Trạng thái"]}
            rows={punches.map((v) => [
              <Person key={v.id} p={selected.find((p) => p.id === v.employee)!} />,
              stamp(v.day),
              <button className="h-link" key={v.id} onClick={() => show({ type: "review", id: v.id })}>
                {v.kind === "in" ? "VÀO" : "RA"} · {v.time}
              </button>,
              v.method + (v.offline ? " · Mất mạng" : ""),
              organs[v.site],
              <Badge key={v.id} text={reviewState(db, v)} action={() => show({ type: "review", id: v.id })} />,
            ])}
          />
        </>
      ) : (
        <Grid
          heads={["Nhân viên", "Ngày · Ca", "Vào", "Ra", "Muộn / Sớm", "Công", "Trạng thái"]}
          rows={data.map((r) => [
            <Person key={r.p.id} p={r.p} />,
            <button className="h-link" key={r.d} onClick={() => show({ type: "day", employee: r.p.id, day: r.d })}>
              {stamp(r.d)} · {r.shift.id}
            </button>,
            r.arrive || "—",
            r.depart || "—",
            r.late + " / " + r.early + " phút",
            num(r.credit),
            <Badge
              key={r.p.id}
              text={r.status}
              action={() => show({ type: "day", employee: r.p.id, day: r.d })}
            />,
          ])}
        />
      )}
    </Panel>
  );
}
const header = [
  "Mã NV",
  "Tên nhân viên",
  "Đơn vị",
  "Theo lịch",
  "Công",
  "Nghỉ",
  "Muộn/sớm",
  "Thiếu",
  "Phút làm",
  "OT thường (phút)",
  "OT nghỉ (phút)",
  "OT lễ (phút)",
];
function line(e: Summary) {
  return [e.id, e.name, organs[e.org], e.scheduled, e.credit, e.leave, e.late, e.absent, e.minutes, ...e.ot].map(
    String,
  );
}
export function TimesheetSummaryTable() {
  const { hr, role, me, db, selected, filter, month, show, switchMonth, today } = useHr();
  const p = db.periods[month],
    locked = !!p?.locked;
  const data = p?.rows ?? totals(db, month, today);
  const factors = p?.factors ?? [db.policy.weekday, db.policy.rest, db.policy.holiday];
  const visible = data.filter(
    (r) =>
      (locked && role === "accountant" && !filter.org && !filter.shift) ||
      selected.some((e) => e.id === r.id && (!filter.shift || e.shift === filter.shift)),
  );
  const mine = p?.rows.some((e) => e.id === me.id) && !p.confirmed.includes(me.id);
  const done = p && p.confirmed.length === p.rows.length;
  const act = (id: string) => show({ type: "period", id });
  return (
    <Panel
      title="Bảng công tổng hợp"
      action={
        <div className="h-wrap">
          <button onClick={() => switchMonth(monthAt(month, -1))}>Kỳ trước</button>
          <input
            aria-label="Tháng công"
            type="month"
            value={month}
            onChange={(e) => switchMonth(e.target.value)}
          />
          <button onClick={() => switchMonth(monthAt(month, 1))}>Kỳ sau</button>
        </div>
      }
    >
      <div className="h-pad h-stack">
        <div className="h-wrap">
          <Badge text={locked ? "Đã khóa" : "Chưa khóa"} />
          <Badge text={p ? "Đã xác nhận " + p.confirmed.length + "/" + p.rows.length : "Chưa gửi xác nhận"} />
          {!p && hr && (
            <button className="h-main" onClick={() => act("send")}>
              <Send size={16} />
              Gửi xác nhận
            </button>
          )}
          {p && !locked && mine && (
            <button className="h-main" onClick={() => act("confirm")}>
              <CheckCircle2 size={16} />
              Xác nhận công của tôi
            </button>
          )}
          {hr && p && !locked && (
            <button disabled={!done} onClick={() => act("lock")}>
              <LockKeyhole size={16} />
              Chốt công
            </button>
          )}
          {locked && (hr || role === "director") && (
            <button onClick={() => act("export")}>
              <Download size={16} />
              Xuất bảng công
            </button>
          )}
        </div>
        <small>
          Kỳ tháng {month.split("-").reverse().join("/")} · Hệ số làm thêm mẫu theo ngày thường, nghỉ và lễ lần
          lượt {factors.join("% · ")}%. Thời lượng tính bằng phút.
        </small>
        {p && !locked && hr && !done && (
          <p>
            Chờ xác nhận ·{" "}
            {p.rows
              .filter((e) => !p.confirmed.includes(e.id))
              .map((e) => e.name)
              .join(", ")}
          </p>
        )}
        {locked && (
          <div className="h-note">Kỳ đã khóa. Kế toán đã có thể nhận bảng công để lập lương trên bản thử.</div>
        )}
      </div>
      <Grid
        heads={[
          "Nhân viên",
          "Theo lịch",
          "Công",
          "Nghỉ",
          "Muộn/sớm",
          "Thiếu",
          "OT thường",
          "OT nghỉ",
          "OT lễ",
          "Xác nhận",
        ]}
        rows={visible.map((r) => [
          <button key={r.id} className="h-link" onClick={() => show({ type: "calendar", employee: r.id })}>
            {r.name}
          </button>,
          num(r.scheduled),
          num(r.credit),
          num(r.leave),
          r.late,
          num(r.absent),
          ...r.ot,
          <Badge
            key={r.id}
            text={p?.confirmed.includes(r.id) ? "Đã xác nhận" : p ? "Chờ xác nhận" : "Chưa gửi"}
          />,
        ])}
      />
    </Panel>
  );
}
export function PeriodDialog() {
  const { overlay, save, db, month, me, today } = useHr();
  const action = overlay?.id;
  if (action !== "export" && action !== "lock" && action !== "confirm" && action !== "send") return null;
  const p = db.periods[month],
    data = p?.rows ?? totals(db, month, today);
  const rows = action === "confirm" ? data.filter((e) => e.id === me.id) : data;
  const title = {
    export: "Xuất kỳ đã khóa",
    confirm: "Xác nhận công cá nhân",
    lock: "Chốt kỳ và chuyển công cho Kế toán",
    send: "Gửi xác nhận bảng công",
  }[action];
  return (
    <Drawer
      title={title}
      submit="Xác nhận"
      onSubmit={async () => {
        const after = await save({ action, month }, "Đã thực hiện · " + title);
        if (after && action === "export")
          download("Bang-cong-" + month, [
            ["Kỳ", month, "Người xuất", me.id, "Số dòng", String(rows.length)],
            header,
            ...rows.map(line),
            ["Hệ số mẫu (%)", ...p.factors.map(String)],
          ]);
      }}
    >
      <p>
        {month.split("-").reverse().join("/")} · {rows.length} người · Toàn kỳ, không áp dụng bộ lọc hiển thị.
      </p>
      {action === "lock" && (
        <p className="h-warn">Sau khi chốt sẽ không thể sửa kỳ. Bảng công được chuyển cho Kế toán.</p>
      )}
      {action === "send" && (
        <p>Chỉ gửi khi kỳ đã kết thúc, đủ mốc và đã xử lý các đơn. Đổi người dùng mẫu để từng người xác nhận.</p>
      )}
      {rows.map((r) => (
        <div key={r.id} className="h-row">
          <b>{r.name}</b>
          <span>
            {num(r.credit)} công · {r.pending} cần xem
          </span>
        </div>
      ))}
    </Drawer>
  );
}
