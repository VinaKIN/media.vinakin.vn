import { useState } from "react";
import { ArrowRight, ClipboardList, FolderKanban, UsersRound, FileSpreadsheet } from "lucide-react";
import { organs, type Org } from "./types";
import {
  activities,
  allocation,
  anomalies,
  difference,
  projectTotals,
  segmentMinutes,
  visibleSites,
} from "./logic/projects";
import { attendance, direct, period, stamp, workday } from "./logic/calendar";
import { Panel, Drawer, Grid, Empty, field, useHr, uid, num, OrgSelect } from "./ui";

const hours = (m: number) => num(m / 60) + " h";
export function Resources() {
  const { db, rows, show, from, to, leader } = useHr();
  const totals = projectTotals(db, rows);
  const max = Math.max(1, ...totals.flatMap((t) => [t.planned, t.used]));
  const groups = Object.entries(organs)
    .flatMap(([org, label]) => {
      const { required: list, inside: present } = attendance(rows.filter((r) => r.p.org === org));
      const onTime = present.filter((r) => !r.late);
      return list.length
        ? [
            {
              org,
              label,
              n: list.length,
              actual: present.length,
              ok: onTime.length,
              missing: list.filter((r) => r.missing).length,
            },
          ]
        : [];
    })
    .sort((a, b) => b.ok / b.n - a.ok / a.n);
  return (
    <div className="h-overview hx-resources">
      <Panel
        title="Nguồn lực công trình"
        action={
          <button className="h-text" onClick={() => show({ type: "projects" })}>
            Chi tiết
            <ArrowRight size={14} />
          </button>
        }
      >
        <div className="h-stack h-pad">
          <div className="hx-key">
            <span>Kế hoạch</span>
            <span>Đã phân bổ</span>
          </div>
          {!totals.length && <Empty>Chưa phân công trong kỳ. Mở Chi tiết để xem danh mục.</Empty>}
          {totals.map((t) => (
            <button
              className="hx-project"
              key={t.site.id}
              onClick={() => show({ type: "projects", id: t.site.id })}
            >
              <span>
                <b>{t.site.name}</b>
                <small>
                  {t.people} người · {hours(t.used)} / {hours(t.planned)}
                </small>
              </span>
              <i>
                <i style={{ width: (t.planned / max) * 100 + "%" }} />
              </i>
              <i>
                <i style={{ width: (t.used / max) * 100 + "%" }} />
              </i>
            </button>
          ))}
        </div>
      </Panel>
      <Panel
        title={leader ? "Đúng giờ theo đơn vị" : "Giờ làm của tôi"}
        action={
          <small>
            {stamp(from)}
            {from !== to && " – " + stamp(to)}
          </small>
        }
      >
        <div className="h-pad h-stack">
          {!groups.length && <Empty />}
          {groups.map((g) => (
            <button key={g.org} className="hx-project" onClick={() => show({ type: "reconcile", id: g.org })}>
              <span>
                <b>{g.label}</b>
                <b>{Math.round((g.ok / g.n) * 100)}%</b>
              </span>
              <span className="hx-track">
                <i style={{ width: (g.ok / g.n) * 100 + "%" }} />
                <i style={{ width: ((g.actual - g.ok) / g.n) * 100 + "%" }} />
              </span>
              <small>
                {g.ok}/{g.n} lượt đúng giờ · {g.actual} đã vào · {g.missing} thiếu công
              </small>
            </button>
          ))}
          <small>Tính trên lượt có lịch, trừ nghỉ cả ca. Chọn đơn vị để đối chiếu.</small>
        </div>
      </Panel>
    </div>
  );
}

function SiteLink({ site }: { site: string }) {
  const { db, save, busy } = useHr();
  const link = db.siteLinks?.findLast((x) => x.site === site);
  const [customer, cust] = useState(link?.customer ?? ""),
    [order, setOrder] = useState(link?.order ?? ""),
    [deal, setDeal] = useState(link?.deal ?? ""),
    [checked, tick] = useState(false);
  return (
    <details>
      <summary>Đối chiếu mã với CRM</summary>
      <div className="h-fields">
        <label>
          Mã khách
          <input
            value={customer}
            onChange={(e) => {
              cust(e.target.value);
              tick(false);
            }}
          />
        </label>
        <label>
          Mã cơ hội
          <input
            value={deal}
            onChange={(e) => {
              setDeal(e.target.value);
              tick(false);
            }}
          />
        </label>
        <label>
          Mã đơn hàng
          <input
            value={order}
            placeholder="ĐH-1201"
            onChange={(e) => {
              setOrder(e.target.value);
              tick(false);
            }}
          />
        </label>
      </div>
      <label>
        <input type="checkbox" checked={checked} onChange={(e) => tick(e.target.checked)} /> Đã đối chiếu các
        mã trên hồ sơ CRM
      </label>
      <button
        type="button"
        disabled={!checked || busy}
        onClick={() =>
          save({ action: "siteLink", site, customer, order, deal, checked }, "Đã ghi phiên bản tham chiếu.")
        }
      >
        Ghi mã đối chiếu
      </button>
    </details>
  );
}
export function ProjectHub() {
  const { db, me, overlay, show, hr, role, rows, save, staff, selected, today, from, to, label, portable } =
    useHr();
  const crm = (page: "customers" | "orders" | "deals", value: string) => {
    if (!value || !/^[a-zđ0-9_-]{1,90}$/i.test(value)) return value || "—";
    const href = (portable ? "business.html#crm-" : "/crm/") + page + "?view=" + encodeURIComponent(value);
    return (
      <a className="h-link" href={href} title="Mở theo mã hồ sơ CRM">
        {value}
        <ArrowRight size={14} />
      </a>
    );
  };
  const sites = visibleSites(db, me.id);
  const totals = projectTotals(db, rows);
  const [mode, pick] = useState("Danh mục"),
    [id, choose] = useState(overlay?.id ?? "");
  const linked = db.siteLinks?.findLast((x) => x.site === id);
  const point = sites.find((p) => p.id === id),
    data = totals.find((t) => t.site.id === id);
  const options = [
    "Danh mục",
    "Tổ đội",
    "Phân bổ",
    ...(hr ? ["Tạo điểm", "Tạo tổ"] : []),
    ...(hr || role === "manager" ? ["Phân công"] : []),
  ];
  const edit = ["Tạo điểm", "Tạo tổ", "Phân công"].includes(mode);
  const projects = data ? [data] : id ? [] : totals;
  const logs = projects.flatMap((t) => t.logged);
  const plans = projects.flatMap((t) => t.plans);
  const members = new Set(selected.map((p) => p.id));
  const teams = (db.teams ?? [])
    .map((team) => ({ ...team, members: team.members.filter((i) => members.has(i)) }))
    .filter((t) => t.members.length);
  const form = (d: FormData) => {
    const get = (k: string) => field(d, k);
    if (mode === "Tạo tổ")
      void save({
        action: "team",
        team: {
          id: get("id").toUpperCase(),
          name: get("name"),
          org: get("org") as Org,
          members: d.getAll("member").map(String),
        },
      });
    if (mode === "Tạo điểm")
      void save({
        action: "project",
        project: {
          id: get("id").toUpperCase(),
          name: get("name"),
          from: get("from"),
          to: get("to"),
          address: get("address"),
          radius: +get("radius"),
          site: get("site") as Org,
          item: get("item"),
          customer: get("customer"),
          order: get("order"),
          contact: get("contact"),
          qr: get("qr"),
          lat: get("lat") ? +get("lat") : undefined,
          lng: get("lng") ? +get("lng") : undefined,
        },
      });
    if (mode === "Phân công")
      void save({
        action: "job",
        job: {
          id: uid(),
          project: get("project"),
          employee: get("employee"),
          day: get("day"),
          item: get("item"),
          planned: Math.round(+get("planned") * 60),
        },
      });
  };
  return (
    <Drawer wide title="Công trình và tổ đội" onSubmit={edit ? form : undefined} submit={mode}>
      <div className="h-tabs">
        {options.map((k) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => pick(k)}>
            {k}
          </button>
        ))}
      </div>
      {!edit && (
        <div className="h-row">
          <small>
            {stamp(from)} – {stamp(to)} · Theo bộ lọc hiện tại
          </small>
          <button
            type="button"
            onClick={() =>
              show({
                type: "import",
                id: mode === "Tổ đội" ? "PHONG_BAN" : mode === "Phân bổ" ? "PHAN_BO_GIO" : "CONG_TRINH",
              })
            }
          >
            <FileSpreadsheet size={16} />
            Nhập Excel
          </button>
        </div>
      )}
      {mode === "Danh mục" && (
        <>
          <div className="hx-sites">
            {sites.map((s) => (
              <button type="button" key={s.id} aria-pressed={id === s.id} onClick={() => choose(s.id)}>
                <FolderKanban size={18} />
                <b>{s.name}</b>
                <small>
                  {s.id} · {s.item} · {s.radius} m
                </small>
              </button>
            ))}
          </div>
          {!sites.length && <Empty>Chưa có địa điểm trong phạm vi của bạn.</Empty>}
          {point && (
            <div className="h-note h-stack">
              <b>
                {point.name} · {organs[point.site]}
              </b>
              <span>
                {point.address} · QR {point.qr} · {stamp(point.from)} – {stamp(point.to)}
              </span>
              <span>
                {point.item} · Khách {crm("customers", linked?.customer ?? point.customer)} · Đơn{" "}
                {crm("orders", linked?.order ?? point.order)} · Cơ hội {crm("deals", linked?.deal ?? "")} ·
                Phụ trách {point.contact || "—"}
              </span>
              <small>
                {linked
                  ? "Mã đã được Nhân sự đối chiếu."
                  : "Mã minh họa chưa xác minh. Chưa xuất nhân công cho đơn này."}
              </small>
              {hr && <SiteLink key={id} site={id} />}
              <button type="button" onClick={() => pick("Phân bổ")}>
                Mở lịch và nhật ký công việc
              </button>
            </div>
          )}
          {totals.length > 0 && (
            <Grid
              heads={["Mã", "Người", "Kế hoạch", "Đã phân bổ", "Chênh lệch"]}
              rows={totals.map((t) => [t.site.id, t.people, hours(t.planned), hours(t.used), hours(t.delta)])}
            />
          )}
        </>
      )}
      {mode === "Tổ đội" && (
        <>
          {teams.map((t) => (
            <Panel key={t.id} title={t.name + " · " + t.members.length} action={<UsersRound size={18} />}>
              <Grid
                heads={["Thành viên", "Có mốc vào", "Nghỉ cả ca", "Thiếu công", "Hạng mục"]}
                rows={t.members.map((p) => {
                  const list = rows.filter((r) => r.p.id === p);
                  return [
                    label(p),
                    list.filter((r) => r.arrive).length,
                    list.filter((r) => r.leave && r.leave === r.scheduled).length,
                    list.filter((r) => r.missing).length,
                    plans
                      .filter((r) => r.employee === p)
                      .map((j) => j.item)
                      .join(", ") || "—",
                  ];
                })}
              />
            </Panel>
          ))}
          {!teams.length && <Empty>Chưa có thành viên theo bộ lọc.</Empty>}
        </>
      )}
      {mode === "Phân bổ" && (
        <>
          <label>
            Công trình
            <select value={id} onChange={(e) => choose(e.target.value)}>
              <option value="">Tất cả công trình</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <Grid
            heads={["Nhân viên", "Ngày", "Mã điểm", "Hạng mục", "Kế hoạch"]}
            rows={plans.map((j) => [label(j.employee), stamp(j.day), j.project, j.item, hours(j.planned)])}
          />
          <b>Nhật ký và thời gian đã phân bổ</b>
          <div className="hx-sites">
            {[...new Set(logs.map((s) => s.activity))].map((k) => (
              <div className="h-note" key={k}>
                {k} ·{" "}
                <b>
                  {hours(
                    logs.filter((s) => s.activity === k).reduce((total, s) => total + segmentMinutes(s), 0),
                  )}
                </b>
              </div>
            ))}
          </div>
          <Grid
            heads={["Nhân viên", "Ngày", "Hạng mục", "Loại việc", "Thời gian", "Kết quả"]}
            rows={logs.map((s) => [
              label(s.employee),
              stamp(s.day),
              s.item,
              s.activity,
              s.start + " – " + s.end + " · " + hours(segmentMinutes(s)),
              s.result || "—",
            ])}
          />
          <button type="button" onClick={() => show({ type: "journal" })}>
            Ghi nhật ký của tôi
          </button>
        </>
      )}
      {edit && (
        <div key={mode} className="h-fields">
          {mode !== "Phân công" && (
            <>
              <label>
                Mã
                <input required name="id" maxLength={40} />
              </label>
              <label>
                Tên
                <input name="name" required maxLength={90} />
              </label>
            </>
          )}
          {mode === "Tạo tổ" && (
            <>
              <label>
                Đơn vị
                <OrgSelect value="VP" />
              </label>
              <div className="h-stack">
                {staff.map((p) => (
                  <label key={p.id} className="h-check">
                    <input name="member" type="checkbox" value={p.id} />
                    {p.name}
                  </label>
                ))}
              </div>
            </>
          )}
          {mode === "Tạo điểm" && (
            <>
              <label>
                Loại điểm
                <select name="site" defaultValue="CT">
                  {Object.entries(organs).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Bán kính mẫu (m)
                <input type="number" name="radius" defaultValue={150} min={1} required />
              </label>
              <label>
                Hiệu lực từ
                <input type="date" name="from" defaultValue={today} required />
              </label>
              <label>
                Đến hết
                <input type="date" name="to" defaultValue={today} required />
              </label>
              {[
                ["qr", "Mã QR mẫu"],
                ["item", "Hạng mục"],
                ["address", "Địa chỉ mẫu"],
                ["contact", "Phụ trách"],
                ["customer", "Mã khách CRM"],
                ["order", "Mã đơn CRM"],
              ].map(([k, v]) => (
                <label key={k}>
                  {v}
                  <input name={k} required={k === "qr"} />
                </label>
              ))}
              <label>
                Vĩ độ mẫu
                <input type="number" step="any" name="lat" />
              </label>
              <label>
                Kinh độ mẫu
                <input type="number" step="any" name="lng" />
              </label>
            </>
          )}
          {mode === "Phân công" && (
            <>
              <label>
                Nhân viên
                <select required name="employee">
                  {staff.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Công trình
                <select required name="project" defaultValue={point?.id}>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ngày làm việc
                <input type="date" name="day" defaultValue={today} required />
              </label>
              <label>
                Hạng mục
                <input name="item" defaultValue={point?.item} required />
              </label>
              <label>
                Giờ kế hoạch
                <input type="number" step="0.25" name="planned" min={0} max={24} required />
              </label>
            </>
          )}
        </div>
      )}
    </Drawer>
  );
}
export function Journal() {
  const { db, me, overlay, save, show, today, notice } = useHr();
  const prev = db.segments?.find((s) => s.id === overlay?.id && s.employee === me.id);
  const [date, day] = useState(prev?.day ?? overlay?.day ?? today),
    [job, choose] = useState("");
  const r = workday(db, me, date, today),
    a = allocation(r, db.segments ?? []);
  const jobs = (db.jobs ?? []).filter((j) => j.employee === me.id && j.day === date);
  const selected =
    jobs.find((j) => j.id === job) ??
    jobs.find((j) => j.project === prev?.project && j.item === prev?.item) ??
    jobs[0];
  const open = !db.periods[period(date)] && !!r.arrive && !!r.depart && selected;
  return (
    <Drawer
      title="Nhật ký công việc"
      onSubmit={
        open
          ? (d) => {
              if (!selected) return notice("Chưa có phân công.");
              void save(
                {
                  action: "segment",
                  segment: {
                    id: prev?.id ?? uid(),
                    day: date,
                    employee: me.id,
                    project: selected.project,
                    item: selected.item,
                    activity: field(d, "activity"),
                    start: field(d, "start"),
                    end: field(d, "end"),
                    result: field(d, "result"),
                  },
                },
                "Đã lưu phân bổ giờ. Giữ nguyên mốc chấm công.",
              );
            }
          : undefined
      }
      submit={prev ? "Cập nhật phân bổ" : "Lưu phân bổ giờ"}
    >
      <label>
        Ngày ghi nhận
        <input
          type="date"
          disabled={!!prev}
          max={today}
          value={date}
          onChange={(e) => {
            if (e.target.value) day(e.target.value);
          }}
        />
      </label>
      <div className="h-note">
        Vào {r.arrive || "—"} · Ra {r.depart || "—"} · Đã phân bổ {hours(a.used)} / {hours(r.minutes)} ·{" "}
        {a.left < 0 ? "Vượt " : "Còn "}
        {hours(Math.abs(a.left))}
      </div>
      {a.list.map((s) => (
        <button
          type="button"
          key={s.id}
          className="h-line"
          onClick={() => show({ type: "journal", id: s.id })}
        >
          <ClipboardList size={16} />
          <div>
            <b>
              {s.project} · {s.activity}
            </b>
            <small>
              {s.start} – {s.end} · {s.result}
            </small>
          </div>
        </button>
      ))}
      {!open ? (
        <p className="h-warn">
          {db.periods[period(date)]
            ? "Kỳ công đang xác nhận hoặc đã khóa."
            : !selected
              ? "Chưa có phân công. Kiểm tra với trưởng bộ phận."
              : "Cần đủ mốc Vào và Ra hợp lệ trước khi phân bổ."}
        </p>
      ) : (
        <>
          <label>
            Phân công
            <select value={selected.id} onChange={(e) => choose(e.target.value)}>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.project} · {j.item} · {hours(j.planned)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Hoạt động
            <select name="activity" defaultValue={prev?.activity}>
              {Array.from(new Set([...(prev ? [prev.activity] : []), ...activities])).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <div className="h-fields">
            <label>
              Bắt đầu
              <input
                required
                type="time"
                name="start"
                defaultValue={prev?.start ?? (r.arrive > r.shift.start ? r.arrive : r.shift.start)}
              />
            </label>
            <label>
              Kết thúc
              <input required type="time" name="end" defaultValue={prev?.end ?? r.shift.lunch} />
            </label>
          </div>
          <label>
            Kết quả công việc
            <textarea
              name="result"
              defaultValue={prev?.result}
              maxLength={500}
              placeholder="Số bộ cửa, bản vẽ, lô giao, kết quả bảo hành…"
            />
          </label>
          <small>
            Ghi riêng từng khoảng, tách giờ nghỉ. Thời gian di chuyển và chờ không tự cộng công hoặc phụ cấp.
          </small>
        </>
      )}
    </Drawer>
  );
}

export function Reconcile() {
  const { rows, db, show, today, role, me, overlay, from, to } = useHr();
  const [mode, view] = useState("Cảnh báo");
  const found = rows
    .filter((r) => !overlay?.id || r.p.org === overlay.id)
    .map((r) => ({
      r,
      issues: anomalies(db, r, today),
      compare: difference(db, r),
      a: allocation(r, db.segments ?? []),
    }));
  const list = found.filter((v) =>
    mode === "Excel"
      ? v.compare
      : mode === "Cảnh báo"
        ? v.issues.length
        : mode === "Chưa phân bổ"
          ? v.a.left > 0
          : true,
  );
  return (
    <Drawer title="Đối chiếu công" wide>
      <div className="h-row">
        <small>
          {stamp(from)} – {stamp(to)} · {list.length} lượt
        </small>
        <button type="button" onClick={() => show({ type: "import", id: "DOI_CHIEU" })}>
          Nhập Excel đối chiếu
        </button>
      </div>
      <div className="h-tabs">
        {["Cảnh báo", "Excel", "Chưa phân bổ", "Tất cả"].map((s) => (
          <button type="button" key={s} aria-pressed={mode === s} onClick={() => view(s)}>
            {s}
          </button>
        ))}
      </div>
      <p className="h-note">
        Khác giờ Excel chỉ là tín hiệu kiểm tra. Mở tên nhân viên để xem ngày công. Nhân viên giải trình bằng
        đơn của mình.
      </p>
      <Grid
        heads={["Nhân viên", "Ngày", "Hợp lệ", "Excel", "Phân bổ", "Cần xem", "Xử lý"]}
        rows={list.map(({ r, issues, compare, a }) => {
          const item = r.items.find((p) => p.issues.length && !db.reviews.some((x) => x.id === p.id));
          return [
            <button
              type="button"
              key="open"
              className="h-link"
              onClick={() => show({ type: "day", day: r.d, employee: r.p.id })}
            >
              {r.p.name}
            </button>,
            stamp(r.d),
            [r.arrive || "—", r.depart || "—"].join(" – "),
            compare ? [compare.x.start || "—", compare.x.end || "—"].join(" – ") : "—",
            hours(a.used),
            <span key="info" className="hx-msg">
              {issues.join(" · ") || "Khớp"}
            </span>,
            db.periods[period(r.d)]?.locked ? (
              "Đã khóa"
            ) : item && direct(r.p, me.id) ? (
              <button type="button" key="review" onClick={() => show({ type: "review", id: item.id })}>
                Xác minh
              </button>
            ) : r.p.id === me.id ? (
              <button
                type="button"
                key="form"
                onClick={() =>
                  show({
                    type: "form",
                    day: r.d,
                    kind: "CAP_NHAT_CONG",
                    tab: compare?.mismatch ? 1 : undefined,
                  })
                }
              >
                {compare?.mismatch ? "Lập đơn từ chênh lệch" : "Giải trình"}
              </button>
            ) : role === "hr" ? (
              "Chờ nhân viên"
            ) : (
              "—"
            ),
          ];
        })}
        empty="Không có lượt phù hợp. Kiểm tra khoảng ngày hoặc nguồn Excel."
      />
    </Drawer>
  );
}
