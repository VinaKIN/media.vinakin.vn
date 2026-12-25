import { ChevronRight, Plus, Settings2 } from "lucide-react";
import { organs, roles, PolicySchema, type Org, type Schedule } from "./types";
import { available, stamp, vietnam, type Day } from "./logic/calendar";
import { actionNames } from "./storage";
import { field, useHr, Panel, Grid, Person, Badge, Drawer, uid, num, Avatar } from "./ui";
export const reports = [
  "Chưa chấm công",
  "Đi muộn hoặc về sớm",
  "Ngày nghỉ",
  "Vắng dài ngày không đơn",
  "Theo phòng ban",
];
export function longAbsence(rows: Day[], limit: number) {
  let n = 0;
  const marked: Day[] = [];
  for (const r of rows) {
    if (!r.scheduled) continue;
    if (
      r.missing &&
      !r.items.length &&
      !r.forms.some((f) => f.status === "Đã duyệt" || f.status === "Chờ duyệt")
    ) {
      n++;
      if (n >= limit) marked.push(r);
    } else n = 0;
  }
  return marked;
}
export function Reports() {
  const { page, db, hr, role, rows, selected, show, save, filter, filterBy, go } = useHr();
  const report = reports.includes(filter.status) ? filter.status : reports[4],
    i = reports.indexOf(report);
  const groups = (Object.keys(organs) as Org[])
    .map((k) => ({ k, items: rows.filter((r) => r.p.org === k) }))
    .filter((g) => g.items.length);
  const matched =
    i === 3
      ? selected.flatMap((p) =>
          longAbsence(
            rows.filter((r) => r.p.id === p.id),
            db.policy.longAbsence,
          ),
        )
      : rows.filter((r) =>
          i === 0 ? !r.items.length && r.scheduled > r.leave : i === 1 ? r.late || r.early : r.leave,
        );
  if (page === "schedule")
    return (
      <Panel
        title="Lịch gửi định kỳ"
        action={
          (hr || role === "director") && (
            <button className="h-main" onClick={() => show({ type: "schedule" })}>
              <Plus size={16} />
              Tạo lịch
            </button>
          )
        }
      >
        <div className="h-pad">
          <p className="h-note">Lịch chỉ lưu tại bản xem thử. Chưa gửi báo cáo ra ngoài.</p>
        </div>
        <Grid
          heads={["Báo cáo", "Tần suất", "Giờ", "Người nhận", "Lịch mẫu"]}
          rows={db.schedules.map((r) => [
            r.report,
            r.frequency,
            r.time,
            roles[r.recipient],
            <button
              key={r.id}
              onClick={() => void save({ action: "schedule", schedule: { ...r, active: !r.active } })}
            >
              {r.active ? "Tạm dừng" : "Tiếp tục"}
            </button>,
          ])}
        />
      </Panel>
    );
  return (
    <Panel
      title={report}
      action={
        <select aria-label="Báo cáo" value={report} onChange={(e) => filterBy({ status: e.target.value })}>
          {reports.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      }
    >
      {i === 4 ? (
        <Grid
          heads={["Đơn vị", "Nhân viên", "Công", "Lượt muộn/sớm", "Ngày nghỉ", "Thiếu mốc"]}
          rows={groups.map(({ k, items }) => [
            <button
              key={k}
              className="h-link"
              onClick={() => go("detail", { ...filter, org: k, status: "" })}
            >
              {organs[k]}
            </button>,
            new Set(items.map((x) => x.p.id)).size,
            num(items.reduce((n, r) => n + r.credit, 0)),
            items.filter((r) => r.late || r.early).length,
            num(items.reduce((n, r) => n + r.leave, 0)),
            items.filter((r) => r.missing).length,
          ])}
        />
      ) : (
        <>
          {i === 3 && (
            <p className="h-pad">Từ {db.policy.longAbsence} ngày làm việc liên tiếp trong khoảng đang xem.</p>
          )}
          <Grid
            heads={["Nhân viên", "Ngày", "Ca", "Muộn / Sớm", "Nghỉ", "Trạng thái"]}
            rows={matched.map((r) => [
              <Person key={r.p.id} p={r.p} />,
              stamp(r.d),
              r.shift.id,
              r.late + " / " + r.early,
              num(r.leave),
              <Badge
                key={r.d}
                text={r.status}
                action={() => show({ type: "day", employee: r.p.id, day: r.d })}
              />,
            ])}
          />
        </>
      )}
    </Panel>
  );
}
export function ScheduleForm() {
  const { save } = useHr();
  return (
    <Drawer
      title="Lập lịch báo cáo mẫu"
      onSubmit={(d) =>
        void save({
          action: "schedule",
          schedule: {
            id: uid(),
            report: field(d, "report"),
            frequency: field(d, "frequency") as Schedule["frequency"],
            time: field(d, "time"),
            recipient: field(d, "recipient") as Schedule["recipient"],
            active: true,
          },
        })
      }
    >
      <label>
        Báo cáo
        <select name="report">
          {reports.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        Tần suất
        <select name="frequency">
          <option>Hằng ngày</option>
          <option>Hằng tuần</option>
          <option>Hằng tháng</option>
        </select>
      </label>
      <label>
        Giờ gửi
        <input type="time" name="time" defaultValue="08:00" required />
      </label>
      <label>
        Người nhận
        <select name="recipient">
          <option value="hr">Nhân sự</option>
          <option value="director">Giám đốc</option>
        </select>
      </label>
      <p>Chỉ tạo lịch trong trình duyệt.</p>
    </Drawer>
  );
}
const fields = {
  tolerance: "Cho phép muộn/sớm (phút)",
  standard: "Công chuẩn tháng",
  annual: "Phép năm mẫu",
  accuracy: "Sai số GPS tối đa (m)",
  longAbsence: "Vắng dài ngày (ngày)",
  weekday: "Làm thêm ngày thường (%)",
  rest: "Ngày nghỉ (%)",
  holiday: "Ngày lễ (%)",
};
export function Settings() {
  const { db, page, selected, hr, role, show, save, me } = useHr();
  const policy = db.policy;
  if (page === "devices")
    return (
      <Panel title="Đăng ký một máy cho mỗi người">
        <Grid
          heads={["Hồ sơ", "Trạng thái", "Xử lý"]}
          rows={selected.map((p) => [
            <Person p={p} key={p.id} />,
            <Badge key={p.id} text={p.device} />,
            p.id === me.id ? (
              p.device === "Chưa đăng ký" ? (
                <button
                  key={p.id}
                  onClick={() => void save({ action: "device", employee: p.id, op: "register" })}
                >
                  Đăng ký máy mẫu
                </button>
              ) : (
                "Máy của tôi"
              )
            ) : (hr || role === "director") && p.device !== "Chưa đăng ký" ? (
              <button
                key={p.id}
                onClick={() =>
                  void save({
                    action: "device",
                    employee: p.id,
                    op: p.device === "Chờ duyệt" ? "approve" : "revoke",
                  })
                }
              >
                {p.device === "Chờ duyệt" ? "Duyệt máy" : "Thu hồi máy mẫu"}
              </button>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>
    );
  if (page === "audit")
    return (
      <Panel title={"Nhật ký chỉ thêm · " + db.log.length}>
        <Grid
          heads={["Giờ Việt Nam", "Người thao tác", "Hành động", "Đối tượng", "Mã đối chiếu"]}
          rows={db.log
            .slice()
            .reverse()
            .map((e) => [
              stamp(vietnam(e.created_at)) + " " + vietnam(e.created_at).slice(11),
              e.actor_id,
              actionNames[e.action as keyof typeof actionNames] ?? "Thay đổi",
              e.entity_id.slice(0, 12),
              e.payload_hash.slice(0, 12),
            ])}
        />
      </Panel>
    );
  return (
    <>
      <Panel
        title="Quy định chấm công mẫu"
        action={
          hr && (
            <button onClick={() => show({ type: "settings" })}>
              <Settings2 size={16} />
              Điều chỉnh
            </button>
          )
        }
      >
        <div className="h-settings">
          {Object.entries(fields).map(([k, v]) => (
            <div key={k}>
              <small>{v}</small>
              <b>{policy[k as keyof typeof fields]}</b>
            </div>
          ))}
          {Object.entries(policy.radius).map(([k, v]) => (
            <div key={k}>
              <small>{organs[k as Org]}</small>
              <b>{v} m</b>
            </div>
          ))}
          <div>
            <small>Ngày lễ</small>
            <b>{policy.holidays.map(stamp).join(", ") || "Chưa đặt"}</b>
          </div>
          <div>
            <small>Chấm ngoài khung giờ</small>
            <b>{policy.outside ? "Cho phép" : "Cần đối chiếu"}</b>
          </div>
          <div>
            <small>Làm từ xa</small>
            <b>{policy.remote ? "Đang bật" : "Đã tắt"}</b>
          </div>
        </div>
      </Panel>
      <Panel title="Vai trò và phạm vi">
        <Grid
          heads={["Vai trò", "Phạm vi bản thử"]}
          rows={[
            ["Nhân viên", "Công cá nhân, tạo đơn, xác nhận công"],
            ["Trưởng bộ phận", "Đội phụ trách và xác minh mốc"],
            ["Nhân sự", "Hồ sơ, phân ca, chốt và xuất công"],
            ["Kế toán", "Đối chiếu công tác và nhận bảng đã khóa"],
            ["Giám đốc", "Duyệt theo cấp và xuất công đã khóa"],
          ]}
        />
      </Panel>
    </>
  );
}
export function Config() {
  const { db, save, notice } = useHr();
  const p = db.policy;
  return (
    <Drawer
      title="Quy định mẫu"
      submit="Áp dụng cho kỳ mở"
      onSubmit={(d) => {
        const policy = PolicySchema.safeParse({
          ...Object.fromEntries(Object.keys(fields).map((k) => [k, +field(d, k)])),
          radius: Object.fromEntries(Object.keys(organs).map((k) => [k, +field(d, k)])),
          remote: d.has("remote"),
          outside: d.has("outside"),
          holidays: field(d, "holidays")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        });
        if (!policy.success) return notice("Kiểm tra số công chuẩn, thời gian, hệ số và ngày lễ.");
        void save({ action: "policy", policy: policy.data });
      }}
    >
      <div className="h-warn">
        Chỉ thay đổi cấu hình mẫu cho các kỳ đang mở. Các kỳ đã khóa giữ số liệu cũ.
      </div>
      <div className="h-fields">
        {Object.entries(fields).map(([k, v]) => (
          <label key={k}>
            {v}
            <input
              type="number"
              step={["annual", "standard"].includes(k) ? ".5" : "1"}
              min={k === "tolerance" || k === "annual" ? 0 : 1}
              name={k}
              required
              defaultValue={p[k as keyof typeof fields]}
            />
          </label>
        ))}
        {Object.keys(organs).map((k) => (
          <label key={k}>
            {organs[k as Org]} (m)
            <input type="number" required min={1} name={k} defaultValue={p.radius[k as Org]} />
          </label>
        ))}
      </div>
      <label>
        Ngày lễ mẫu, cách nhau bằng dấu phẩy
        <input name="holidays" placeholder="2026-01-01" defaultValue={p.holidays.join(", ")} />
      </label>
      <label className="h-check">
        <input type="checkbox" name="outside" defaultChecked={p.outside} />
        Cho chấm ngoài khung giờ
      </label>
      <label className="h-check">
        <input type="checkbox" name="remote" defaultChecked={p.remote} />
        Cho đăng ký làm từ xa
      </label>
    </Drawer>
  );
}
export function Profile() {
  const { db, me, role, go, show, save, today } = useHr();
  return (
    <div className="h-stack">
      <div className="h-box h-pad h-stack">
        <div className="h-wrap">
          <Avatar p={me} />
          <div>
            <h2>{me.name}</h2>
            <small>
              {me.id} · {roles[role]}
            </small>
          </div>
        </div>
        <p>
          {organs[me.org]} · {me.shift} · Còn {num(available(db, me))} ngày phép
        </p>
        <p>Máy mẫu · {me.device}</p>
        {me.device === "Chưa đăng ký" && (
          <button onClick={() => void save({ action: "device", op: "register", employee: me.id })}>
            Đăng ký máy
          </button>
        )}
        <button onClick={() => show({ type: "roles" })}>Chuyển người dùng thử</button>
        {role === "manager" && (
          <details>
            <summary>Ủy quyền khi vắng mặt</summary>
            <form
              className="h-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                void save(
                  { action: "cover", period: { from: field(d, "from"), to: field(d, "to") } },
                  "Đã lưu thời hạn ủy quyền.",
                );
              }}
            >
              <p>
                Giám đốc tiếp nhận các đơn một cấp thay trưởng bộ phận. Đơn cần hai cấp vẫn phải có hai người
                xác nhận.
              </p>
              {db.cover && (
                <b>
                  Đã đặt {stamp(db.cover.from)} – {stamp(db.cover.to)}
                </b>
              )}
              <label>
                Từ ngày
                <input required type="date" name="from" min={today} defaultValue={today} />
              </label>
              <label>
                Đến ngày
                <input required type="date" name="to" min={today} defaultValue={today} />
              </label>
              <button className="h-main" type="submit">
                Ủy quyền cho Giám đốc
              </button>
              {db.cover && (
                <button type="button" onClick={() => void save({ action: "cover" }, "Đã kết thúc ủy quyền.")}>
                  Kết thúc ủy quyền
                </button>
              )}
            </form>
          </details>
        )}
      </div>
      <div className="h-box">
        {[
          ["logs", "Lịch sử chấm công"],
          ["summary", "Xác nhận công tháng"],
          ["leaves", "Phép năm"],
          ["registration", "Đăng ký và đổi ca"],
        ].map(([k, t]) => (
          <button key={k} className="h-line" onClick={() => go(k as "logs")}>
            {t}
            <ChevronRight size={16} />
          </button>
        ))}
        <button className="h-line" onClick={() => show({ type: "alerts" })}>
          Thông báo
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
