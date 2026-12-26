import { maySeeProof } from "./logic/punch-proof";
import { holidayWarning } from "./logic/leave";
import { Download, LockKeyhole, Send, CheckCircle2 } from "lucide-react";
import {
  needsAttendance,
  onLeave,
  present,
  monthAt,
  reviewState,
  stamp,
  totals,
  type Day,
} from "./logic/calendar";
import { PunchInbox, MonthMatrix } from "./PunchInbox";
import { DayLedger } from "./DayLedger";
import { MySlip, sheetLine, projectColumns } from "./Templates";
import { defaultTemplates, sheetLabels } from "./template-options";
import { Panel, Grid, Person, useHr, num, Badge, Drawer } from "./ui";
import { PeriodQuestions } from "./PeriodQuestions";
import { HandoffPanel } from "./HandoffPanel";
import { download } from "./ImportWizard3Step";
import { OvertimeSummary, overtimeLines, overtimeHeads } from "./OvertimeView";
import { useState, type ReactNode } from "react";
import { endMonth } from "./logic/calendar";
import { effective } from "./logic/rules";
import { columnsFor, computeCells } from "./logic/columns";
import type { Column, Sheet } from "./attendance-options";
type SheetRow = {
  unit: string;
  date: string;
  numbers: Record<string, number>;
  text: Record<string, ReactNode>;
};
function CustomGrid({ sheet, data }: { sheet: Sheet; data: SheetRow[] }) {
  const { db } = useHr();
  const groups = new Map<string, { columns: Column[]; rows: ReactNode[][]; units: Set<string> }>();
  for (const r of data) {
    const o = effective(db, r.unit, r.date).options;
    const columns = o.layouts[sheet] ?? columnsFor(sheet),
      key = JSON.stringify(columns);
    if (!groups.has(key))
      groups.set(key, { columns: columns.filter((c) => c.visible), rows: [], units: new Set() });
    const group = groups.get(key)!;
    group.units.add(r.unit);
    let values = r.numbers,
      warning = "";
    try {
      values = computeCells(columns, r.numbers);
    } catch (err) {
      warning = (err as Error).message;
    }
    group.rows.push(
      group.columns.map((c) => r.text[c.id] ?? (c.formula && warning ? warning : num(values[c.id] ?? 0))),
    );
  }
  if (!groups.size) return <Grid heads={[]} rows={[]} />;
  return (
    <>
      {[...groups.values()].map((g, i) => (
        <div key={i}>
          {groups.size > 1 && (
            <small className="h-pad">
              {[...g.units].map((id) => db.units?.find((u) => u.id === id)?.name ?? id).join(", ")} · Mẫu{" "}
              {i + 1}
            </small>
          )}
          <Grid heads={g.columns.map((c) => c.label)} rows={g.rows} />
        </div>
      ))}
    </>
  );
}
export function filterDay(r: Day, s: string) {
  if (!s) return true;
  if (s === "Đi muộn") return r.late > 0;
  if (s === "Muộn hoặc sớm") return !!(r.late || r.early);
  if (s === "Có mốc vào") return present(r);
  if (s === "Nghỉ cả ca") return onLeave(r);
  if (s === "Chưa có mốc") return needsAttendance(r) && !present(r);
  if (s === "Thiếu công") return r.missing;
  if (s === "Đối chiếu")
    return !!(
      r.warnings.length ||
      r.pending ||
      r.missing ||
      r.late ||
      r.early ||
      (r.scheduled > r.leave && !r.arrive)
    );
  if (s === "Nghỉ") return r.leave > 0;
  if (s === "Cần xử lý") return r.pending || r.missing;
  return r.status === s;
}
export function Detail() {
  const { rows, show, page, filter, db, go, from, to, selected, me, role, now, today } = useHr();
  const opts = effective(db, filter.org || (role === "employee" ? (me.unit ?? me.org) : ""), today).options;
  const [opened, setOpened] = useState("");
  if (page === "detail" && !opts.refresh && opened !== from + to)
    return (
      <Panel title="Bảng công chi tiết">
        <div className="h-pad">
          <button onClick={() => setOpened(from + to)}>Cập nhật bảng công</button>
        </div>
      </Panel>
    );
  const log = page === "logs";
  const data = rows.filter((r) => filterDay(r, filter.status));
  const punches = db.punches
    .filter((v) => maySeeProof(db, me.id, v, today))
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
    <>
      {!log && <DayLedger data={data} compare />}
      <Panel
        title={
          log ? "Dữ liệu gốc · " + punches.length + " mốc" : "Bảng công chi tiết · " + data.length + " dòng"
        }
        action={
          <button className="h-main" onClick={() => go("punch")}>
            Chấm công
          </button>
        }
      >
        {log ? (
          <>
            <p className="h-pad h-muted">
              Lưu trên trình duyệt · Chỉ dùng dữ liệu giả. Thời hạn ảnh và vị trí theo thiết kế là 12 tháng.
              Bản thử không lưu ảnh hoặc GPS thật.
            </p>
            <PunchInbox list={punches} />
          </>
        ) : (
          <>
            <small className="h-pad">
              {opts.refresh
                ? "Tính khi mở trang · Giờ nhắc " +
                  opts.refreshAt +
                  (now >= opts.refreshAt ? " · Đã đến giờ cập nhật" : "")
                : "Cập nhật thủ công"}{" "}
              · Chưa có máy chủ chạy nền
            </small>
            <MonthMatrix />
            <CustomGrid
              sheet="detail"
              data={data.map((r) => ({
                unit: r.p.unit ?? r.p.org,
                date: r.d,
                numbers: {
                  credit: r.credit,
                  minutes: r.minutes,
                  late: r.late,
                  early: r.early,
                  worked: r.worked,
                  paid: r.paid,
                  trip: r.trip,
                  remote: r.remote,
                },
                text: {
                  person: <Person p={r.p} />,
                  date: (
                    <button
                      className="h-link"
                      onClick={() => show({ type: "day", employee: r.p.id, day: r.d })}
                    >
                      {stamp(r.d)} · {r.shift.id}
                    </button>
                  ),
                  arrive: r.arrive || "—",
                  depart: r.depart || "—",
                  delay: r.late + " / " + r.early + " phút",
                  status: (
                    <Badge
                      text={[r.status, ...r.warnings].join(" · ")}
                      action={() => show({ type: "day", employee: r.p.id, day: r.d })}
                    />
                  ),
                },
              }))}
            />
          </>
        )}
      </Panel>
    </>
  );
}
export function TimesheetSummaryTable() {
  const { hr, role, me, db, selected, filter, month, show, switchMonth, today } = useHr();
  const p = db.periods[month],
    locked = !!p?.locked;
  const [created, create] = useState("");
  const scheme = effective(
    db,
    filter.org || (role === "employee" ? (me.unit ?? me.org) : ""),
    endMonth(month),
  );
  const ready = p || scheme.options.autoCreate || created === month + filter.org;
  const data = p?.rows ?? (ready ? totals(db, month, today) : []);
  const factors = p?.factors ?? [scheme.policy.weekday, scheme.policy.rest, scheme.policy.holiday];
  const visible = data.filter(
    (r) =>
      (locked && role === "accountant" && !filter.org && !filter.shift) ||
      selected.some((e) => e.id === r.id && (!filter.shift || e.shift === filter.shift)),
  );
  const mine = p?.rows.some((e) => e.id === me.id) && !p.confirmed.includes(me.id);
  const done = p && p.confirmed.length === p.rows.length;
  const act = (id: string) => show({ type: "period", id });
  const holiday = holidayWarning(db, selected, endMonth(month));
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
        {holiday && !locked && <div className="h-warn">{holiday}</div>}
        <div className="h-wrap">
          <Badge text={locked ? "Đã khóa" : "Chưa khóa"} />
          {locked &&
            p?.rows
              .filter((x) => x.id === me.id)
              .map((row) => <MySlip row={row} month={month} key={row.id} />)}
          <Badge text={p ? "Đã xác nhận " + p.confirmed.length + "/" + p.rows.length : "Chưa gửi xác nhận"} />
          {!ready && <button onClick={() => create(month + filter.org)}>Tạo bảng kỳ này</button>}
          {!p && ready && hr && (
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
          Kỳ tháng {month.split("-").reverse().join("/")} · Hệ số mẫu ban ngày ngoài khung riêng (thường,
          nghỉ, lễ) {factors.join("% · ")}%. Thời lượng tính bằng phút.
        </small>
        {ready && <OvertimeSummary rows={visible} />}
        {visible.some((r) => r.meals || r.dispatch) && (
          <details className="vk-options">
            <summary>Suất ăn và công điều động · Thống kê riêng</summary>
            <Grid
              heads={["Nhân viên", "Suất ăn", "Công điều động"]}
              rows={visible.map((r) => [r.name, num(r.meals ?? 0), num(r.dispatch ?? 0)])}
            />
          </details>
        )}
        {p && !locked && hr && !done && (
          <p>
            Chờ xác nhận ·{" "}
            {p.rows
              .filter((e) => !p.confirmed.includes(e.id))
              .map((e) => e.name)
              .join(", ")}
          </p>
        )}
        <PeriodQuestions key={month + me.id + "-messages"} />
        {locked && <HandoffPanel key={month + me.id} />}
      </div>
      {ready && (
        <CustomGrid
          sheet="summary"
          data={visible.map((r) => ({
            unit: db.employees.find((e) => e.id === r.id)?.unit ?? r.org,
            date: endMonth(month),
            numbers: {
              scheduled: r.scheduled,
              standard: r.standard ?? r.scheduled,
              credit: r.credit,
              leave: r.leave,
              late: r.late,
              absent: r.absent,
              ot0: r.ot[0],
              ot1: r.ot[1],
              ot2: r.ot[2],
              minutes: r.minutes,
              worked: r.worked ?? 0,
              paid: r.paid ?? 0,
              unpaid: r.unpaid ?? 0,
            },
            text: {
              person: (
                <button className="h-link" onClick={() => show({ type: "calendar", employee: r.id })}>
                  {r.name}
                </button>
              ),
              status: (
                <Badge text={p?.confirmed.includes(r.id) ? "Đã xác nhận" : p ? "Chờ xác nhận" : "Chưa gửi"} />
              ),
            },
          }))}
        />
      )}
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
    lock: "Chốt kỳ công",
    send: "Gửi xác nhận bảng công",
  }[action];
  return (
    <Drawer
      title={title}
      submit="Xác nhận"
      onSubmit={async (form) => {
        const after = await save(
          { action, month, deadline: action === "send" ? String(form.get("deadline") || "") : undefined },
          "Đã thực hiện · " + title,
        );
        if (after && action === "export")
          download("Bang-cong-" + month, [
            ["Kỳ", month, "Người xuất", me.id, "Số dòng", String(rows.length)],
            projectColumns(db.templates?.sheet ?? defaultTemplates().sheet, sheetLabels),
            ...rows.map((r) => projectColumns(db.templates?.sheet ?? defaultTemplates().sheet, sheetLine(r))),
            ["Hệ số ban ngày ngoài khung riêng (%)", ...p.factors.map(String)],
            ...(overtimeLines(rows).length ? [overtimeHeads, ...overtimeLines(rows)] : []),
          ]);
      }}
    >
      <p>
        {month.split("-").reverse().join("/")} · {rows.length} người · Toàn kỳ, không áp dụng bộ lọc hiển thị.
      </p>
      {action === "lock" && (
        <p className="h-warn">
          Sau khi chốt sẽ không thể sửa kỳ. Nhân sự xuất riêng tệp đối chiếu cho Kế toán.
        </p>
      )}
      {action === "send" && (
        <label>
          Hạn xác nhận (nếu có)
          <input type="date" name="deadline" min={today} />
        </label>
      )}
      {action === "send" && (
        <p>
          Chỉ gửi khi kỳ đã kết thúc, đủ mốc và đã xử lý các đơn. Đổi người dùng mẫu để từng người xác nhận.
        </p>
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
