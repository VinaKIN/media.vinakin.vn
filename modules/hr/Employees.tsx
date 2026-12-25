import { useState } from "react";
import { Plus, CalendarPlus } from "lucide-react";
import { EmployeeSchema, ShiftSchema, organs } from "./types";
import { available, chosen, dateAt, range, stamp, units, weekDay } from "./logic/calendar";
import { fold } from "./logic/import";
import { Badge, Grid, Panel, Tags, OrgSelect, Person, ShiftSelect, field, useHr, Drawer, num, Avatar } from "./ui";
export function People() {
  const { hr, db, selected, filter, term } = useHr();
  const list = (
    hr
      ? [
          ...selected,
          ...db.employees.filter(
            (e) =>
              !e.active && (!filter.org || filter.org === e.org) && fold(e.name + " " + e.id).includes(fold(term)),
          ),
        ]
      : selected
  ).filter(
    (e) =>
      (!filter.shift || e.shift === filter.shift) &&
      (!filter.status || filter.status === (e.active ? "Đang làm" : "Đã nghỉ")),
  );
  return (
    <Panel title={"Danh sách nhân viên · " + list.length}>
      <Grid
        heads={["Nhân viên", "Mã chấm công", "Đơn vị và ca", "Phép còn lại", "Trạng thái"]}
        rows={list.map((p) => [
          <Person key={p.id} p={p} />,
          p.code,
          <Tags key={p.id} p={p} />,
          num(available(db, p)) + " ngày",
          <Badge key={p.id} text={p.active ? "Đang làm" : "Đã nghỉ"} />,
        ])}
      />
    </Panel>
  );
}
export function StaffDetail() {
  const { db, hr, staff, today, overlay, show, save, notice } = useHr();
  const p = (hr ? db.employees : staff).find((e) => e.id === overlay?.id);
  const [edit, start] = useState(!p);
  if (!hr && !p) return null;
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
        <Tags p={p} />
        <p>Mã chấm công · {p.code}</p>
        <p>Thiết bị · {p.device}</p>
        <p>Ngày bắt đầu · {stamp(p.joined)}</p>
        <div className="h-note">
          Phép khả dụng · {num(available(db, p))} ngày trên {num(p.balance)} ngày đầu kỳ
        </div>
        {db.forms
          .filter((f) => f.employee === p.id && f.kind === "NGHI_PHEP")
          .map((f) => (
            <button key={f.id} onClick={() => show({ type: "thread", id: f.id })} type="button">
              {stamp(f.from)} · {num(f.days)} ngày · {f.status}
            </button>
          ))}
        <button type="button" onClick={() => show({ type: "day", employee: p.id, day: today })}>
          Xem ngày công hôm nay
        </button>
        {hr && (
          <button className="h-main" type="button" onClick={() => start(true)}>
            Chỉnh sửa hồ sơ
          </button>
        )}
      </Drawer>
    );
  return (
    <Drawer
      title={p ? "Sửa hồ sơ" : "Thêm nhân sự"}
      onSubmit={(d) => {
        const item = EmployeeSchema.safeParse({
          id: field(d, "id").toUpperCase(),
          code: field(d, "code").toUpperCase(),
          name: field(d, "name"),
          title: field(d, "title"),
          org: field(d, "org"),
          shift: field(d, "shift"),
          balance: Number(field(d, "balance")),
          active: field(d, "active") === "1",
          device: p?.device ?? "Chưa đăng ký",
          joined: p?.joined ?? today,
        });
        if (!item.success) return notice("Kiểm tra mã, tên, chức danh và số phép theo nửa ngày.");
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
          Họ tên *<input name="name" required defaultValue={p?.name} />
        </label>
        <label>
          Chức danh *<input name="title" required defaultValue={p?.title} />
        </label>
        <label>
          Đơn vị
          <OrgSelect value={p?.org} />
        </label>
        <label>
          Ca mặc định
          <ShiftSelect value={p?.shift} />
        </label>
        <label>
          Phép đầu kỳ
          <input
            name="balance"
            type="number"
            step=".5"
            min={0}
            required
            defaultValue={p?.balance ?? db.policy.annual}
          />
        </label>
        <label>
          Trạng thái
          <select name="active" defaultValue={p?.active === false ? "0" : "1"}>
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
        <Grid
          heads={["Ca", "Địa điểm", "Vào – Ra", "Nghỉ trưa", "Sáng thứ Bảy", "Số người"]}
          rows={db.shifts
            .filter((s) => (!filter.shift || filter.shift === s.id) && (!filter.org || filter.org === s.site))
            .map((s) => [
              <button className="h-link" key={s.id} onClick={() => go("roster", { shift: s.id })}>
                {s.id} · {s.name}
              </button>,
              organs[s.site],
              s.start + " – " + s.end,
              s.lunch + " – " + s.resume,
              s.start + " – " + s.sat,
              selected.filter((p) => chosen(db, p, from).id === s.id).length,
            ])}
        />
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
      {roster ? (
        <Grid
          heads={[
            "Nhân viên",
            ...week.map((d, i) => (i === 6 ? "CN" : "T" + (i + 2)) + " · " + stamp(d).slice(0, 5)),
          ]}
          rows={selected
            .filter((p) => !filter.shift || week.some((d) => chosen(db, p, d).id === filter.shift))
            .map((p) => [
              <Person key={p.id} p={p} />,
              ...week.map((d) => (
                <button key={d} className="h-link" onClick={() => show({ type: "day", employee: p.id, day: d })}>
                  {!units(d, db.policy.holidays) ? "Nghỉ" : chosen(db, p, d).id + (weekDay(d) === 6 ? " ½" : "")}
                </button>
              )),
            ])}
        />
      ) : (
        <Grid
          heads={["Nhân viên", "Ngày", "Ca", "Giờ làm", "Phân công"]}
          rows={selected.flatMap((p) =>
            dates.flatMap((d) => {
              const s = chosen(db, p, d);
              return filter.shift && filter.shift !== s.id
                ? []
                : [
                    [
                      <Person p={p} key={p.id} />,
                      stamp(d),
                      s.name,
                      !units(d, db.policy.holidays)
                        ? "Nghỉ"
                        : s.start + " – " + (weekDay(d) === 6 ? s.sat : s.end),
                      db.assign[p.id + "/" + d] ? "Đã phân ca" : "Mặc định",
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
  const { save, overlay, hr, me, today, from, staff, notice } = useHr();
  if (overlay?.type === "shift")
    return (
      <Drawer
        title="Khai báo ca làm việc"
        onSubmit={(d) => {
          const parsed = ShiftSchema.safeParse({ ...Object.fromEntries(d), id: field(d, "id").toUpperCase() });
          if (!parsed.success) return notice("Kiểm tra mã ca và thứ tự giờ vào, nghỉ trưa, trở lại và giờ ra.");
          void save({ action: "shift", shift: parsed.data });
        }}
      >
        <div className="h-fields">
          <label>
            Mã ca
            <input name="id" required />
          </label>
          <label>
            Tên ca
            <input name="name" required />
          </label>
          {Object.entries({
            start: "Giờ vào",
            end: "Giờ ra",
            lunch: "Nghỉ trưa",
            resume: "Trở lại",
            sat: "Ra sáng thứ Bảy",
          }).map(([k, t]) => (
            <label key={k}>
              {t}
              <input required name={k} type="time" />
            </label>
          ))}
          <label>
            Địa điểm
            <select name="site">
              {Object.entries(organs).map(([k, t]) => (
                <option value={k} key={k}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Drawer>
    );
  return (
    <Drawer
      title="Phân ca theo ngày"
      submit="Ghi lịch"
      onSubmit={(d) =>
        void save({
          action: "assign",
          shift: field(d, "shift"),
          from: field(d, "from"),
          to: field(d, "to"),
          people: d.getAll("staff").map(String),
        })
      }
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
