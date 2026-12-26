import { useState } from "react";
import { type Round } from "./types";
import { canSign, range, stamp, dateAt } from "./logic/calendar";
import { canRun, currentChoices, invited, statusOf } from "./logic/rounds";
import { mayPlan } from "./logic/roster";
import { Badge, field, Grid, Panel, uid, useHr } from "./ui";
export function RoundPanel() {
  const { me, role, db, today, time, save, busy } = useHr();
  const [create, toggle] = useState(false);
  const can = mayPlan(db, me.id, today) || role === "manager";
  const rows =
    db.rounds?.filter(
      (r) => canRun(db, me.id, r, today) || (!["draft", "cancelled"].includes(r.state) && invited(db, me, r)),
    ) ?? [];
  return (
    <Panel
      title={"Đợt đăng ký ca · " + rows.length}
      action={
        can && (
          <button className="h-main" onClick={() => toggle(!create)}>
            {create ? "Đóng" : "Tạo đợt"}
          </button>
        )
      }
    >
      <div className="h-pad h-stack">
        {create && (
          <form
            className="vk-options h-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const get = (k: string) => field(data, k);
              const next = await save(
                {
                  action: "newRound",
                  round: {
                    version: 1,
                    id: uid(),
                    name: get("name"),
                    by: me.id,
                    unit: get("unit"),
                    from: get("from"),
                    to: get("to"),
                    deadline: get("deadline"),
                    minimum: Number(get("minimum")),
                    capacity: Number(get("capacity")),
                    shifts: data.getAll("shift").map(String),
                    state: "draft",
                    requests: [],
                    reminded: [],
                  },
                },
                "Đã tạo đợt nháp.",
                true,
              );
              if (next) toggle(false);
            }}
          >
            <div className="hr-fields">
              <label>
                Tên đợt *
                <input
                  name="name"
                  required
                  maxLength={80}
                  defaultValue={"Đăng ký ca " + stamp(dateAt(today, 1))}
                />
              </label>
              <label>
                Đơn vị *
                <select name="unit" required>
                  {db.units?.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Từ ngày *
                <input type="date" name="from" min={today} required defaultValue={dateAt(today, 1)} />
              </label>
              <label>
                Đến ngày *<input type="date" name="to" min={today} required defaultValue={dateAt(today, 7)} />
              </label>
              <label>
                Hạn đăng ký *
                <input type="datetime-local" name="deadline" required defaultValue={today + "T23:59"} />
              </label>
              <label>
                Tối thiểu mỗi ca
                <input name="minimum" type="number" min={0} defaultValue={1} required />
              </label>
              <label>
                Tối đa mỗi ca *<input name="capacity" type="number" min={1} required />
              </label>
            </div>
            <div className="h-wrap">
              {db.shifts.map((s) => (
                <label className="h-check" key={s.id}>
                  <input type="checkbox" name="shift" value={s.id} />
                  {s.name}
                </label>
              ))}
            </div>
            <button disabled={busy}>Tạo bản nháp</button>
          </form>
        )}
        {!rows.length && <small>Chưa có đợt phù hợp. Có thể gửi đơn đăng ký ca lẻ bên dưới.</small>}
        {rows.map((r) => (
          <RoundDetails key={r.id} r={r} status={statusOf(db, r, time)} />
        ))}
      </div>
    </Panel>
  );
}
function RoundDetails({ r, status }: { r: Round; status: string }) {
  const { db, time, today, me, save, busy, staff } = useHr();
  const admin = canRun(db, me.id, r, today),
    eligible = invited(db, me, r),
    active = currentChoices(db, r),
    mine = active.filter((f) => f.employee === me.id);
  const [selection, set] = useState<Record<string, string>>({}),
    [ids, select] = useState<string[]>([]);
  const days = range(r.from, r.to),
    picks = days
      .map((day) => ({ day, shift: selection[day] ?? mine.find((f) => f.from === day)?.shift ?? "" }))
      .filter((x) => x.shift);
  const pending = active.filter(
    (f) => staff.some((p) => p.id === f.employee) && canSign(f, me.id, time, db.cover),
  );
  const open = status === "Đang mở";
  const missing = admin
    ? staff.filter((p) => invited(db, p, r) && !active.some((x) => x.employee === p.id))
    : [];
  const left = (d: string, id: string) =>
    r.capacity - active.filter((x) => x.from === d && x.shift === id).length;
  const act = (op: "open" | "close" | "cancel" | "remind" | "approve", ids?: string[]) =>
    save({ action: "changeRound", op, id: r.id, ids }, "Đã cập nhật đợt đăng ký.", true);
  return (
    <details className="vk-options">
      <summary>
        {r.name} · {status} · {stamp(r.from)} – {stamp(r.to)}
      </summary>
      <div className="h-stack">
        <small>
          Hạn đăng ký {stamp(r.deadline)} lúc {r.deadline.slice(11)} · Giờ Việt Nam · Mỗi ngày một ca chính.
          Làm thêm dùng đơn riêng.
        </small>
        {admin && (
          <div className="h-wrap">
            {status === "Nháp" && (
              <button disabled={busy} onClick={() => act("open")}>
                Mở đợt
              </button>
            )}
            {open && (
              <>
                <button disabled={busy} onClick={() => act("close")}>
                  Đóng nhận đăng ký
                </button>
                <button disabled={busy || !missing.length} onClick={() => act("remind")}>
                  Nhắc {missing.length} người
                </button>
              </>
            )}
            {!active.length && r.state !== "cancelled" && (
              <button disabled={busy} onClick={() => act("cancel")}>
                Hủy đợt trống
              </button>
            )}
          </div>
        )}
        {eligible && r.reminded.includes(me.id) && open && !mine.length && (
          <p className="h-warn">Quản lý đang nhắc bạn chọn ca.</p>
        )}
        <Grid
          heads={["Ngày", ...r.shifts, ...(eligible ? ["Ca của tôi"] : [])]}
          rows={days.map((d) => [
            stamp(d),
            ...r.shifts.map((id) => (
              <Badge
                key={id}
                text={
                  "Còn " +
                  left(d, id) +
                  "/" +
                  r.capacity +
                  (admin && r.capacity - left(d, id) < r.minimum ? " · Thiếu người" : "")
                }
              />
            )),
            ...(eligible
              ? [
                  <select
                    disabled={!open || busy}
                    key={d}
                    aria-label={"Ca ngày " + stamp(d)}
                    value={picks.find((x) => x.day === d)?.shift ?? ""}
                    onChange={(e) => set({ ...selection, [d]: e.target.value })}
                  >
                    <option value="">Không chọn</option>
                    {r.shifts.map((s) => (
                      <option
                        key={s}
                        value={s}
                        disabled={!left(d, s) && !mine.some((f) => f.from === d && f.shift === s)}
                      >
                        {s}
                      </option>
                    ))}
                  </select>,
                ]
              : []),
          ])}
        />
        {eligible && open && (
          <button
            className="h-main"
            disabled={busy || !Object.keys(selection).length}
            onClick={async () => {
              if (
                await save(
                  { action: "chooseRound", id: r.id, selections: picks },
                  "Đã ghi lựa chọn, chờ duyệt.",
                  true,
                )
              )
                set({});
            }}
          >
            Lưu lựa chọn · {picks.length} ngày
          </button>
        )}
        {admin && !!missing.length && <small>Chưa đăng ký · {missing.map((x) => x.name).join(", ")}</small>}
        {pending.length > 0 && status === "Đã đóng" && (
          <>
            <b>Đăng ký chờ tôi duyệt</b>
            {pending.map((f) => (
              <label key={f.id} className="h-check">
                <input
                  type="checkbox"
                  checked={ids.includes(f.id)}
                  onChange={(e) => select(e.target.checked ? [...ids, f.id] : ids.filter((x) => x !== f.id))}
                />
                {staff.find((x) => x.id === f.employee)?.name} · {stamp(f.from)} · {f.shift}
              </label>
            ))}
            <div className="h-wrap">
              <button onClick={() => select(pending.map((f) => f.id))}>Chọn tất cả</button>
              <button
                disabled={busy || !ids.length}
                onClick={async () => {
                  if (await act("approve", ids)) select([]);
                }}
              >
                Duyệt {ids.length} lượt
              </button>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
