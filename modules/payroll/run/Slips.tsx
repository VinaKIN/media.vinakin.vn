import { useState, useEffect } from "react";
import { fold } from "../logic/catalog";
import { Printer, Eye, EyeOff } from "lucide-react";
import { type Cycle, type Result, type Slip } from "./model";
import { type Desk, money } from "./ledger";
import { Panel } from "../Panels";
import { formatMonth } from "./book";
import { Ask } from "./Forms";
import { lines } from "../logic/public-sample";
function Detail({ r, formula }: { r: Result; formula: boolean }) {
  const { employee: e, input: x } = r;
  const values: Record<string, string | number> = {
    CHI_TIEU: e.target,
    TONG_DOANH_SO: x.sales,
    TI_LE_HOAN_THANH: e.target
      ? ((100 * x.sales) / e.target).toLocaleString("vi-VN", {
          maximumFractionDigits: 2,
        }) + "%"
      : "—",
    LUONG_CHUC_DANH: r.wage,
    PHU_CAP: r.allowance,
    LUONG_HIEU_SUAT: x.kpi,
    "BHXH + BHYT + BHTN": r.insurance,
    SO_CONG_CHUAN: r.standard,
    TONG_CONG_DI_LAM_THUC_TE_THEO_NGAY: x.days,
    HOA_HONG_B2C: x.commission,
    CONG_THU_NHAP_KHAC: x.other,
    GIAM_TRU_KHAC: r.otherDed,
    TONG_THU_NHAP: r.gross,
    THUE_TNCN: r.tax,
    THUC_LINH: r.net,
  };
  const byName: Record<string, string | number> = {
    "Mã nhân sự": e.id,
    "Tên nhân sự": e.name,
    "Tên vị trí": e.job,
    "Tổng các khoản giảm trừ": r.deduct - r.tax,
    "Thu nhập trước thuế TNCN": r.gross - r.deduct + r.tax,
  };
  for (const v of r.extras) if (v.show) values[v.code] = v.amount;
  const pair = (name: string, value: string | number) => (
    <div className="rk-pair" key={name}>
      <span>{name}</span>
      <b>{typeof value === "number" ? money(value) : value}</b>
    </div>
  );
  return (
    <>
      <h3>Thu nhập và khấu trừ · đồng</h3>
      {formula && (
        <div className="rk-note">
          <code>
            LUONG_CHUC_DANH · Lương áp dụng × {x.days} / {r.standard}
          </code>
          <br />
          <code>THUC_LINH · TONG_THU_NHAP − TONG_KHAU_TRU − TAM_UNG</code>
        </div>
      )}
      {pair("Lương theo công · " + x.days + "/" + r.standard, r.wage)}
      {pair("Phụ cấp", r.allowance)}
      {pair("Hiệu suất", x.kpi)}
      {pair("Sản phẩm", x.product)}
      {pair("Làm thêm", x.overtime)}
      {pair("Hoa hồng", x.commission)}
      {pair("Thu nhập khác", x.other)}
      {r.extras
        .filter((v) => v.show)
        .map((v) => (
          <div key={v.code}>
            {pair(v.kind + " · " + v.name, v.amount)}
            {formula && (
              <code>
                {v.code} · {v.formula || "Theo nguồn dữ liệu"}
              </code>
            )}
          </div>
        ))}
      {r.extras.some((v) => !v.show) &&
        pair(
          "Khoản gộp khác (thu trừ chi)",
          r.extras
            .filter((v) => !v.show)
            .reduce(
              (n, v) => n + (v.kind === "Thu nhập" ? 1 : -1) * v.amount,
              0,
            ),
        )}
      {pair("Tổng thu nhập", r.gross)}
      {pair("Bảo hiểm", r.insurance)}
      {pair("Thuế TNCN", r.tax)}
      {pair("Khấu trừ khác", r.otherDed)}
      {pair("Tổng trừ trước tạm ứng", r.deduct)}
      {pair("Tạm ứng", x.advance)}
      <div className="rk-note">
        <b>
          {money(r.gross)} − {money(r.deduct)} − {money(x.advance)} ={" "}
          {money(r.net)} đ
        </b>
      </div>
      <details>
        <summary>Giải thích bảo hiểm và thuế</summary>
        {r.insParts.map((n, i) => pair(["BHXH", "BHYT", "BHTN"][i], n))}
        {pair("Giảm trừ gia cảnh", r.relief)}
        {pair("Căn cứ thuế lũy tiến", r.taxable)}
        {r.bands.map((n, i) => pair("Thuế bậc " + (i + 1), n))}
        {pair("Thuế " + e.tax.toLowerCase(), r.tax)}
      </details>
      <details>
        <summary>Đối chiếu {lines.length} dòng VinaKIN</summary>
        <p>Dấu — chỉ khoản chưa được phân bổ hoặc chưa có nguồn.</p>
        {lines.map(([label, key]) =>
          pair(label, values[key] ?? byName[label] ?? "—"),
        )}
      </details>
    </>
  );
}
export function SlipView({
  ctx,
  c,
  r,
  close,
}: {
  ctx: Desk;
  c: Cycle;
  r: Result;
  close: () => void;
}) {
  const s = c.slips.find((v) => v.person === r.employee.id),
    own = ctx.role === "employee",
    settings = { ...ctx.book.settings, ...s?.presentation };
  const [ask, set] = useState(false),
    [formulas, showFormulas] = useState(false),
    respond =
      !!s && !s.obsolete && ["Chờ xác nhận", "Đã phản hồi"].includes(s.state);
  return (
    <Panel
      side
      title={"Phiếu lương · " + formatMonth(c.month)}
      close={close}
      footer={
        <>
          {own && s && (
            <>
              {settings.allowPrint !== false && (
                <button
                  onClick={async () => {
                    if (
                      await ctx.send({ op: "print", period: c.id, slip: s.id })
                    )
                      window.print();
                  }}
                >
                  <Printer />
                  In / PDF
                </button>
              )}
              {respond && (
                <>
                  <button onClick={() => set(true)}>Khiếu nại</button>
                  <button
                    className="p-primary"
                    onClick={async () => {
                      if (
                        await ctx.send({
                          op: "accept",
                          period: c.id,
                          slip: s.id,
                        })
                      )
                        close();
                    }}
                  >
                    Xác nhận phiếu
                  </button>
                </>
              )}
            </>
          )}
          {!own && <button onClick={close}>Đóng</button>}
        </>
      }
    >
      <div
        className="rk-slip"
        data-print={own && settings.allowPrint === false ? "off" : "on"}
      >
        {settings.logo && <small>VinaKIN · {c.name}</small>}
        <h2>{settings.title}</h2>
        <h3>
          {r.employee.name} · {r.employee.id}
        </h3>
        <p>
          {r.employee.unit} · {r.employee.job}
        </p>
        <div className="rk-total">
          Thực lĩnh <strong>{money(r.net)} đ</strong>
        </div>
        {s && (
          <>
            <p>
              {s.state} · Hạn {s.due.split("-").reverse().join("/")}
            </p>
            {s.obsolete && (
              <p className="rk-error">
                Kỳ này đã được điều chỉnh. Phiếu chỉ để tra cứu.
              </p>
            )}
            {s.thread?.length ? (
              s.thread.map((m, i) => (
                <p key={i} className="rk-note">
                  <small>{new Date(m.at).toLocaleString("vi-VN")}</small>
                  {m.from === "finance" ? "Kế toán" : "Thắc mắc"} · {m.text}
                </p>
              ))
            ) : (
              <>
                {s.question && (
                  <p className="rk-note">Thắc mắc · {s.question}</p>
                )}
                {s.answer && <p className="rk-note">Kế toán · {s.answer}</p>}
              </>
            )}
          </>
        )}
        {(!own || s?.allowFormula) && (
          <button
            className="rk-permalink"
            aria-pressed={formulas}
            onClick={() => showFormulas(!formulas)}
          >
            {formulas ? "Ẩn công thức" : "Hiển thị công thức"}
          </button>
        )}
        <Detail r={r} formula={formulas && (!own || !!s?.allowFormula)} />
        {own && s && (
          <a
            className="rk-permalink"
            href={ctx.home + "?tab=run&as=employee&slip=" + s.id}
          >
            Liên kết riêng của phiếu
          </a>
        )}
        <p>{s?.note ?? settings.personalNote}</p>
        <p>
          {settings.signature} · {settings.manager || "VinaKIN"}
        </p>
        <small>Dữ liệu giả định · Không dùng để chi trả</small>
      </div>
      {ask && s && (
        <Ask
          title="Gửi khiếu nại"
          close={() => set(false)}
          save={(reason) =>
            ctx.send({ op: "dispute", period: c.id, slip: s.id, reason })
          }
        />
      )}
    </Panel>
  );
}
export function Mine({
  ctx,
  unlock,
  locked,
}: {
  ctx: Desk;
  unlock: () => void;
  locked: boolean;
}) {
  const periods = ctx.book.periods;
  const years = [...new Set(periods.map((c) => c.month.slice(0, 4)))]
    .sort()
    .reverse();
  const linked = new URLSearchParams(location.search).get("slip");
  const linkedPeriod = periods.find((c) => c.slips[0]?.id === linked);
  const wanted = new URLSearchParams(location.search).get("year") ?? "";
  const [query, search] = useState(""),
    [status, filter] = useState(""),
    [profile, details] = useState(false);
  const [year, select] = useState(
      linkedPeriod?.month.slice(0, 4) ??
        (years.includes(wanted) ? wanted : years[0]),
    ),
    [id, view] = useState(""),
    [visible, show] = useState(false);
  useEffect(() => {
    function hide() {
      if (document.hidden) {
        show(false);
        view("");
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  const me = ctx.book.people[0];
  const list = periods
    .filter(
      (c) =>
        c.month.startsWith(year) &&
        (!linked || c === linkedPeriod) &&
        (!status || status === c.slips[0].state) &&
        fold(c.name + " " + c.month).includes(fold(query)),
    )
    .sort((a, b) => b.month.localeCompare(a.month));
  const current = list.find((c) => c.id === id),
    max = Math.max(1, ...list.map((c) => c.rows[0]?.net ?? 0));
  async function open(c: Cycle, s: Slip) {
    if (locked) {
      unlock();
      return;
    }
    if (await ctx.send({ op: "open", period: c.id, slip: s.id })) view(c.id);
  }
  return (
    <>
      <div className="rk-tools">
        {me && (
          <button aria-pressed={profile} onClick={() => details(!profile)}>
            Thông tin nhân sự
          </button>
        )}
        <input
          type="search"
          placeholder="Lọc nhanh theo kỳ…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Trạng thái phiếu"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          {Array.from(new Set(periods.map((c) => c.slips[0].state))).map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
        {linked && <a href={ctx.home + "?tab=run&as=employee"}>Tất cả phiếu</a>}
        {!linked && (
          <label>
            Năm{" "}
            <select value={year} onChange={(e) => select(e.target.value)}>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        )}
        <button onClick={() => (locked ? unlock() : show(!visible))}>
          {visible && !locked ? <EyeOff /> : <Eye />}
          {locked ? "Mở khóa" : visible ? "Ẩn số tiền" : "Hiện số tiền"}
        </button>
        <span>
          {list.length} phiếu · Chỉ tài khoản {ctx.book.people[0]?.id}
        </span>
      </div>
      {profile && me && (
        <div className="rk-card">
          <h2>
            {me.name} · {me.id}
          </h2>
          <p>
            {me.job} · {me.unit} · {me.contract}
          </p>
          <p>{me.insured ? "Tham gia bảo hiểm" : "Chưa tham gia bảo hiểm"}</p>
        </div>
      )}
      {list[0] && (
        <div className="rk-card">
          <small>PHIẾU GẦN NHẤT TRONG BỘ LỌC</small>
          <h3>{list[0].name}</h3>
          <div className="rk-tools">
            {[
              ["Thực lĩnh", list[0].rows[0]?.net],
              ["Bảo hiểm", list[0].rows[0]?.insurance],
              ["Thuế TNCN", list[0].rows[0]?.tax],
            ].map(([label, n]) => (
              <span key={label}>
                {label} ·{" "}
                <b>
                  {visible && !locked && typeof n === "number"
                    ? money(n) + " đ"
                    : "••••"}
                </b>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="rk-cards">
        {list.map((c) => {
          const s = c.slips[0],
            r = c.rows[0];
          return (
            <article key={c.id}>
              <small>
                {s.obsolete ? "Đã điều chỉnh" : s.state}
                {s.reminders ? " · Đã nhắc " + s.reminders + " lần" : ""}
              </small>
              <h2>{c.name}</h2>
              <strong>
                {r && visible ? money(r.net) + " đ" : "••• ••• đ"}
              </strong>
              {r && visible && <progress value={r.net} max={max} />}
              <p>Hạn xác nhận · {s.due.split("-").reverse().join("/")}</p>
              <button className="p-primary" onClick={() => open(c, s)}>
                {locked ? "Mở khóa phiếu" : "Xem phiếu"}
              </button>
            </article>
          );
        })}
      </div>
      {!list.length && (
        <p>
          {linked
            ? "Không tìm thấy phiếu của bạn."
            : "Chưa có phiếu được phát hành trong năm."}
        </p>
      )}
      {current?.rows[0] && !locked && (
        <SlipView
          ctx={ctx}
          c={current}
          r={current.rows[0]}
          close={() => view("")}
        />
      )}
    </>
  );
}
