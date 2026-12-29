import { useState } from "react";
import { Plus, GripVertical, Copy, Trash2 } from "lucide-react";
import {
  type Employee,
  type Template,
  type Policy,
  type Config,
  standardColumns,
  formats,
  actors,
  operations,
  type Action,
} from "./model";
import { type Desk, money, units } from "./ledger";
import { Field, Tick, Form } from "./Forms";
import { can, freshTemplate, formatMonth, reference } from "./book";
import { compute, verifyTemplate, grossFromNet } from "./calculator";
import { unique } from "./session";
import { PeopleImport } from "./PeopleImport";
import { fold } from "../logic/catalog";

export function Directory({ ctx }: { ctx: Desk }) {
  const [importing, start] = useState(false),
    [unit, by] = useState(""),
    [status, filter] = useState(""),
    [person, edit] = useState<Employee>(),
    [q, search] = useState("");
  const blank: Employee = {
    ...ctx.book.people[0],
    id: "",
    name: "",
    job: "",
    email: "",
    target: 0,
    salary: 0,
    base: 0,
    grade: 1,
    dependents: 0,
  };
  const rows = ctx.book.people.filter(
    (e) =>
      (!unit || e.unit === unit) &&
      (!status || e.active === (status === "Đang làm")) &&
      fold([e.name, e.unit, e.id, e.job].join(" ")).includes(fold(q)),
  );
  const [adding, add] = useState(false);
  return (
    <>
      <div className="rk-tools">
        <input
          type="search"
          placeholder="Tên, mã, vị trí…"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Đơn vị công tác"
          value={unit}
          onChange={(e) => by(e.target.value)}
        >
          <option value="">Mọi đơn vị</option>
          {units.slice(1).map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <select
          aria-label="Trạng thái nhân viên"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          <option>Đang làm</option>
          <option>Đã nghỉ</option>
        </select>
        <span>{rows.length} nhân viên</span>
        <button onClick={() => start(true)}>Nhập hồ sơ từ Excel</button>
        {importing && <PeopleImport ctx={ctx} close={() => start(false)} />}
        <button
          className="p-primary"
          onClick={() => {
            add(true);
            edit(blank);
          }}
        >
          <Plus />
          Thêm nhân viên
        </button>
      </div>
      <div className="rk-table">
        <table>
          <thead>
            <tr>
              {[
                "Nhân viên",
                "Đơn vị",
                "Vị trí",
                "Hợp đồng",
                "Bảo hiểm",
                "Trạng thái",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td>
                  <button
                    onClick={() => {
                      add(false);
                      edit(e);
                    }}
                  >
                    {e.id} · {e.name}
                  </button>
                </td>
                <td>{e.unit}</td>
                <td>{e.job}</td>
                <td>{e.contract}</td>
                <td>{e.insured ? "Có" : "Không"}</td>
                <td>{e.active ? "Đang làm" : "Đã nghỉ"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>Không tìm thấy hồ sơ phù hợp.</p>}
      {person && (
        <Form
          title={adding ? "Thêm nhân viên" : "Hồ sơ tính lương · " + person.id}
          close={() => edit(undefined)}
          save={() => {
            if (adding && ctx.book.people.some((e) => e.id === person.id))
              throw Error("Trùng mã nhân viên.");
            return ctx.send({ op: "employee", data: person });
          }}
        >
          <p>
            Thay đổi chỉ áp dụng cho kỳ tạo sau và hồ sơ hiện có trong kỳ chưa
            chốt công. Dùng địa chỉ @example.test.
          </p>
          <div className="rk-grid">
            {Object.entries({
              id: "Mã nhân viên",
              name: "Họ tên",
              job: "Vị trí",
              email: "Email mẫu",
              salary: "Lương cơ bản",
              base: "Lương đóng bảo hiểm",
              target: "Chỉ tiêu",
              dependents: "Người phụ thuộc",
              grade: "Bậc lương · 1–10",
              unit: "Đơn vị",
              contract: "Hợp đồng",
              tax: "Cách tính thuế",
            }).map(([k, label]) => {
              const v = person[k as keyof Employee] as number | string;
              return (
                <Field
                  key={k}
                  name={label}
                  value={v}
                  disabled={k === "id" && !adding}
                  options={
                    k === "unit"
                      ? units
                      : k === "tax"
                        ? ["Lũy tiến", "Cố định", "Miễn thuế"]
                        : k === "contract"
                          ? ["Chính thức", "Thử việc", "Học việc"]
                          : undefined
                  }
                  on={(s) =>
                    edit({
                      ...person,
                      [k]:
                        typeof v === "number"
                          ? +s
                          : k === "id"
                            ? s.toUpperCase()
                            : s,
                    })
                  }
                />
              );
            })}
            <Tick
              name="Đóng bảo hiểm"
              value={person.insured}
              on={(insured) => edit({ ...person, insured })}
            />
            <Tick
              name="Đang làm việc"
              value={person.active}
              on={(active) => edit({ ...person, active })}
            />
          </div>
        </Form>
      )}
    </>
  );
}
function Builder({
  ctx,
  initial,
  close,
}: {
  ctx: Desk;
  initial: Template;
  close: () => void;
}) {
  const [t, set] = useState(initial),
    [q, search] = useState(""),
    [drag, start] = useState(-1);
  const list = ctx.catalog.items.filter(
    (x) =>
      x.status === "Đang theo dõi" &&
      x.kind === "Tiền tệ" &&
      x.nature !== "Khác" &&
      !t.columns.some((c) => c.code === x.code) &&
      fold(x.name + " " + x.code).includes(fold(q)),
  );
  const move = (i: number, j: number) => {
    if (i < 0 || j < 0 || j >= t.columns.length) return;
    const a = t.columns.slice();
    a.splice(j, 0, ...a.splice(i, 1));
    set({ ...t, columns: a });
    start(-1);
  };
  const p = ctx.book.periods.find((c) => !c.deleted),
    sample = ctx.book.people[0];
  let preview = "";
  try {
    verifyTemplate(t, ctx.catalog.items);
    const r = compute(
      sample,
      p?.inputs.find((x) => x.id === sample.id) ?? {
        id: sample.id,
        days: 26,
        sales: 0,
        kpi: 0,
        overtime: 0,
        commission: 0,
        other: 0,
        advance: 0,
        product: 0,
        deduction: 0,
      },
      t.format % 2 ? (p?.standard ?? 26) : t.days,
      ctx.book.policies[0],
      t,
      ctx.catalog.items,
      ctx.book.settings.round,
    );
    preview =
      r.issue ||
      "Thử với " + sample.name + " · Thực lĩnh " + money(r.net) + " đ";
  } catch (e) {
    preview = (e as Error).message;
  }
  return (
    <Form
      wide
      title="Thiết kế mẫu bảng lương"
      close={close}
      save={() => ctx.send({ op: "template", data: t })}
    >
      <div className="rk-grid">
        <Field
          name="Tên mẫu"
          value={t.name}
          on={(name) => set({ ...t, name })}
        />
        <Field
          name="Cách tính"
          value={formats[t.format]}
          options={formats}
          on={(s) => set({ ...t, format: formats.indexOf(s) })}
        />
        <Field
          name="Đơn vị"
          value={t.unit}
          options={units}
          on={(unit) => set({ ...t, unit: unit as Template["unit"] })}
        />
        <Field
          name="Vị trí"
          value={t.job}
          options={["", ...new Set(ctx.book.people.map((e) => e.job))]}
          on={(job) => set({ ...t, job })}
        />
        {!(t.format % 2) && (
          <Field
            name="Công chuẩn"
            value={t.days}
            on={(s) => set({ ...t, days: +s })}
          />
        )}
        <Tick
          name="Đang áp dụng"
          value={t.active}
          on={(active) => set({ ...t, active })}
        />
      </div>
      <details>
        <summary>Chọn riêng nhân viên · {t.staff.length || "Tất cả"}</summary>
        <div className="rk-grid">
          {ctx.book.people.map((e) => (
            <Tick
              key={e.id}
              name={e.name}
              value={t.staff.includes(e.id)}
              on={(v) =>
                set({
                  ...t,
                  staff: v
                    ? [...t.staff, e.id]
                    : t.staff.filter((s) => s !== e.id),
                })
              }
            />
          ))}
        </div>
      </details>
      <h3>Khoản bổ sung và dòng tổng</h3>
      <p>
        Lương, công, bảo hiểm, thuế và các nguồn đã nhập được tính tự động. Chỉ
        thêm khoản mới. Kéo dòng hoặc dùng mũi tên để đổi thứ tự.
      </p>
      <div className="rk-grid">
        <Field name="Tìm trong danh mục" value={q} on={search} />
        <label className="rk-field">
          Chọn để thêm
          <select
            value=""
            onChange={(e) => {
              const x = list.find((y) => y.code === e.target.value);
              if (x)
                set({
                  ...t,
                  columns: [
                    { code: x.code, label: x.name, formula: "", show: true },
                    ...t.columns,
                  ],
                });
            }}
          >
            <option value="">+ {list.length} khoản bằng tiền</option>
            {list.map((x) => (
              <option key={x.code} value={x.code}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {t.columns.map((col, i) => {
        const standard = standardColumns.some((x) => x.code === col.code);
        const change = (v: Partial<typeof col>) =>
          set({
            ...t,
            columns: t.columns.map((x) => (x === col ? { ...col, ...v } : x)),
          });
        return (
          <div
            className="rk-tools rk-row"
            key={col.code}
            draggable
            onDragStart={() => start(i)}
            onDragEnd={() => start(-1)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => move(drag, i)}
          >
            <GripVertical />
            <input
              aria-label={"Tên " + col.code}
              value={col.label}
              onChange={(e) => change({ label: e.target.value })}
            />
            {!standard && (
              <input
                aria-label={"Công thức " + col.code}
                placeholder="=LUONG_CO_BAN*0.01"
                value={col.formula}
                onChange={(e) => change({ formula: e.target.value })}
              />
            )}
            <Tick name="In" value={col.show} on={(show) => change({ show })} />
            <button
              aria-label="Lên"
              disabled={!i}
              onClick={() => move(i, i - 1)}
            >
              ↑
            </button>
            <button
              aria-label="Xuống"
              disabled={i === t.columns.length - 1}
              onClick={() => move(i, i + 1)}
            >
              ↓
            </button>
            {!standard && (
              <button
                aria-label="Bỏ khoản"
                onClick={() =>
                  set({ ...t, columns: t.columns.filter((x) => x !== col) })
                }
              >
                <Trash2 />
              </button>
            )}
          </div>
        );
      })}
      <p className="rk-note">{preview}</p>
    </Form>
  );
}
export function Templates({ ctx }: { ctx: Desk }) {
  const [t, edit] = useState<Template>();
  return (
    <>
      <h2>Mẫu của công ty</h2>
      <div className="rk-cards">
        {ctx.book.templates
          .filter((t) => !t.deleted)
          .map((t) => (
            <article key={t.id}>
              <h3>{t.name}</h3>
              <p>
                {t.unit} · {t.columns.length} dòng ·{" "}
                {t.active ? "Đang dùng" : "Đã tắt"}
              </p>
              <div className="rk-tools">
                <button onClick={() => edit(t)}>Thiết kế</button>
                <button
                  onClick={() =>
                    edit({ ...t, name: t.name + " (bản sao)", id: unique() })
                  }
                >
                  <Copy />
                  Nhân bản
                </button>
                <button
                  aria-label="Xóa mẫu"
                  onClick={() => ctx.send({ op: "binTemplate", id: t.id })}
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          ))}
      </div>
      <h2>Thư viện mẫu</h2>
      <div className="rk-cards">
        {formats.map((f, i) => (
          <article key={f}>
            <small>MẪU 0{i + 1}</small>
            <h3>{f}</h3>
            <p>
              {i % 2 ? "Lấy công chuẩn của kỳ" : "Số công chuẩn đặt trên mẫu"}
              {[2, 3].includes(i)
                ? " · lương theo bậc"
                : i >= 4
                  ? " · có mục làm thêm và phụ cấp"
                  : ""}
            </p>
            <button
              onClick={() =>
                edit({ ...freshTemplate(i, unique()), name: f + " · mới" })
              }
            >
              <Plus />
              Dùng mẫu
            </button>
          </article>
        ))}
      </div>
      {t && <Builder ctx={ctx} initial={t} close={() => edit(undefined)} />}
    </>
  );
}

export function Setup({ ctx }: { ctx: Desk }) {
  const b = ctx.book,
    [page, go] = useState(0),
    [p, set] = useState<Policy>(b.policies[0] ?? reference),
    [s, save] = useState<Config>(b.settings),
    [net, input] = useState(10000000);
  const names = [
    "Kỳ và thang lương",
    "Thuế TNCN",
    "Bảo hiểm",
    "Phụ cấp",
    "Khấu trừ",
    "Biểu mẫu",
    "Hiển thị và nhắc việc",
    "Phân quyền",
  ];
  function numeric(
    k: "limits" | "rates" | "insurance" | "employer" | "caps" | "scale",
    i: number,
    label: string,
  ) {
    const mult = ["rates", "insurance", "employer"].includes(k) ? 100 : 1;
    return (
      <Field
        key={k + i}
        name={label}
        value={p[k][i] / mult}
        step={1 / mult}
        on={(s) =>
          set({
            ...p,
            [k]: p[k].map((n, j) => (i === j ? Math.round(+s * mult) : n)),
          })
        }
      />
    );
  }
  const lines = page === 3 ? "allowances" : "deductions";
  return (
    <>
      <div className="rk-tools">
        {names.map((x, i) => (
          <button aria-pressed={page === i} key={x} onClick={() => go(i)}>
            {x}
          </button>
        ))}
      </div>
      <section className="rk-card">
        <h2>{names[page]}</h2>
        {page < 5 && (
          <>
            <p>
              Thông số minh họa, cần Kế toán xác nhận trước khi dùng thật. Kỳ đã
              tính giữ bản chụp riêng.
            </p>
            <div className="rk-grid">
              <label className="rk-field">
                Xem phiên bản
                <select
                  value={b.policies.indexOf(p)}
                  onChange={(e) => set(b.policies[+e.target.value])}
                >
                  <option disabled value={-1}>
                    Đang sửa
                  </option>
                  {b.policies.map((v, i) => (
                    <option key={i} value={i}>
                      {formatMonth(v.from)} · {v.source}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                name="Có hiệu lực từ"
                value={p.from}
                type="month"
                on={(from) => set({ ...p, from })}
              />
              <Field
                name="Căn cứ / ghi chú"
                value={p.source}
                on={(source) => set({ ...p, source })}
              />
            </div>
          </>
        )}
        {page === 0 && (
          <>
            <div className="rk-grid">
              <Field
                name="Lương cơ sở tham chiếu"
                value={p.baseSalary}
                on={(v) => set({ ...p, baseSalary: +v })}
              />
              <Field
                name="Số kỳ mỗi tháng · 1–4"
                value={p.periods}
                on={(v) => set({ ...p, periods: +v })}
              />
              <Field
                name="Gói chuyển kế toán"
                value={p.transfer}
                options={["Gộp chung", "Tách theo đơn vị"]}
                on={(v) => set({ ...p, transfer: v as Policy["transfer"] })}
              />
              <Tick
                name="Chấp nhận tiền làm thêm"
                value={p.ot}
                on={(ot) => set({ ...p, ot })}
              />
            </div>
            <h3>Thang lương</h3>
            <div className="rk-grid">
              {p.scale.map((_, i) => numeric("scale", i, "Bậc " + (i + 1)))}
            </div>
            <button
              disabled={p.scale.length >= 10}
              onClick={() =>
                set({ ...p, scale: [...p.scale, p.scale.at(-1)! + 1000000] })
              }
            >
              Thêm bậc
            </button>
          </>
        )}
        {page === 1 && (
          <>
            <div className="rk-grid">
              <Field
                name="Giảm trừ bản thân"
                value={p.self}
                on={(v) => set({ ...p, self: +v })}
              />
              <Field
                name="Mỗi người phụ thuộc"
                value={p.dependent}
                on={(v) => set({ ...p, dependent: +v })}
              />
              <Field
                name="Thuế cố định (%)"
                step={0.01}
                value={p.fixedTax / 100}
                on={(v) => set({ ...p, fixedTax: Math.round(+v * 100) })}
              />
              <Tick
                name="Thuế cố định trên toàn bộ thu nhập"
                value={p.flatGross}
                on={(flatGross) => set({ ...p, flatGross })}
              />
            </div>
            {p.rates.map((_, i) => (
              <div className="rk-grid" key={i}>
                {i < 4 ? (
                  numeric("limits", i, "Bậc " + (i + 1) + " đến (đ)")
                ) : (
                  <p>Trên mức cuối</p>
                )}
                {numeric("rates", i, "Thuế suất (%)")}
              </div>
            ))}
            <div className="rk-note">
              <Field
                name="Thử quy đổi thu nhập sau thuế (không gồm BH và giảm trừ)"
                value={net}
                on={(v) => input(+v)}
              />
              Trước thuế ·{" "}
              {Number.isSafeInteger(net) &&
              net >= 0 &&
              net <= 99999999999 &&
              p.rates.every((r) => r >= 0 && r < 10000) &&
              p.limits.every(Number.isSafeInteger)
                ? money(grossFromNet(net, p))
                : "—"}{" "}
              đ
            </div>
          </>
        )}
        {page === 2 && (
          <>
            {["BHXH", "BHYT", "BHTN"].map((k, i) => (
              <div key={k}>
                <h3>{k}</h3>
                <div className="rk-grid">
                  {numeric("insurance", i, "Nhân viên (%)")}
                  {numeric("employer", i, "Công ty (%)")}
                  {numeric("caps", i, "Trần căn cứ (đ)")}
                </div>
              </div>
            ))}
            <Tick
              name="Vẫn đóng khi thiếu từ 14 ngày công"
              value={p.insureLongLeave}
              on={(insureLongLeave) => set({ ...p, insureLongLeave })}
            />
          </>
        )}
        {(page === 3 || page === 4) && (
          <>
            <p>Áp dụng theo đơn vị và vị trí. Dùng * cho mọi vị trí.</p>
            {p[lines].map((r, i) => {
              const change = (v: Partial<typeof r>) =>
                set({
                  ...p,
                  [lines]: p[lines].map((x, j) =>
                    i === j ? { ...r, ...v } : x,
                  ),
                });
              return (
                <div className="rk-tools" key={i}>
                  <Field
                    name="Đơn vị"
                    options={units}
                    value={r.unit}
                    on={(v) => change({ unit: v as Employee["unit"] })}
                  />
                  <Field
                    name="Vị trí"
                    value={r.job}
                    options={["*", ...new Set(b.people.map((e) => e.job))]}
                    on={(job) => change({ job })}
                  />
                  <Field
                    name="Số tiền"
                    value={r.amount}
                    on={(v) => change({ amount: +v })}
                  />
                  <Tick
                    name="Áp dụng"
                    value={r.active}
                    on={(active) => change({ active })}
                  />
                  <button
                    onClick={() =>
                      set({ ...p, [lines]: p[lines].filter((x) => x !== r) })
                    }
                  >
                    Bỏ
                  </button>
                </div>
              );
            })}
            <button
              onClick={() =>
                set({
                  ...p,
                  [lines]: [
                    ...p[lines],
                    { unit: "VinaKIN", job: "*", active: true, amount: 0 },
                  ],
                })
              }
            >
              Thêm khoản
            </button>
          </>
        )}
        {page === 5 && (
          <>
            <div className="rk-grid">
              {Object.entries({
                title: "Tiêu đề phiếu",
                manager: "Người phụ trách",
                signature: "Chữ ký",
                paymentLabel: "Tên bảng chi",
                exportLabel: "Tên báo cáo",
                sender: "Email mẫu @example.test",
                emailTitle: "Chủ đề thư",
                personalNote: "Ghi chú trên phiếu",
              }).map(([k, v]) => (
                <Field
                  name={v}
                  key={k}
                  value={String(s[k as keyof Config])}
                  on={(v) => save({ ...s, [k]: v })}
                />
              ))}
            </div>
            <label className="rk-field">
              Nội dung thư · {"{{period_name}}"} tự điền tháng
              <textarea
                rows={3}
                value={s.emailBody}
                onChange={(e) => save({ ...s, emailBody: e.target.value })}
              />
            </label>
            <Tick
              name="Cho phép nhân viên in hoặc lưu PDF với phiếu mới"
              value={s.allowPrint !== false}
              on={(allowPrint) => save({ ...s, allowPrint })}
            />
            <Tick
              name="Hiện thương hiệu trên phiếu"
              value={s.logo}
              on={(logo) => save({ ...s, logo })}
            />
            <p className="rk-note">
              {s.emailBody.replaceAll("{{period_name}}", "12/2026")}
            </p>
          </>
        )}
        {page === 6 && (
          <>
            <div className="rk-grid">
              <Field
                name="Ngân sách mỗi bảng"
                value={s.budget}
                on={(v) => save({ ...s, budget: +v })}
              />
              <Field
                name="Mật độ dòng"
                value={s.density}
                options={["Rộng", "Vừa", "Gọn"]}
                on={(v) => save({ ...s, density: v as Config["density"] })}
              />
              <Field
                name="Làm tròn tiền theo công"
                value={s.round}
                options={["Gần nhất", "Lên", "Xuống"]}
                on={(v) => save({ ...s, round: v as Config["round"] })}
              />
              <Field
                name="Số lẻ phần trăm · 0–3"
                value={s.digits}
                on={(v) => save({ ...s, digits: +v })}
              />
            </div>
            {Object.entries({
              negative: "Đặt chênh lệch âm trong ngoặc",
              remind: "Nhắc phiếu chưa xác nhận",
              insuranceReminder: "Nhắc thiếu lương đóng BH",
              allowFormula: "Hiện công thức khoản bổ sung trên phiếu mới",
              protect: "Mở phiếu bằng mã thử trong 5 phút",
            }).map(([k, v]) => (
              <Tick
                key={k}
                name={v}
                value={!!s[k as keyof Config]}
                on={(x) => save({ ...s, [k]: x })}
              />
            ))}
          </>
        )}
        {page === 7 ? (
          <>
            <p>
              Quyền do máy chủ phòng thử cấp. Chế độ xem một máy cho phép đổi
              vai để tập thao tác.
            </p>
            {Object.entries(actors).map(([role, name]) => (
              <p key={role}>
                <b>{name}</b> ·{" "}
                {Object.entries(operations)
                  .filter(([op]) =>
                    can(role as Desk["role"], op as Action["op"]),
                  )
                  .map(([, label]) => label)
                  .join(", ")}
              </p>
            ))}
          </>
        ) : (
          <div className="rk-tools">
            <button
              className="p-primary"
              disabled={ctx.busy}
              onClick={() =>
                ctx.send(
                  page < 5
                    ? { op: "policy", data: p }
                    : { op: "settings", data: s },
                )
              }
            >
              {page < 5 ? "Lưu phiên bản" : "Lưu thiết lập"}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
