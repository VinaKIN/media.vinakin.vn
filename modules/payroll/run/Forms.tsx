import { useState, type ReactNode } from "react";
import { SlipIdentity, SlipTable } from "./SlipTable";
import { Panel } from "../Panels";
import { type Desk, money, units } from "./ledger";
import {
  type Book,
  type Employee,
  type Action,
  type Cycle,
  type Input,
  sources,
} from "./model";
import { effective, formatMonth, dateVN, mailText, address } from "./book";
import { Upload, clipboard } from "./Upload";
import { parseText } from "../../../shared/data/logic/sheet";
import { summary } from "./ledger";
import {
  inputRows,
  editable,
  preview,
  standardDays,
  downloadTemplate,
} from "./excel";
import { FileSpreadsheet, Download } from "lucide-react";
export function Field({
  name,
  value,
  on,
  type,
  options,
  step,
  disabled = false,
  hint,
}: {
  name: string;
  value: string | number;
  on: (s: string) => void;
  type?: string;
  options?: readonly string[];
  step?: number;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <label className="rk-field">
      {name}
      {options ? (
        <select
          disabled={disabled}
          value={value}
          onChange={(e) => on(e.target.value)}
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {o || "Tất cả"}
            </option>
          ))}
        </select>
      ) : (
        <input
          disabled={disabled}
          type={type ?? (typeof value === "number" ? "number" : "text")}
          step={step}
          placeholder={hint}
          value={Number.isNaN(value) ? "" : value}
          onChange={(e) => on(e.target.value)}
        />
      )}
    </label>
  );
}
export function Tick({
  name,
  value,
  on,
}: {
  name: string;
  value: boolean;
  on: (v: boolean) => void;
}) {
  return (
    <label className="rk-check">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => on(e.target.checked)}
      />
      {name}
    </label>
  );
}
export function Form({
  title,
  children,
  close,
  save,
  label = "Lưu",
  disabled = false,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  save: () => Promise<unknown>;
  label?: string;
  disabled?: boolean;
  wide?: boolean;
}) {
  const [dirty, mark] = useState(false),
    [leaving, ask] = useState(false);
  const dismiss = () => {
    if (!busy) {
      if (dirty) ask(true);
      else close();
    }
  };
  const [busy, set] = useState(false),
    [error, warn] = useState("");
  return (
    <Panel
      title={title}
      close={dismiss}
      wide={wide}
      footer={
        <>
          {error ? <span role="alert">{error}</span> : <span />}
          <button disabled={busy} onClick={dismiss}>
            Hủy
          </button>
          <button
            disabled={busy || disabled}
            className="p-primary"
            onClick={async () => {
              set(true);
              try {
                if (await save()) close();
                else warn("Chưa lưu được. Kiểm tra nội dung và thử lại.");
              } catch (e) {
                warn((e as Error).message);
              } finally {
                set(false);
              }
            }}
          >
            {busy ? "Đang lưu…" : label}
          </button>
        </>
      }
    >
      <div onChangeCapture={() => mark(true)}>{children}</div>
      {leaving && (
        <Panel
          compact
          title="Bỏ thay đổi chưa lưu?"
          close={() => ask(false)}
          footer={
            <>
              <button onClick={() => ask(false)}>Tiếp tục sửa</button>
              <button onClick={close}>Bỏ thay đổi</button>
            </>
          }
        >
          <p>Dữ liệu đã nhập trong cửa sổ này chưa được lưu.</p>
        </Panel>
      )}
    </Panel>
  );
}
export function Ask({
  title,
  close,
  save,
  topics,
}: {
  topics?: string[];
  title: string;
  close: () => void;
  save: (reason: string) => Promise<unknown>;
}) {
  const [s, set] = useState(""),
    [topic, pickTopic] = useState("");
  const prefix = topic ? "[" + topic + "] " : "",
    max = 500 - prefix.length;
  return (
    <Form
      title={title}
      close={close}
      label={title}
      save={() => save(prefix + s.trim())}
      disabled={s.trim().length < 4 || s.length > max}
    >
      {topics && (
        <label className="rk-field">
          Khoản cần kiểm tra
          <select value={topic} onChange={(e) => pickTopic(e.target.value)}>
            <option value="">Toàn bộ phiếu</option>
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      <label className="rk-field">
        Nội dung · 4–{max} ký tự{" "}
        {s.length > max ? "· Cần rút gọn nội dung" : ""}
        <textarea
          data-first
          rows={4}
          value={s}
          maxLength={max}
          onChange={(e) => set(e.target.value)}
        />
      </label>
    </Form>
  );
}
export function Create({
  ctx,
  adjust,
  copy,
  close,
  created,
}: {
  ctx: Desk;
  adjust?: Cycle;
  copy?: Cycle;
  close: () => void;
  created: (b: Book) => void;
}) {
  const { book: b, send } = ctx,
    t = b.templates.filter((t) => t.active && !t.deleted);
  const next = new Date(
    (b.periods
      .map((c) => c.month)
      .sort()
      .at(-1) ?? "2026-11") + "-01T00:00:00Z",
  );
  next.setUTCMonth(next.getUTCMonth() + 1);
  const [a, set] = useState<Extract<Action, { op: "create" }>>({
    op: "create",
    month: adjust?.month ?? next.toISOString().slice(0, 7),
    seq: adjust?.seq ?? 1,
    name: adjust ? "Điều chỉnh " + adjust.name : "",
    job: adjust?.job ?? copy?.job ?? "",
    contract: adjust?.contract ?? copy?.contract ?? "",
    unit: adjust?.unit ?? copy?.unit ?? "VinaKIN",
    kind: adjust?.kind ?? copy?.kind ?? "Chi tiết",
    template: adjust?.template ?? copy?.template ?? t[0]?.id ?? "",
    standard: adjust?.standard ?? copy?.standard ?? 26,
    report: adjust?.report ?? copy?.report ?? true,
    adjusts: adjust?.id ?? "",
  });
  const p = effective(b, a.month),
    layout = t.find((x) => x.id === a.template);
  return (
    <Form
      title={adjust ? "Tạo kỳ điều chỉnh" : "Tạo kỳ lương"}
      label="Tạo kỳ"
      close={close}
      disabled={!p || !layout}
      save={async () => {
        const book = await send({
          ...a,
          name:
            a.name.trim() ||
            "Lương tháng " +
              formatMonth(a.month) +
              " · Kỳ " +
              a.seq +
              " · " +
              a.unit,
        });
        if (book) created(book);
        return book;
      }}
    >
      {copy && (
        <p>
          Sao chép cấu hình từ {copy.name}. Công và thu nhập của kỳ mới để
          trống.
        </p>
      )}
      {adjust && (
        <p>
          Giữ nguyên bảng gốc. Khi khóa, kỳ này thay bảng gốc trong báo cáo. Đối
          chiếu và chi chênh lệch riêng.
        </p>
      )}
      <div className="rk-grid">
        <Field
          name="Tháng"
          type="month"
          disabled={!!adjust}
          value={a.month}
          on={(month) => set({ ...a, month, seq: 1 })}
        />
        <Field
          name="Kỳ trong tháng"
          disabled={!!adjust}
          value={String(a.seq)}
          options={Array.from({ length: p?.periods ?? 1 }, (_, i) =>
            String(i + 1),
          )}
          on={(s) => set({ ...a, seq: +s })}
        />
        <Field
          name="Tên bảng"
          value={a.name}
          hint={"Lương tháng " + formatMonth(a.month)}
          on={(name) => set({ ...a, name })}
        />
        <Field
          name="Đơn vị"
          disabled={!!adjust}
          value={a.unit}
          options={units}
          on={(s) => set({ ...a, unit: s as Employee["unit"] })}
        />
        <Field
          name="Vị trí áp dụng"
          disabled={!!adjust}
          value={a.job ?? ""}
          options={["", ...new Set(b.people.map((e) => e.job))]}
          on={(job) => set({ ...a, job })}
        />
        <Field
          name="Hợp đồng áp dụng"
          disabled={!!adjust}
          value={a.contract ?? ""}
          options={["", "Chính thức", "Thử việc", "Học việc"]}
          on={(s) => set({ ...a, contract: s as Employee["contract"] })}
        />
        <label className="rk-field">
          Mẫu bảng
          <select
            value={a.template}
            onChange={(e) => set({ ...a, template: e.target.value })}
          >
            {t.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <Field
          name="Số công chuẩn"
          disabled={!layout || layout.format % 2 === 0}
          value={layout && layout.format % 2 === 0 ? layout.days : a.standard}
          on={(s) => set({ ...a, standard: +s })}
        />
        <Field
          name="Kiểu bảng"
          options={["Chi tiết", "Tổng hợp"]}
          value={a.kind}
          on={(s) => set({ ...a, kind: s as Cycle["kind"] })}
        />
        <Tick
          name="Tính vào báo cáo"
          value={a.report}
          on={(report) => set({ ...a, report })}
        />
      </div>
      <p>
        {p
          ? "Thông số áp dụng từ " + formatMonth(p.from) + " · " + p.source
          : "Chưa có thông số cho tháng này."}
      </p>
    </Form>
  );
}
export function InputForm({
  ctx,
  c,
  line,
  close,
  onCalculated,
}: {
  ctx: Desk;
  c: Cycle;
  line?: Input;
  close: () => void;
  onCalculated: () => void;
}) {
  const hr = ctx.role === "hr",
    keys = editable(ctx.role),
    standard = standardDays(ctx.book, c);
  const [x, set] = useState(line),
    [text, paste] = useState(""),
    [automatic, toggle] = useState(true);
  const ready = !hr && !x && c.status > 0,
    run = ready && automatic;
  let lines: Input[] = [],
    error = "",
    result: Cycle | undefined;
  if (x) lines = [x];
  else if (text.trim()) {
    try {
      lines = inputRows(parseText(text), c, ctx.role, standard);
      if (!hr) {
        result = preview(ctx.book, c, ctx.catalog, lines);
        const bad = result.rows.find((r) => r.issue);
        if (bad)
          error = "Chưa thể tính · " + bad.employee.id + " · " + bad.issue;
      }
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const changed = lines.filter((row) => {
    const previous = c.inputs.find((i) => i.id === row.id);
    return keys.some((k) => row[k] !== previous?.[k]);
  });
  async function save() {
    const saved = await ctx.send(
      hr
        ? {
            op: "attendance",
            period: c.id,
            lines: lines.map(({ id, days }) => ({ id, days })),
          }
        : { op: run ? "importPay" : "inputs", period: c.id, lines },
    );
    if (saved && run) onCalculated();
    return saved;
  }
  return (
    <Form
      title={
        x
          ? "Cập nhật · " + c.staff.find((e) => e.id === x.id)?.name
          : "Nhập từ Excel hoặc CSV"
      }
      close={close}
      save={save}
      wide={!x}
      label={
        x
          ? "Lưu thay đổi"
          : run
            ? "Lưu và tính lương"
            : "Lưu " + lines.length + " dòng"
      }
      disabled={!lines.length || !!error || ctx.busy}
    >
      {c.status === 2 && !run && (
        <p className="rk-error">
          Lưu dữ liệu sẽ bỏ kết quả tạm tính. Cần tính lại trước khi trình.
        </p>
      )}
      {x ? (
        <div className="rk-grid">
          {keys.map((k) => (
            <Field
              key={k}
              name={sources[k] + (hr ? " · bước 0,25" : " (đ)")}
              step={hr ? 0.25 : 1}
              value={x[k]}
              on={(s) => set({ ...x, [k]: s === "" ? NaN : +s })}
            />
          ))}
        </div>
      ) : (
        <div className="px-import">
          <div className="px-source">
            <div>
              <FileSpreadsheet />
              <div>
                <b>
                  {hr ? "Mẫu ngày công" : "Mẫu dữ liệu lương"} ·{" "}
                  {formatMonth(c.month)}
                </b>
                <small>
                  Kỳ {c.seq} · {c.staff.length} nhân viên · {standard} công
                  chuẩn
                </small>
              </div>
            </div>
            <button
              type="button"
              onClick={() => downloadTemplate(c, ctx.role, standard)}
            >
              <Download />
              Tải mẫu Excel
            </button>
          </div>
          <p>
            Điền các ô xanh nhạt trên trang đầu.{" "}
            {hr
              ? "Nhập ngày công theo bước 0,25."
              : "Nhập tiền bằng đồng, kể cả làm thêm và KPI. Doanh số chỉ là căn cứ tính."}{" "}
            Ô trống giữ giá trị cũ, số 0 đưa khoản về 0.
          </p>
          <div className="px-loading">
            <Upload valuesOnly onRows={(rows) => paste(clipboard(rows))} />
            <label className="rk-field">
              Hoặc dán bảng có tiêu đề
              <textarea
                rows={3}
                placeholder={
                  "Mã nhân viên;" +
                  (hr ? "Ngày công" : "KPI;Tạm ứng") +
                  "\nNV01;" +
                  (hr ? "25,5" : "500000;0")
                }
                value={text}
                onChange={(e) => paste(e.target.value)}
              />
            </label>
          </div>
          {error && (
            <p className="rk-error" role="alert">
              {error}
            </p>
          )}
          {ready ? (
            <Tick
              name="Tự tính toàn kỳ sau khi lưu"
              value={automatic}
              on={toggle}
            />
          ) : (
            !hr && (
              <p className="px-message">
                Kỳ chưa chốt công. Bạn có thể xem tạm tính và lưu đầu vào. Nhân
                sự cần chốt công trước khi tính chính thức.
              </p>
            )
          )}
          {!error && lines.length > 0 && (
            <>
              <div className="px-stats" role="status">
                <span>
                  {lines.length} dòng hợp lệ · {changed.length} thay đổi
                </span>
                {result && (
                  <b>
                    Tạm tính thực lĩnh cả kỳ · {money(summary(result.rows).net)}{" "}
                    đ
                  </b>
                )}
              </div>
              <div className="vpay-import">
                <strong>
                  {lines.length - changed.length} dòng không đổi ·{" "}
                  {c.staff.length - lines.length} người ngoài lô nhập
                </strong>
                {keys.map((k) => {
                  const delta = changed.reduce(
                    (sum, r) =>
                      sum +
                      (k === "days" ? Math.round(r[k] * 100) : r[k]) -
                      (k === "days"
                        ? Math.round(
                            (c.inputs.find((i) => i.id === r.id)?.[k] ?? 0) *
                              100,
                          )
                        : (c.inputs.find((i) => i.id === r.id)?.[k] ?? 0)),
                    0,
                  );
                  return delta !== 0 ? (
                    <span key={k}>
                      {sources[k]} {delta > 0 ? "+" : ""}
                      {money(k === "days" ? delta / 100 : delta)}{" "}
                      {k === "days" ? "công" : "đ"}
                    </span>
                  ) : null;
                })}
                <small>
                  {!changed.length ? "Không có dữ liệu mới. " : ""}
                  {hr
                    ? "Đối chiếu thay đổi ngày công trước khi lưu."
                    : "Từng cột thể hiện chênh lệch đầu vào, không cộng thành thực nhận."}
                </small>
              </div>
              <div className="rk-table px-review">
                <table>
                  <thead>
                    <tr>
                      <th>Nhân viên</th>
                      <th>Thay đổi</th>
                      <th>Công</th>
                      {!hr && (
                        <>
                          <th>Thu nhập</th>
                          <th>Khấu trừ</th>
                          <th>Tạm ứng</th>
                          <th>Thực lĩnh</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((row) => {
                      const old = c.inputs.find((i) => i.id === row.id);
                      const diff = keys.filter((k) => row[k] !== old?.[k]);
                      const calc = result?.rows.find(
                        (r) => r.employee.id === row.id,
                      );
                      return (
                        <tr key={row.id}>
                          <td>
                            <b>{c.staff.find((e) => e.id === row.id)?.name}</b>
                            <small>{row.id}</small>
                          </td>
                          <td>
                            {diff.length
                              ? diff.map((k) => (
                                  <div key={k}>
                                    {sources[k]} · {money(old?.[k] ?? 0)} →{" "}
                                    {money(row[k])}
                                  </div>
                                ))
                              : "Không đổi"}
                          </td>
                          <td>{money(row.days)}</td>
                          {calc && (
                            <>
                              <td>{money(calc.gross)}</td>
                              <td>{money(calc.deduct)}</td>
                              <td>{money(row.advance)}</td>
                              <td className="px-net">{money(calc.net)}</td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </Form>
  );
}
export function Release({
  ctx,
  c,
  close,
}: {
  ctx: Desk;
  c: Cycle;
  close: () => void;
}) {
  const people = c.staff.filter((e) => !c.slips.some((s) => s.person === e.id));
  const ready = people.filter((e) => address(ctx.book, c, e.id)),
    missing = people.filter((e) => !address(ctx.book, c, e.id));
  const [unit, by] = useState(""),
    [preview, pick] = useState(ready[0]?.id ?? ""),
    [test, trial] = useState(false);
  const [ids, set] = useState(ready.map((e) => e.id)),
    [at, time] = useState(""),
    [checkedAt, checkTime] = useState(() => Date.now()),
    [due, day] = useState(() =>
      dateVN(new Date(Date.now() + 7 * 86400000).toISOString()),
    );
  const group = ready.filter((e) => !unit || e.unit === unit);
  const timestamp = Date.parse(at + "+07:00");
  const scheduleError =
    at && (!Number.isFinite(timestamp) || timestamp <= checkedAt)
      ? "Chọn giờ hẹn trong tương lai hoặc để trống để gửi ngay."
      : due &&
          due <
            (at ? at.slice(0, 10) : dateVN(new Date(checkedAt).toISOString()))
        ? "Hạn xác nhận phải từ ngày gửi phiếu trở đi."
        : "";
  const person = ids.includes(preview) ? preview : ids[0];
  const sample = c.rows.find((r) => r.employee.id === person);
  const render = (text: string) =>
    mailText(ctx.book, c, person, due, "[mã phiếu sau khi phát hành]", text);
  return (
    <Form
      title="Phát hành phiếu lương"
      label={at ? "Hẹn giờ mẫu" : "Phát hành " + ids.length + " phiếu"}
      close={close}
      disabled={!ids.length || !due || !!scheduleError}
      save={() =>
        ctx.send({
          op: "publish",
          period: c.id,
          people: ids,
          at: at ? new Date(timestamp).toISOString() : "",
          due,
        })
      }
    >
      <p>Chỉ phát hành trong phòng thử. Không gửi thư ra ngoài.</p>
      <div className="rk-grid">
        <Field name="Hạn xác nhận" type="date" value={due} on={day} />
        <Field
          name="Hẹn giờ Việt Nam · để trống gửi ngay"
          type="datetime-local"
          value={at}
          on={(value) => {
            time(value);
            checkTime(Date.now());
          }}
        />
      </div>
      {scheduleError && (
        <p role="alert" className="rk-error">
          {scheduleError}
        </p>
      )}
      {at && (
        <p>
          Phiếu đến hạn tự chuyển khi cửa sổ Kế toán đang mở và đã đóng biểu
          mẫu. Nếu đóng ứng dụng, mở lại hoặc chọn “Phát hành đến hạn”.
        </p>
      )}
      <div className="rk-tools">
        <b>
          Đã chọn {ids.length}/{people.length} người
        </b>
        <select
          aria-label="Đơn vị nhận"
          value={unit}
          onChange={(e) => {
            const u = e.target.value;
            by(u);
            set(ready.filter((e) => !u || e.unit === u).map((e) => e.id));
          }}
        >
          <option value="">Toàn công ty</option>
          {Array.from(new Set(ready.map((e) => e.unit))).map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <button onClick={() => set(group.map((e) => e.id))}>Chọn tất cả</button>
        <button onClick={() => set([])}>Bỏ chọn</button>
      </div>
      {missing.length > 0 && (
        <p role="alert">
          Thiếu email · {missing.map((e) => e.name).join(", ")}. Cập nhật trong
          Hồ sơ tính lương rồi phát hành riêng.
        </p>
      )}
      {group.map((e) => (
        <Tick
          key={e.id}
          name={e.name + " · " + address(ctx.book, c, e.id)}
          value={ids.includes(e.id)}
          on={(v) => set(v ? [...ids, e.id] : ids.filter((id) => id !== e.id))}
        />
      ))}
      {sample && (
        <section className="rk-note">
          <label className="rk-field">
            Xem trước theo người nhận
            <select value={person} onChange={(e) => pick(e.target.value)}>
              {people
                .filter((e) => ids.includes(e.id))
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
            </select>
          </label>
          <b>{render(ctx.book.settings.emailTitle)}</b>
          <p style={{ whiteSpace: "pre-wrap" }}>
            {render(ctx.book.settings.emailBody)}
          </p>
          <details>
            <summary>Kiểm tra phiếu trước khi phát hành</summary>
            <SlipIdentity c={c} r={sample} />
            <SlipTable key={sample.employee.id} r={sample} />
          </details>
          <button onClick={() => trial(true)}>Gửi thử cho tôi</button>
          {test && (
            <Panel title="Hộp thư thử của Kế toán" close={() => trial(false)}>
              <h3>{render(ctx.book.settings.emailTitle)}</h3>
              <p>{render(ctx.book.settings.emailBody)}</p>
              <p>Chỉ hiển thị tại đây. Không gửi email ra ngoài.</p>
            </Panel>
          )}
        </section>
      )}
    </Form>
  );
}
