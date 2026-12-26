import { useState } from "react";
import { type Command, type Roster } from "./types";
import { dateAt, stamp, range, scheduleOn, weekDay, endMonth, period } from "./logic/calendar";
import { mayPlan, planPreview } from "./logic/roster";
import { useHr, Grid, Drawer, field, uid, num, Person, ShiftSelect } from "./ui";
import { supervises } from "./logic/punch-proof";
import { standardFor } from "./logic/rules";
type Action = Extract<Command, { action: "calendar" | "roster" | "stopRoster" }>;
const ops = { lock: "Khóa lịch", unlock: "Mở khóa lịch", copy: "Sao chép", remove: "Xóa gán tay" };
const sources = {
  manual: "Gán tay",
  roster: "Phân ca",
  exchange: "Đổi ca",
  registration: "Đăng ký",
  default: "Mặc định",
};
export function RosterTools() {
  const { db, staff, filter, me, today, show, role } = useHr();
  const hr = mayPlan(db, me.id, today);
  const [state, set] = useState("");
  const status = (r: Roster) =>
    r.stop && r.stop <= today
      ? "Đã dừng"
      : r.to < today
        ? "Hết hạn"
        : r.from > today
          ? "Chưa bắt đầu"
          : "Còn hạn";
  const rows = (db.rosters ?? []).filter(
    (r) =>
      (!state || state === status(r)) &&
      (!filter.shift || filter.shift === r.shift || r.rotation?.includes(filter.shift)) &&
      (!filter.org ||
        r.units.includes(filter.org) ||
        staff.some((p) => p.org === filter.org && r.employees.includes(p.id))),
  );
  if (!hr && role !== "manager") return null;
  return (
    <div className="h-pad h-stack">
      <div className="h-wrap">
        {hr && (
          <button className="h-main" onClick={() => show({ type: "assignment", tab: 1 })}>
            Lập bảng phân ca
          </button>
        )}
        <button onClick={() => show({ type: "assignment", tab: 2 })}>
          {hr ? "Khóa, mở hoặc sao chép lịch" : "Sao chép hoặc xóa gán tay"}
        </button>
      </div>
      {hr && (
        <details className="vk-options" open={!!rows.length || !!state}>
          <summary>Bảng phân ca · {rows.length}</summary>
          <select aria-label="Trạng thái bảng phân ca" value={state} onChange={(e) => set(e.target.value)}>
            <option value="">Mọi trạng thái</option>
            {["Chưa bắt đầu", "Còn hạn", "Hết hạn", "Đã dừng"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <Grid
            heads={["Bảng", "Ca", "Áp dụng", "Đơn vị", "Số người", "Trạng thái", "Thao tác"]}
            rows={rows.map((r) => [
              r.name,
              r.rotation?.join(" → ") || r.shift,
              stamp(r.from) +
                " – " +
                (r.stop ? "dừng " + stamp(r.stop) : r.to === "9999-12-31" ? "Không hạn" : stamp(r.to)),
              r.units.join(", ") || "Cá nhân",
              staff.filter(
                (p) =>
                  (r.employees.includes(p.id) || r.units.includes(p.unit ?? p.org)) &&
                  !r.except?.includes(p.id),
              ).length,
              status(r),
              <div key={r.id} className="h-wrap">
                <button onClick={() => show({ type: "assignment", tab: 1, id: r.id })}>Nhân bản</button>
                {!r.stop && r.to >= today && (
                  <button onClick={() => show({ type: "assignment", tab: 3, id: r.id })}>Dừng bảng</button>
                )}
              </div>,
            ])}
          />
        </details>
      )}
      {hr && !!db.scheduleEvents?.length && (
        <details className="vk-options">
          <summary>Lịch sử phân ca</summary>
          <Grid
            heads={["Ngày", "Người", "Thao tác", "Từ ngày", "Đến ngày", "Số ô", "Lý do"]}
            rows={[...db.scheduleEvents]
              .reverse()
              .map((r) => [
                stamp(r.at),
                r.by,
                ops[r.op as keyof typeof ops] ?? (r.op === "stop" ? "Dừng bảng" : "Lập bảng"),
                stamp(r.from),
                r.to === "9999-12-31" ? "Không hạn" : stamp(r.to),
                r.count,
                r.reason,
              ])}
          />
        </details>
      )}
    </div>
  );
}
export function PlanDialog() {
  const { db, staff, selected, me, today, from, overlay, save, time } = useHr();
  const hr = mayPlan(db, me.id, today),
    mode = overlay?.tab,
    old = db.rosters?.find((r) => r.id === overlay?.id);
  const [id] = useState(uid);
  const [op, pick] = useState<keyof typeof ops>(hr ? "lock" : "copy");
  const [cycle, style] = useState<NonNullable<Roster["cycle"]>>(old?.cycle ?? "week");
  const [selection, choose] = useState(old?.units.length ? "unit" : "people");
  const [problem, fail] = useState("");
  const [proposed, review] = useState<{ cmd: Action; result: ReturnType<typeof planPreview>; rev: number }>();
  const start = mode === 3 && old && old.from > today ? old.from : from > today ? from : today;
  const team = staff.filter((p) => hr || supervises(me.id, p));
  const check = (data: FormData) => {
    try {
      if (proposed && proposed.rev === db.rev) return void save(proposed.cmd, "Đã cập nhật lịch ca.");
      const val = (k: string) => field(data, k),
        list = (k: string) => data.getAll(k).map(String);
      const from = val("from"),
        to = val("to"),
        reason = val("reason");
      const cmd: Action =
        mode === 1
          ? {
              action: "roster",
              row: {
                id,
                name: val("name"),
                from,
                to: to || "9999-12-31",
                shift: val("shift"),
                cycle,
                interval: Number(val("interval")),
                rotation:
                  cycle === "rotate"
                    ? [val("shift"), val("second"), val("third")].filter(Boolean)
                    : undefined,
                weekdays: list("day").map(Number),
                employees: list("people"),
                units: list("units"),
                except: list("except"),
                skipRest: data.has("rest"),
                skipHoliday: data.has("holiday"),
                overwrite: data.has("replace"),
              },
            }
          : mode === 3
            ? { action: "stopRoster", id: old!.id, from, reason }
            : { action: "calendar", op, from, to, people: list("people"), reason, source: val("source") };
      review({ cmd, result: planPreview(db, cmd, me.id, time), rev: db.rev });
      fail("");
    } catch (e) {
      review(undefined);
      fail(e instanceof Error && e.name === "Error" ? e.message : "Kiểm tra tên, đối tượng và ngày áp dụng.");
    }
  };
  const r = proposed?.result;
  return (
    <Drawer
      wide
      title={mode === 1 ? "Lập bảng phân ca" : mode === 3 ? "Dừng bảng · " + old?.name : "Thao tác lịch ca"}
      submit={r ? "Xác nhận · " + r.count + " ô" : "Kiểm tra lịch"}
      onSubmit={check}
    >
      <div
        className="h-stack"
        onChange={() => {
          review(undefined);
          fail("");
        }}
      >
        {mode === 1 && (
          <label>
            Tên bảng *
            <input name="name" maxLength={90} defaultValue={old ? old.name + " (bản sao)" : ""} required />
          </label>
        )}
        {mode === 2 && (
          <label>
            Thao tác
            <select value={op} onChange={(e) => pick(e.target.value as keyof typeof ops)}>
              {Object.entries(ops)
                .filter(([k]) => hr || k === "copy" || k === "remove")
                .map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
            </select>
          </label>
        )}
        <div className="hr-fields">
          {mode === 2 && op === "copy" && (
            <label>
              Ngày đầu nguồn *<input type="date" name="source" defaultValue={dateAt(start, -7)} required />
            </label>
          )}
          <label>
            {mode === 3 ? "Ngày dừng *" : "Từ ngày *"}
            <input type="date" name="from" min={today} defaultValue={start} required />
          </label>
          {mode !== 3 && (
            <label>
              Đến ngày {mode === 1 ? "(trống để lặp liên tục)" : "*"}
              <input
                type="date"
                name="to"
                min={today}
                defaultValue={dateAt(start, 6)}
                required={mode === 2}
              />
            </label>
          )}
        </div>
        {mode === 1 ? (
          <>
            <div className="hr-fields">
              <label>
                Ca đầu *<ShiftSelect value={old?.shift} />
              </label>
              <label>
                Kiểu lặp
                <select value={cycle} onChange={(e) => style(e.target.value as typeof cycle)}>
                  <option value="day">Theo ngày</option>
                  <option value="week">Theo tuần</option>
                  <option value="month">Theo tháng</option>
                  <option value="rotate">Xoay ca</option>
                </select>
              </label>
              <label>
                {cycle === "rotate" ? "Số ngày mỗi ca" : "Mỗi N chu kỳ"}
                <input
                  required
                  name="interval"
                  type="number"
                  min={1}
                  max={366}
                  defaultValue={old?.interval ?? 1}
                />
              </label>
              {cycle === "rotate" &&
                ["second", "third"].map((k, i) => (
                  <label key={k}>
                    Ca thứ {i + 2}
                    <select name={k} defaultValue={old?.rotation?.[i + 1]} required={!i}>
                      {!!i && <option value="">Bỏ qua</option>}
                      {db.shifts.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
            </div>
            <div className="h-wrap">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label key={d} className="h-check">
                  <input
                    name="day"
                    type="checkbox"
                    value={d}
                    defaultChecked={old ? old.weekdays.includes(d) : d !== 0}
                  />
                  {d ? "T" + (d + 1) : "CN"}
                </label>
              ))}
            </div>
            <label className="h-check">
              <input name="holiday" type="checkbox" defaultChecked={old?.skipHoliday ?? true} />
              Bỏ qua ngày lễ
            </label>
            <label className="h-check">
              <input name="rest" type="checkbox" defaultChecked={old?.skipRest ?? true} />
              Bỏ qua ngày nghỉ tuần
            </label>
            <label className="h-check">
              <input name="replace" type="checkbox" />
              Ghi đè lịch đã phân khi chưa có mốc, đơn hoặc khóa
            </label>
            <label>
              Áp dụng cho
              <select value={selection} onChange={(e) => choose(e.target.value)}>
                <option value="people">Từng người</option>
                <option value="unit">Đơn vị</option>
              </select>
            </label>
            {selection === "unit" && (
              <>
                <small>Người mới tự nhận lịch từ ngày vào đơn vị.</small>
                <div className="h-wrap">
                  {db.units?.map((u) => (
                    <label key={u.id} className="h-check">
                      <input
                        type="checkbox"
                        name="units"
                        value={u.id}
                        defaultChecked={old?.units.includes(u.id)}
                      />
                      {u.name}
                    </label>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <label>
            Lý do *<input name="reason" maxLength={150} required />
          </label>
        )}
        {mode !== 3 && (
          <>
            <b>{selection === "unit" ? "Loại trừ" : "Chọn nhân viên"}</b>
            <div className="hr-fields" key={selection}>
              {team.map((p) => (
                <label key={p.id} className="h-check">
                  <input
                    type="checkbox"
                    name={selection === "unit" ? "except" : "people"}
                    value={p.id}
                    defaultChecked={
                      selection === "unit"
                        ? old?.except?.includes(p.id)
                        : (old?.employees.includes(p.id) ??
                          (selected.length === 1 && selected[0].id === p.id))
                    }
                  />
                  {p.name}
                </label>
              ))}
            </div>
          </>
        )}
      </div>
      {problem && (
        <div role="alert" className="h-warn">
          {problem}
        </div>
      )}
      {r && (
        <div className="h-stack">
          <b>
            {r.people.size} người · {r.count} ô thay đổi
          </b>
          {[...r.skips].map(([s, n]) => (
            <small key={s}>
              {s} · bỏ qua {n}
            </small>
          ))}
          {[...r.warnings].map((s) => (
            <small key={s} className="h-warn">
              {s}
            </small>
          ))}
          <Grid heads={["Ngày", "Số người"]} rows={[...r.days].sort().map(([d, n]) => [stamp(d), n])} />
        </div>
      )}
    </Drawer>
  );
}

export function WeekGrid({ start }: { start: string }) {
  const { selected, from, to, today, db, filter, go, show } = useHr();
  const [mode, change] = useState("week"),
    [view, choose] = useState("Nhân viên"),
    [cell, pick] = useState("");
  const days =
    mode === "month"
      ? range(period(from) + "-01", endMonth(period(from)))
      : mode === "custom"
        ? range(from, to)
        : range(start, dateAt(start, 6));
  const rows = selected
    .map((p) => ({ p, plans: days.map((d) => scheduleOn(db, p, d)) }))
    .filter((r) => !filter.shift || r.plans.some((s) => s.shift.id === filter.shift));
  const group = (p: (typeof rows)[number], i: number) =>
    view === "Ca" ? p.plans[i].shift.id : (p.p.unit ?? p.p.org);
  const groups = [...new Set(rows.flatMap((p) => days.map((_, i) => group(p, i))))];
  const heads = days.map((d) => (weekDay(d) ? "T" + (weekDay(d) + 1) : "CN") + " · " + stamp(d).slice(0, 5));
  const visible = (k: string, i: number) => rows.filter((p) => group(p, i) === k && p.plans[i].scheduled);
  const line = (r: (typeof rows)[number], i: number) => {
    const d = days[i],
      plan = r.plans[i],
      s = plan.shift;
    const f = db.forms.find(
      (x) => x.employee === r.p.id && x.status === "Đã duyệt" && x.from <= d && d <= x.to,
    );
    return (
      <button
        key={d}
        className="h-link"
        style={{ borderInlineStart: "3px solid " + (s.color || "var(--h-blue)") }}
        onClick={() => show({ type: "day", employee: r.p.id, day: d })}
      >
        {plan.dayType === "holiday"
          ? "Lễ"
          : !plan.scheduled
            ? "Nghỉ"
            : s.id + " · " + s.start + "–" + (plan.short ? s.sat : s.end)}
        <br />
        <small>
          {sources[plan.source]}
          {plan.locked ? " · Khóa" : ""}
          {f ? " · Có đơn" : ""}
        </small>
      </button>
    );
  };
  return (
    <>
      <div className="h-pad h-wrap">
        <button onClick={() => go("roster", { ...filter, from: today, to: today })}>Hôm nay</button>
        <select
          aria-label="Khoảng lịch"
          value={mode}
          onChange={(e) => {
            change(e.target.value);
            pick("");
          }}
        >
          <option value="week">Tuần</option>
          <option value="month">Tháng</option>
          <option value="custom">Theo bộ lọc ngày</option>
        </select>
        <select
          aria-label="Nhóm lịch"
          value={view}
          onChange={(e) => {
            choose(e.target.value);
            pick("");
          }}
        >
          {["Nhân viên", "Đơn vị", "Ca"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {view === "Nhân viên" ? (
        <>
          <div className="vk-roster-grid">
            <Grid
              heads={["Nhân viên", ...heads, "Theo lịch"]}
              rows={rows.map((r) => {
                const n = r.plans.reduce((a, x) => a + x.scheduled, 0),
                  standard =
                    mode === "month"
                      ? standardFor(
                          db,
                          r.p,
                          days.at(-1)!,
                          r.plans.reduce((a, x) => a + x.standardDay, 0),
                        )
                      : null;
                return [
                  <Person p={r.p} key={r.p.id} />,
                  ...days.map((_, i) => line(r, i)),
                  num(n) +
                    (standard === null
                      ? ""
                      : " / " + num(standard) + (n < standard ? " · Thiếu" : n > standard ? " · Vượt" : "")),
                ];
              })}
            />
          </div>
          <div className="vk-roster-mobile">
            <Grid
              heads={["Ngày", "Nhân viên", "Ca"]}
              rows={days.flatMap((d, i) =>
                rows.map((r) => [stamp(d), <Person p={r.p} key={r.p.id} />, line(r, i)]),
              )}
            />
          </div>
        </>
      ) : (
        <>
          <Grid
            heads={[view, ...heads]}
            rows={groups.map((k) => [
              k,
              ...days.map((d, i) => (
                <button className="h-link" key={d} onClick={() => pick(k + "/" + d)}>
                  {visible(k, i).length}
                </button>
              )),
            ])}
          />
          {cell && (
            <div className="h-pad h-wrap">
              {days.flatMap((d, i) =>
                groups.flatMap((k) =>
                  cell === k + "/" + d ? visible(k, i).map((r) => <Person p={r.p} key={r.p.id} />) : [],
                ),
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
