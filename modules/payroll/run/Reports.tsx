import { useState } from "react";
import { sameScopeBudget } from "../logic/overview";
import { Star, CalendarClock, Download } from "lucide-react";
import { type Desk, closed, summary, money, units } from "./ledger";
import { type Result, type Cycle, reports, actors } from "./model";
import { formatMonth } from "./book";
import { SlipView } from "./Slips";
import { Form, Field } from "./Forms";
import { download } from "../../teamspace/Forms";
import { fold } from "../logic/catalog";

export function Reports({
  ctx,
  initialIndex = 0,
  scope = "",
}: {
  ctx: Desk;
  initialIndex?: number;
  scope?: string;
}) {
  const { book: b, role } = ctx,
    edit = role === "finance",
    all = closed(b),
    years = [...new Set(all.map((c) => c.month.slice(0, 4)))].sort().reverse();
  const [year, set] = useState(
      all.find((c) => c.id === scope)?.month.slice(0, 4) ?? years[0] ?? "2026",
    ),
    [only, restrict] = useState(scope),
    [index, go] = useState(initialIndex),
    [unit, by] = useState("VinaKIN"),
    [q, search] = useState(""),
    [pick, open] = useState<{ c: Cycle; r: Result }>(),
    [day, schedule] = useState(0),
    [email, to] = useState("baocao@example.test");
  const list = all
    .filter((c) => c.month.startsWith(year) && (!only || only === c.id))
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((c) => ({
      c,
      rows: c.rows.filter(
        (r) =>
          (unit === "VinaKIN" || unit === r.employee.unit) &&
          fold(r.employee.id + " " + r.employee.name).includes(fold(q)),
      ),
    }))
    .filter((x) => x.rows.length);
  const rows = list.flatMap((a) => a.rows),
    sum = summary(rows),
    s = b.schedules.find((x) => x.index === index);
  const moneyDelta = (n: number) =>
    n < 0 && b.settings.negative ? "(" + money(-n) + ")" : money(n);
  const grouped = [1, 4, 7].includes(index);
  const headings = [
    ["Nhân viên", "Kỳ", "Thu nhập", "Tổng trừ", "Ứng", "Thực lĩnh"],
    ["Kỳ", "Số người", "Thu nhập", "Thuế", "BH", "Thực lĩnh"],
    ["Nhân viên", "Kỳ", "Theo công", "Phụ cấp", "KPI", "Thu khác"],
    ["Nhân viên", "Kỳ", "Thu nhập", "BH công ty", "Chi phí"],
    ["Kỳ", "Trạng thái", "Thực lĩnh", "Phiếu", "Đã xác nhận"],
    ["Nhân viên", "Kỳ", "Công", "Lương", "Thuế", "Thực lĩnh"],
    ["Nhân viên", "Kỳ", "Trước ứng", "Đã trừ ứng", "Còn nhận"],
    ["Kỳ", "Ngân sách", "Chi phí lọc", "Còn lại", "Sử dụng"],
  ][index];
  const lines = list
    .flatMap(({ c, rows }) =>
      (grouped ? [rows[0]] : rows).map((r) => {
        const t = summary(rows),
          emp = r.employee.name,
          period = formatMonth(c.month) + " · " + c.seq;
        const slips = c.slips.filter((s) =>
          rows.some((r) => r.employee.id === s.person),
        );
        const plan = sameScopeBudget(c, unit, q);
        const data = [
          [emp, period, r.gross, r.deduct, r.input.advance, r.net],
          [period, String(rows.length), t.gross, t.tax, t.insurance, t.net],
          [
            emp,
            period,
            r.wage,
            r.allowance,
            r.input.kpi,
            r.gross - r.wage - r.allowance - r.input.kpi,
          ],
          [emp, period, r.gross, r.company, r.gross + r.company],
          [
            period,
            c.adjusts ? "Đối chiếu" : c.paid ? "Đã chi mẫu" : "Chưa chi",
            t.net,
            String(slips.filter((x) => x.state !== "Hẹn giờ").length),
            String(slips.filter((x) => x.state === "Đã xác nhận").length),
          ],
          [emp, period, String(r.input.days), r.wage, r.tax, r.net],
          [emp, period, r.net + r.input.advance, r.input.advance, r.net],
          [
            period,
            plan ??
              (q.trim() || (unit !== "VinaKIN" && unit !== c.unit)
                ? "Khác phạm vi"
                : "Chưa cấu hình"),
            t.cost,
            plan !== undefined ? plan - t.cost : "—",
            plan !== undefined
              ? ((100 * t.cost) / plan).toFixed(b.settings.digits) + "%"
              : "—",
          ],
        ][index];
        return { data, c, r };
      }),
    )
    .filter((x) => index !== 6 || x.r.input.advance);
  const max = Math.max(1, ...list.map((x) => summary(x.rows).cost));
  const [period, detail] = useState("");
  return (
    <>
      <div className="rk-tools">
        {reports.map((label, i) => (
          <button
            key={i}
            aria-pressed={i === index}
            onClick={() => {
              go(i);
              detail("");
            }}
          >
            {b.stars.includes(i) && <Star />}
            {label}
          </button>
        ))}
      </div>
      <div className="rk-card">
        <div className="rk-tools">
          <h2>{reports[index]}</h2>
          <select
            aria-label="Năm"
            value={year}
            onChange={(e) => {
              set(e.target.value);
              restrict("");
              detail("");
            }}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
          <select
            aria-label="Kỳ báo cáo"
            value={only}
            onChange={(e) => {
              restrict(e.target.value);
              detail("");
            }}
          >
            <option value="">Mọi kỳ đã khóa</option>
            {all
              .filter((c) => c.month.startsWith(year))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · Kỳ {c.seq}
                </option>
              ))}
          </select>
          <select
            aria-label="Đơn vị"
            value={unit}
            onChange={(e) => by(e.target.value)}
          >
            {units.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
          <input
            type="search"
            placeholder="Tìm nhân viên"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {edit && (
            <>
              <button
                aria-pressed={b.stars.includes(index)}
                onClick={() => ctx.send({ op: "star", index })}
              >
                <Star />
                Yêu thích
              </button>
              <button
                onClick={() => {
                  schedule(s?.day ?? 1);
                  to(s?.email ?? "baocao@example.test");
                }}
              >
                <CalendarClock />
                {s ? "Ngày " + s.day : "Hẹn báo cáo"}
              </button>
              {s && (
                <button onClick={() => ctx.send({ op: "unschedule", index })}>
                  Bỏ lịch
                </button>
              )}
              <button
                disabled={!lines.length}
                onClick={async () => {
                  if (await ctx.send({ op: "export", period: lines[0].c.id }))
                    download(b.settings.exportLabel + "-" + reports[index], [
                      headings,
                      ...lines.map((x) => x.data.map(String)),
                    ]);
                }}
              >
                <Download />
                Excel
              </button>
            </>
          )}
        </div>
        <p>
          Chỉ kỳ đã khóa và được chọn báo cáo. Kỳ điều chỉnh thay kỳ gốc. Tạm
          ứng lấy theo khoản đã trừ trong kỳ.
        </p>
        {index === 7 &&
          (q.trim() ||
            list.some(({ c }) => unit !== "VinaKIN" && unit !== c.unit)) && (
            <p role="status">
              Không so chi phí đã lọc với ngân sách khác phạm vi. Bỏ lọc nhân
              viên và chọn toàn bộ đơn vị để đối chiếu.
            </p>
          )}
        <h3>
          Chi phí công ty ·{" "}
          {sum.cost === 0 && !list.length
            ? "Chưa có dữ liệu"
            : money(sum.cost) + " đ"}
        </h3>
        {list.map(({ c, rows }) => (
          <div className="rk-bar" key={c.id}>
            <span>{formatMonth(c.month)}</span>
            <progress max={max} value={summary(rows).cost} />
            <b>{money(summary(rows).cost)}</b>
          </div>
        ))}
      </div>
      <div className="rk-table">
        <table>
          <thead>
            <tr>
              {headings.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ c, r, data }) => (
              <tr key={c.id + r.employee.id}>
                {data.map((v, i) => (
                  <td key={i}>
                    {i === 0 ? (
                      <button
                        onClick={() =>
                          grouped ? detail(c.id) : open({ c, r })
                        }
                      >
                        {v}
                      </button>
                    ) : typeof v === "number" ? (
                      moneyDelta(v)
                    ) : (
                      v
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!lines.length && <p>Không có dữ liệu phù hợp.</p>}
      </div>
      {grouped &&
        list
          .filter((x) => x.c.id === period)
          .map(({ c, rows }) => (
            <div key={c.id} className="rk-tools">
              {rows.map((r) => (
                <button key={r.employee.id} onClick={() => open({ c, r })}>
                  {r.employee.name} · {money(r.net)}
                </button>
              ))}
            </div>
          ))}
      {pick && <SlipView ctx={ctx} {...pick} close={() => open(undefined)} />}
      {!!day && (
        <Form
          title="Lịch báo cáo mẫu"
          close={() => schedule(0)}
          save={() => ctx.send({ op: "schedule", index, day, email })}
        >
          <p>Lưu lịch nhắc trong phòng thử. Không gửi thư.</p>
          <Field
            name="Ngày hàng tháng (1–28)"
            value={day}
            on={(s) => schedule(Math.max(1, Math.min(28, +s)))}
          />
          <Field name="Email @example.test" value={email} on={to} />
        </Form>
      )}
    </>
  );
}
export function History({ ctx }: { ctx: Desk }) {
  const b = ctx.book,
    [q, search] = useState("");
  return (
    <>
      {ctx.role === "finance" && (
        <>
          <h2>Thùng rác</h2>
          <div className="rk-tools">
            {b.templates
              .filter((t) => t.deleted)
              .map((t) => (
                <button
                  key={t.id}
                  onClick={() => ctx.send({ op: "binTemplate", id: t.id })}
                >
                  Khôi phục · {t.name}
                </button>
              ))}
            {b.periods
              .filter((c) => c.deleted)
              .map((c) => (
                <button
                  key={c.id}
                  onClick={() => ctx.send({ op: "bin", period: c.id })}
                >
                  Khôi phục · {c.name}
                </button>
              ))}
            {!b.periods.some((c) => c.deleted) &&
              !b.templates.some((t) => t.deleted) &&
              "Thùng rác trống"}
          </div>
        </>
      )}
      <div className="rk-tools">
        <h2>Nhật ký thao tác</h2>
        <input
          type="search"
          placeholder="Lọc thao tác hoặc vai trò"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="rk-table">
        <table>
          <thead>
            <tr>
              <th>Lần lưu</th>
              <th>Thời điểm</th>
              <th>Vai trò</th>
              <th>Thao tác</th>
              <th>Kỳ</th>
            </tr>
          </thead>
          <tbody>
            {b.logs
              .filter((l) =>
                fold(l.op + " " + actors[l.role]).includes(fold(q)),
              )
              .map((l) => (
                <tr key={l.revision}>
                  <td>#{l.revision}</td>
                  <td>{new Date(l.at).toLocaleString("vi-VN")}</td>
                  <td>{actors[l.role]}</td>
                  <td>{l.op}</td>
                  <td>
                    {b.periods.find((c) => c.id === l.period)?.name ?? "—"}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {!b.logs.length && <p>Chưa có thao tác mới.</p>}
      </div>
    </>
  );
}
