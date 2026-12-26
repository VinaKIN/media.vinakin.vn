import { library, nextReport, reportPeriod } from "./logic/reporting";
import { vietnam } from "./logic/schedule";
import { ChevronRight, Plus } from "lucide-react";
import { kinds, organs, roles, type Kind, type Org, type Schedule } from "./types";
import { rulesOn, available, needsAttendance, present, stamp, type Day } from "./logic/calendar";
import { DeviceList, ChangeMachine, AuditTable } from "./OperationsPanel";
import { field, useHr, Panel, Grid, Person, Badge, Drawer, uid, num, Avatar } from "./ui";
export const reports = [
  "Chưa chấm công",
  "Đi muộn hoặc về sớm",
  "Ngày nghỉ",
  "Vắng dài ngày không đơn",
  "Theo phòng ban",
];
export function longAbsence(rows: Day[], limit: number | ((day: Day) => number)) {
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
      if (n >= (typeof limit === "number" ? limit : limit(r))) marked.push(r);
    } else n = 0;
  }
  return marked;
}
export function Reports() {
  const { page, db, hr, role, rows, selected, show, save, filter, filterBy, go, time, today } = useHr();
  const shown = reports.filter((r) => !db.system?.hiddenReports.includes(r));
  if (!shown.length && page === "reports") return <p>Nhân sự đã ẩn các báo cáo.</p>;
  const report = shown.includes(filter.status) ? filter.status : (shown.at(-1) ?? reports[4]),
    i = reports.indexOf(report);
  const groups = (Object.keys(organs) as Org[])
    .map((k) => ({ k, items: rows.filter((r) => r.p.org === k) }))
    .filter((g) => g.items.length);
  const matched =
    i === 3
      ? selected.flatMap((p) =>
          longAbsence(
            rows.filter((r) => r.p.id === p.id),
            (r) => rulesOn(db, p, r.d).policy.longAbsence,
          ),
        )
      : rows.filter((r) =>
          i === 0 ? needsAttendance(r) && !present(r) : i === 1 ? r.late || r.early : r.leave,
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
          heads={["Báo cáo", "Tần suất", "Giờ", "Người nhận", "Lần kế tiếp", "Xem thử", "Lịch mẫu"]}
          rows={db.schedules.map((r) => [
            [r.title, r.report, r.format].filter(Boolean).join(" · "),
            r.frequency,
            r.time,
            (r.recipients ?? [r.recipient]).map((x) => roles[x]).join(", "),
            nextReport(r, vietnam(time)).replace("T", " ") || "—",
            <details key={"preview" + r.id}>
              <summary>Lịch sử xem · {r.previews?.length ?? 0}</summary>
              {r.previews?.map((t) => (
                <p key={t}>{vietnam(t).replace("T", " ")}</p>
              ))}
              <button
                type="button"
                onClick={async () => {
                  const [from, to] = reportPeriod(r.window, today);
                  if (
                    await save(
                      {
                        action: "schedule",
                        schedule: { ...r, previews: [time, ...(r.previews ?? [])].slice(0, 50) },
                      },
                      "Đã ghi lần xem thử. Chưa gửi ra ngoài.",
                      true,
                    )
                  )
                    go("reports", { from, to, status: r.report });
                }}
              >
                Xem thử
              </button>
            </details>,
            <button
              key={r.id}
              onClick={() =>
                void save({
                  action: "schedule",
                  schedule: { ...r, active: !r.active },
                })
              }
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
          {shown.map((s) => (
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
            num(items.reduce((n, r) => n + r.worked + r.paid, 0)),
            items.filter((r) => r.late || r.early).length,
            num(items.reduce((n, r) => n + r.leave, 0)),
            items.filter((r) => r.missing).length,
          ])}
        />
      ) : (
        <>
          {i === 3 && <p className="h-pad">Theo số ngày vắng liên tiếp quy định tại từng đơn vị.</p>}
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
  const { save, db } = useHr();
  return (
    <Drawer
      title="Lập lịch báo cáo mẫu"
      onSubmit={(d) =>
        void save({
          action: "schedule",
          schedule: {
            id: uid(),
            title: field(d, "title"),
            onDay: +field(d, "onDay"),
            format: field(d, "format") as Schedule["format"],
            window: field(d, "window") as Schedule["window"],
            recipients: d.has("both") ? ["hr", "director"] : [field(d, "recipient") as "hr" | "director"],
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
        Tên lịch
        <input name="title" required />
      </label>
      <label>
        Kỳ dữ liệu
        <select name="window">
          <option value="yesterday">Hôm qua</option>
          <option value="week">Tuần trước</option>
          <option value="month">Tháng trước</option>
        </select>
      </label>
      <label>
        Định dạng
        <select name="format">
          <option>Excel</option>
          <option>A4</option>
        </select>
      </label>
      <label>
        Ngày trong tuần (1 là thứ Hai) hoặc ngày trong tháng
        <input name="onDay" type="number" min={1} max={31} required defaultValue={1} />
      </label>
      <label>
        <input type="checkbox" name="both" /> Chọn cả Nhân sự và Giám đốc
      </label>
      <label>
        Báo cáo
        <select name="report">
          {[...reports, ...library.map((x) => x[1])]
            .filter((t) => !db.system?.hiddenReports.includes(t))
            .map((t) => (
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
export function Settings() {
  const { page } = useHr();
  if (page === "devices") return <DeviceList />;
  if (page === "audit") return <AuditTable />;
  return null;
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
          {organs[me.org]} · {me.shift} · Còn {num(available(db, me, today))} ngày phép
        </p>
        <p>Máy mẫu · {me.device}</p>
        {me.device === "Đã đăng ký" && <ChangeMachine p={me} />}
        {(role === "manager" || role === "director") && (
          <button onClick={() => go("devices")}>Duyệt đổi máy</button>
        )}
        {me.device === "Chưa đăng ký" && (
          <button onClick={() => void save({ action: "device", op: "register", employee: me.id })}>
            Đăng ký máy
          </button>
        )}
        <button onClick={() => show({ type: "roles" })}>Chuyển người dùng thử</button>
        <button onClick={() => show({ type: "preferences" })}>Nhắc nhở thông minh</button>
        <button onClick={() => show({ type: "bin" })}>Thùng rác của tôi</button>
        {role === "manager" && (
          <details>
            <summary>Ủy quyền khi vắng mặt</summary>
            <form
              className="h-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                void save(
                  {
                    action: "cover",
                    period: {
                      from: field(d, "from"),
                      to: field(d, "to"),
                      kinds: d.getAll("kinds").map(String),
                    },
                  },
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
              <details>
                <summary>Loại đơn ủy quyền · để trống áp dụng tất cả</summary>
                {(Object.keys(kinds) as Kind[])
                  .filter((k) => k !== "DI_MUON_VE_SOM")
                  .map((k) => (
                    <label key={k} className="h-check">
                      <input
                        type="checkbox"
                        name="kinds"
                        value={k}
                        defaultChecked={db.cover?.kinds?.includes(k)}
                      />
                      {kinds[k]}
                    </label>
                  ))}
              </details>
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
