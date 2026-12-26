import { VerifyStaff } from "./HandoffPanel";
import { AttendanceProfile } from "./AttendanceProfile";
import { accessFor, grants } from "./logic/access";
import { lastLink, mayLink, normalizeCode } from "./logic/handoff";
import { ancestors } from "./logic/rules";
import { useState } from "react";
import { Plus, CalendarPlus } from "lucide-react";
import { RosterTools, WeekGrid, PlanDialog } from "./RosterTools";
import { ShiftCatalog, ShiftEditor } from "./ShiftCatalog";
import { EmployeeSchema, organs } from "./types";
import { available, dateAt, range, stamp, scheduleOn, weekDay } from "./logic/calendar";
import { fold } from "./logic/import";
import { effective } from "./logic/rules";
import { scheduleIssues } from "./logic/regulations";
import {
  Badge,
  Grid,
  Panel,
  Tags,
  OrgSelect,
  Person,
  ShiftSelect,
  field,
  useHr,
  Drawer,
  num,
  Avatar,
} from "./ui";
export function People() {
  const { hr, today, db, selected, filter, term, me } = useHr();
  const full = hr && accessFor(db, me.id).scope === "company";
  const [missing, setMissing] = useState(""),
    [unit, selectUnit] = useState(""),
    [labor, chooseLabor] = useState("");
  const [cols, setCols] = useState(["Mã chấm công", "Đơn vị và ca", "Phép còn lại", "Trạng thái"]);
  const config = [
    "Mã chấm công",
    "Đơn vị và ca",
    "Phép còn lại",
    "Trạng thái",
    "Địa điểm",
    "Tính chất lao động",
    "Quản lý trực tiếp",
    "Quản lý gián tiếp",
    "Công chuẩn",
    "Ngày vào",
    ...(grants(db, me.id, "Thiết bị", "Xem") ? ["Thiết bị"] : []),
    ...(full ? ["Mã hồ sơ gốc"] : []),
  ];
  const heads = config.filter((c) => cols.includes(c));
  const list = (
    full
      ? [
          ...selected,
          ...db.employees.filter(
            (e) =>
              !e.active &&
              (!filter.org || filter.org === e.org) &&
              fold(e.name + " " + e.id).includes(fold(term)),
          ),
        ]
      : selected
  ).filter(
    (e) =>
      (!unit || ancestors(db, e.unit ?? e.org).includes(unit)) &&
      (!labor || e.labor === labor) &&
      (!missing ||
        (missing === "manager"
          ? !e.manager
          : missing === "shift"
            ? !db.shifts.some((s) => s.id === e.shift)
            : missing === "link"
              ? !lastLink(db, e.id)
              : !e.code)) &&
      (!filter.shift || e.shift === filter.shift) &&
      (!filter.status || filter.status === (e.active ? "Đang làm" : "Đã nghỉ")),
  );
  return (
    <Panel title={"Danh sách nhân viên · " + list.length}>
      <div className="h-stack h-pad">
        <small>
          Thông tin nhân sự giữ hồ sơ gốc. Các thay đổi tại đây chỉ áp dụng cho bản chấm công mẫu.
        </small>
        <div className="h-wrap">
          <select
            aria-label="Đơn vị gồm đơn vị con"
            value={unit}
            onChange={(e) => selectUnit(e.target.value)}
          >
            <option value="">Cả đơn vị con</option>
            {db.units?.map((u) => (
              <option value={u.id} key={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <select aria-label="Tính chất lao động" value={labor} onChange={(e) => chooseLabor(e.target.value)}>
            <option value="">Mọi loại lao động</option>
            {[...new Set(selected.map((p) => p.labor).filter(Boolean))].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select aria-label="Thiếu dữ liệu" value={missing} onChange={(e) => setMissing(e.target.value)}>
            <option value="">Kiểm tra dữ liệu</option>
            <option value="manager">Thiếu quản lý</option>
            <option value="shift">Thiếu ca</option>
            <option value="code">Thiếu mã chấm công</option>
            {full && <option value="link">Chưa ghép mã</option>}
          </select>
          <button
            onClick={() => {
              selectUnit("");
              chooseLabor("");
              setMissing("");
            }}
          >
            Đặt lại
          </button>
        </div>
        <details className="vk-options">
          <summary>Chọn cột</summary>
          <div className="hr-fields">
            {config.map((k) => (
              <label key={k} className="h-check">
                <input
                  type="checkbox"
                  checked={cols.includes(k)}
                  onChange={() => setCols(cols.includes(k) ? cols.filter((x) => x !== k) : [...cols, k])}
                />
                {k}
              </label>
            ))}
          </div>
        </details>
        {full && <VerifyStaff list={list} />}
      </div>
      <Grid
        heads={["Nhân viên", ...heads]}
        rows={list.map((p) => {
          const values = [
            p.code,
            <Tags key={p.id} p={p} />,
            num(available(db, p, today)) + " ngày",
            <Badge key={p.id} text={p.active ? "Đang làm" : "Đã nghỉ"} />,
            p.workplace || organs[p.org],
            p.labor,
            p.manager,
            p.supervisor,
            p.standard ?? "Theo quy định",
            stamp(p.joined),
            ...(grants(db, me.id, "Thiết bị", "Xem") ? [p.device] : []),
            ...(full ? [lastLink(db, p.id)?.code ?? "Chưa ghép"] : []),
          ];
          return [<Person key={p.id} p={p} />, ...heads.map((h) => values[config.indexOf(h)] ?? "—")];
        })}
      />
    </Panel>
  );
}
export function StaffDetail() {
  const { db, staff, today, overlay, show, save, notice, me } = useHr();
  const full = mayLink(db, me.id, today);
  const p = (full ? db.employees : staff).find((e) => e.id === overlay?.id);
  const [edit, start] = useState(!p);
  const [unit, setUnit] = useState<string>(p?.unit ?? p?.org ?? "VP");
  if (!full && !p) return null;
  const linked = !!p && !!lastLink(db, p.id);
  if (!edit && p)
    return (
      <Drawer title="Hồ sơ nhân viên">
        <div className="h-wrap">
          <Avatar p={p} />
          <div>
            <h2>{p.name}</h2>
            <p>
              {p.id} · {p.title}
            </p>
          </div>
        </div>
        <AttendanceProfile key={p.id} p={p} />
        <button type="button" onClick={() => show({ type: "day", employee: p.id, day: today })}>
          Xem ngày công hôm nay
        </button>
        {full && (
          <button className="h-main" type="button" onClick={() => start(true)}>
            Sửa thông tin tính công
          </button>
        )}
      </Drawer>
    );
  return (
    <Drawer
      title={p ? "Thông tin tính công" : "Thêm nhân sự mẫu"}
      onSubmit={(d) => {
        const item = EmployeeSchema.safeParse({
          ...p,
          id: normalizeCode(field(d, "id")),
          code: normalizeCode(field(d, "code")),
          name: field(d, "name"),
          title: field(d, "title"),
          org: linked ? p!.org : field(d, "org"),
          standard: field(d, "standard") ? Number(field(d, "standard")) : undefined,
          shift: field(d, "shift"),
          balance: Number(field(d, "balance")),
          active: linked ? p!.active : field(d, "active") === "1",
          device: p?.device ?? "Chưa đăng ký",
          joined: field(d, "joined"),
          official: field(d, "official") || undefined,
          left: field(d, "left") || undefined,
        });
        if (!item.success) return notice("Kiểm tra mã, tên, chức danh và số phép theo nửa ngày.");
        if (
          (item.data.official && item.data.official < item.data.joined) ||
          (item.data.left && item.data.left <= item.data.joined)
        )
          return notice("Kiểm tra ngày chính thức và ngày nghỉ việc.");
        if (!p && db.employees.some((e) => e.id === item.data.id)) return notice("Mã nhân viên đã có.");
        void save({ action: "employees", rows: [item.data] });
      }}
    >
      <div className="h-fields">
        <label>
          Mã nhân viên *<input name="id" required readOnly={!!p} defaultValue={p?.id} />
        </label>
        <label>
          Mã chấm công *<input name="code" required defaultValue={p?.code} />
        </label>
        <label>
          Họ tên *<input name="name" required readOnly={linked} defaultValue={p?.name} />
        </label>
        <label>
          Chức danh *<input name="title" required readOnly={linked} defaultValue={p?.title} />
        </label>
        <label>
          Ngày vào
          <input type="date" name="joined" required readOnly={!!p} defaultValue={p?.joined ?? today} />
        </label>
        <label>
          Ngày chính thức
          <input type="date" name="official" readOnly={linked} defaultValue={p?.official} />
        </label>
        <label>
          Ngày nghỉ việc
          <input type="date" name="left" readOnly={linked} defaultValue={p?.left} />
        </label>
        <label>
          Đơn vị
          {linked ? organs[p!.org] : <OrgSelect value={p?.org} onChange={setUnit} />}
        </label>
        <label>
          Ca mặc định
          <ShiftSelect value={p?.shift} />
        </label>
        <label>
          Công chuẩn riêng
          <input
            type="number"
            step="any"
            min="0.01"
            max="31"
            name="standard"
            placeholder="Theo quy định"
            defaultValue={p?.standard}
          />
        </label>
        <label>
          Phép đầu kỳ
          <input
            name="balance"
            type="number"
            step=".5"
            min={0}
            required
            key={unit}
            defaultValue={
              p?.balance ??
              (effective(db, unit, today).leave?.enabled ? 0 : effective(db, unit, today).policy.annual)
            }
          />
        </label>
        <label>
          Trạng thái
          <select name="active" disabled={linked} defaultValue={p?.active === false ? "0" : "1"}>
            <option value="1">Đang làm</option>
            <option value="0">Đã nghỉ</option>
          </select>
        </label>
      </div>
      <small>Chỉ nhập hồ sơ giả. Không nhập thông tin định danh, tài khoản hoặc lương.</small>
    </Drawer>
  );
}
export function Shifts() {
  const { page, db, filter, selected, hr, manager, show, go, from, days } = useHr();
  if (page === "shifts")
    return (
      <Panel
        title="Ca làm việc"
        action={
          hr && (
            <button className="h-main" onClick={() => show({ type: "shift" })}>
              <Plus size={16} />
              Khai báo ca
            </button>
          )
        }
      >
        <ShiftCatalog />
      </Panel>
    );
  const first = dateAt(from, -((weekDay(from) + 6) % 7)),
    week = range(first, dateAt(first, 6));
  const roster = page === "roster",
    dates = roster ? week : days;
  return (
    <Panel
      title={roster ? "Lịch tuần · " + stamp(first) : "Phân ca chi tiết"}
      action={
        <div className="h-wrap">
          {roster &&
            [-7, 7].map((n) => (
              <button
                key={n}
                onClick={() => go("roster", { ...filter, from: dateAt(first, n), to: dateAt(first, n + 6) })}
              >
                {n < 0 ? "Tuần trước" : "Tuần sau"}
              </button>
            ))}
          {(hr || manager) && (
            <button className="h-main" onClick={() => show({ type: "assignment" })}>
              <CalendarPlus size={16} />
              Phân ca
            </button>
          )}
          <button onClick={() => show({ type: "form", kind: "DANG_KY" })}>Đăng ký ca</button>
        </div>
      }
    >
      <RosterTools />
      {roster ? (
        <WeekGrid start={first} />
      ) : (
        <Grid
          heads={["Nhân viên", "Ngày", "Ca", "Giờ làm", "Phân công"]}
          rows={selected.flatMap((p) =>
            dates.flatMap((d) => {
              const { shift: s, source, scheduled, short } = scheduleOn(db, p, d);
              return filter.shift && filter.shift !== s.id
                ? []
                : [
                    [
                      <Person p={p} key={p.id} />,
                      stamp(d),
                      s.name,
                      !scheduled ? "Nghỉ" : s.start + " – " + (short ? s.sat : s.end),
                      source === "default" ? "Mặc định" : "Đã phân ca",
                    ],
                  ];
            }),
          )}
        />
      )}
    </Panel>
  );
}
export function ShiftForm() {
  const { save, db, overlay, hr, me, today, from, staff, notice } = useHr();
  const [ack, ask] = useState("");
  if (overlay?.type === "assignment" && overlay.tab) return <PlanDialog />;
  if (overlay?.type === "shift") return hr ? <ShiftEditor /> : null;
  return (
    <Drawer
      title="Phân ca theo ngày"
      submit={ack ? "Xác nhận ghi lịch" : "Kiểm tra lịch"}
      onSubmit={(d) => {
        const cmd = {
          action: "assign" as const,
          shift: field(d, "shift"),
          from: field(d, "from"),
          to: field(d, "to"),
          people: d.getAll("staff").map(String),
        };
        const preview = { ...db, assign: { ...db.assign } };
        const days = range(cmd.from, cmd.to);
        const warnings: string[] = [];
        try {
          for (const id of cmd.people) {
            const p = staff.find((e) => e.id === id);
            if (!p) continue;
            for (const day of days) preview.assign[id + "/" + day] = cmd.shift;
            warnings.push(...scheduleIssues(preview, p, days));
          }
        } catch (e) {
          return notice((e as Error).message);
        }
        const key = JSON.stringify([cmd, db.rev]);
        if (key === ack) return void save(cmd);
        if (!days.length || !cmd.people.length) return notice("Chọn ngày và ít nhất một người.");
        ask(key);
        notice([cmd.people.length + " người · " + days.length + " ngày", ...new Set(warnings)].join(" · "));
      }}
    >
      <label>
        Ca làm việc
        <ShiftSelect />
      </label>
      <div className="h-fields">
        {["from", "to"].map((k) => (
          <label key={k}>
            {k === "from" ? "Từ ngày" : "Đến ngày"}
            <input type="date" name={k} min={today} defaultValue={from < today ? today : from} required />
          </label>
        ))}
      </div>
      <h3>Chọn nhân viên</h3>
      {staff
        .filter((p) => hr || p.id !== me.id)
        .map((p) => (
          <label className="h-check" key={p.id}>
            <input type="checkbox" name="staff" value={p.id} />
            {p.name} · {p.id}
          </label>
        ))}
      <small>Không ghi đè ngày đã phân ca hoặc có mốc chấm công.</small>
    </Drawer>
  );
}
