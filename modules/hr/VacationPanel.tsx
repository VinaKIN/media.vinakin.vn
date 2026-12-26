import { useState } from "react";
import { type Book, type Employee } from "./types";
import { Panel, Grid, useHr, field, uid, num } from "./ui";
import { invitedPlan, mayReviewPlan, plannedCount, plannedDays, reminderDue } from "./logic/vacations";
import { dateAt, endMonth, range, scheduleOn, stamp, vietnam, weekDay } from "./logic/schedule";
import { annualAccount } from "./logic/ledger";
import { yearMonths } from "./logic/annual";
type Round = NonNullable<Book["leaveRounds"]>[number];
export function VacationPanel() {
  const { db, today, me, role, busy, save, selected, filter, show, time } = useHr();
  const year = +today.slice(0, 4),
    now = vietnam(time);
  const rounds = (db.leaveRounds ?? []).filter(
    (r) =>
      r.by === me.id ||
      role === "hr" ||
      invitedPlan(r, me) ||
      selected.some((p) => invitedPlan(r, p) && mayReviewPlan(db, me.id, p)),
  );
  const actual = selected.flatMap((p) =>
    plannedDays(db, p, filter.from || today, filter.to || "9999-12-31").map((x) => ({ ...x, p })),
  );
  return (
    <>
      {["hr", "director", "manager"].includes(role) && (
        <Panel title="Đợt đăng ký nghỉ phép">
          <details className="h-pad" open={!rounds.length || undefined}>
            <summary>Tạo đợt</summary>
            <form
              className="h-fields"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                void save(
                  {
                    action: "newPlan",
                    id: uid(),
                    unit: field(d, "unit"),
                    title: field(d, "title"),
                    year: +field(d, "year"),
                    capacity: +field(d, "capacity"),
                    deadline: field(d, "deadline"),
                  },
                  "Đã mở đăng ký.",
                );
              }}
            >
              <label>
                Đơn vị
                <select name="unit" required>
                  {[...new Set(selected.map((p) => p.unit ?? p.org))].map((k) => (
                    <option key={k} value={k}>
                      {db.units?.find((x) => x.id === k)?.name ?? k}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Chức danh
                <input name="title" placeholder="Tất cả chức danh" />
              </label>
              <label>
                Năm
                <select name="year">
                  <option>{year}</option>
                  <option>{year + 1}</option>
                </select>
              </label>
              <label>
                Hạn đăng ký
                <input
                  type="datetime-local"
                  name="deadline"
                  required
                  defaultValue={dateAt(today, 2) + "T17:00"}
                />
              </label>
              <label>
                Tối đa người nghỉ mỗi ngày
                <input type="number" name="capacity" required min={1} />
              </label>
              <button className="h-main" disabled={busy}>
                Mở đợt
              </button>
            </form>
          </details>
        </Panel>
      )}
      {rounds.map((r) => {
        const open = r.state === "open" && now < r.deadline;
        const people = selected.filter(
          (p) => invitedPlan(r, p) && (p.id === me.id || mayReviewPlan(db, me.id, p) || role === "hr"),
        );
        return (
          <Panel
            key={r.id}
            title={
              r.unit +
              " · " +
              r.year +
              " · " +
              (open ? "Đang mở" : r.state === "approved" ? "Đã duyệt" : "Đã đóng")
            }
            action={
              r.state === "open" && (me.id === r.by || role === "hr") ? (
                <button
                  disabled={busy}
                  onClick={() =>
                    save({ action: "managePlan", id: r.id, op: "close" }, "Đã đóng nhận đăng ký.")
                  }
                >
                  Đóng đợt
                </button>
              ) : undefined
            }
          >
            <div className="h-pad">
              Hạn {stamp(r.deadline.slice(0, 10))} · {r.deadline.slice(11)} · Tối đa {r.capacity} người mỗi
              ngày. Đăng ký giữ lịch dự kiến, chưa trừ phép.
              {people.map((p) => (
                <PickDays key={p.id + db.rev} p={p} r={r} open={open} />
              ))}
            </div>
          </Panel>
        );
      })}
      <Panel title={"Kế hoạch và đơn nghỉ đã duyệt · " + actual.length + " ngày nhân viên"}>
        <Grid
          heads={["Nhân viên", "Ngày", "Đối chiếu", "Thao tác"]}
          rows={actual.map(({ p, day, planned, actual }) => [
            p.name,
            stamp(day),
            actual ? (planned ? "Đúng kế hoạch" : "Ngoài kế hoạch") : day < today ? "Chưa nghỉ" : "Dự kiến",
            p.id === me.id && !actual && day >= today ? (
              <button key={day} onClick={() => show({ type: "form", kind: "NGHI_PHEP", day })}>
                {reminderDue(db, p, day, today) ? "Đến hạn · " : ""}Tạo đơn
              </button>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>
    </>
  );
}
function PickDays({ p, r, open }: { p: Employee; r: Round; open: boolean }) {
  const { db, me, save, today, busy } = useHr(),
    saved = r.rows.find((x) => x.employee === p.id);
  const [days, toggle] = useState(saved?.days ?? []),
    [month, setMonth] = useState(r.year === +today.slice(0, 4) ? today.slice(0, 7) : r.year + "-01");
  const reviewer = mayReviewPlan(db, me.id, p);
  const can = !saved?.approvedBy && r.state !== "approved" && (reviewer || (p.id === me.id && open));
  const dirty = days.join() !== (saved?.days ?? []).join();
  return (
    <details className="vk-leave-round">
      <summary>
        {p.name} · {saved?.approvedBy ? "Đã duyệt" : saved ? "Chờ duyệt" : "Chưa đăng ký"} ·{" "}
        {saved?.days.map(stamp).join(", ")}
      </summary>
      {can && (
        <>
          <div className="h-wrap">
            <select aria-label="Tháng đăng ký" value={month} onChange={(e) => setMonth(e.target.value)}>
              {yearMonths(r.year).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            Phép còn · {num(annualAccount(db, p, today).remaining)} ngày
          </div>
          <div className="vk-month-pick">
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((x) => (
              <b key={x}>{x}</b>
            ))}
            {range(month + "-01", endMonth(month)).map((d, i) => {
              const selected = days.includes(d),
                full = plannedCount(db, r, d, p.id) >= r.capacity;
              return (
                <button
                  key={d}
                  style={i === 0 ? { gridColumn: ((weekDay(d) + 6) % 7) + 1 } : undefined}
                  aria-pressed={selected}
                  aria-label={stamp(d) + (full ? " · Đã đủ người nghỉ" : "")}
                  disabled={!selected && (d < today || full || !scheduleOn(db, p, d).scheduled)}
                  onClick={() => toggle(selected ? days.filter((x) => x !== d) : [...days, d].sort())}
                >
                  {+d.slice(8)}
                  {full ? " •" : ""}
                </button>
              );
            })}
          </div>
          <small>• Đã đủ người nghỉ. Đã chọn {days.length} ngày.</small>
          <div className="h-wrap">
            <button
              disabled={busy || !days.length || !dirty}
              onClick={() =>
                save({ action: "pickPlan", id: r.id, employee: p.id, days }, "Đã lưu ngày dự kiến.")
              }
            >
              Lưu ngày dự kiến
            </button>
            {reviewer && saved && !open && (
              <button
                className="h-main"
                disabled={busy || dirty}
                onClick={() =>
                  save(
                    { action: "managePlan", id: r.id, op: "approve", employee: p.id },
                    "Đã duyệt kế hoạch. Chưa trừ phép.",
                  )
                }
              >
                Duyệt kế hoạch
              </button>
            )}
          </div>
        </>
      )}
    </details>
  );
}
