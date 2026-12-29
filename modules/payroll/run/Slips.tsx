import { useState, useEffect, useRef } from "react";
import { fold } from "../logic/catalog";
import { Printer, Eye, EyeOff, Ellipsis } from "lucide-react";
import { type Cycle, type Result, type Slip } from "./model";
import { type Desk, money } from "./ledger";
import { Panel } from "../Panels";
import { formatMonth } from "./book";
import { Ask } from "./Forms";
import { SlipIdentity, SlipTable } from "./SlipTable";

export function SlipView({
  ctx,
  c,
  r,
  close,
  visible = true,
}: {
  ctx: Desk;
  c: Cycle;
  r: Result;
  close: () => void;
  visible?: boolean;
}) {
  const s = c.slips.find((v) => v.person === r.employee.id),
    own = ctx.role === "employee",
    settings = { ...ctx.book.settings, ...s?.presentation };
  const [ask, set] = useState(false),
    [formulas, showFormulas] = useState(false),
    [masked, mask] = useState(!visible),
    [info, showInfo] = useState(false),
    [menu, more] = useState(false),
    options = useRef<HTMLDivElement>(null),
    sheet = useRef<HTMLDivElement>(null),
    canPrint =
      own && !!s && settings.allowPrint !== false && !masked && !r.issue,
    canExplain = !own || !!s?.allowFormula,
    respond =
      !!s && !s.obsolete && ["Chờ xác nhận", "Đã phản hồi"].includes(s.state);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (!options.current?.contains(e.target as Node)) more(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);
  const go = (end: boolean) => {
    const box = sheet.current?.querySelector<HTMLElement>(".rk-statement");
    if (box) {
      box.scrollTop = end ? box.scrollHeight : 0;
      box.focus({ preventScroll: true });
    }
    more(false);
  };
  const heading = (
    <>
      <SlipIdentity c={c} r={r} />
      <button
        type="button"
        className="rk-mask"
        title={masked ? "Hiện số tiền" : "Ẩn số tiền"}
        aria-label={masked ? "Hiện số tiền" : "Ẩn số tiền"}
        onClick={() => {
          mask(!masked);
          showFormulas(false);
        }}
      >
        {masked ? <Eye /> : <EyeOff />}
        <span>{masked ? "Hiện số" : "Ẩn số"}</span>
      </button>
      <div
        className="rk-slip-options"
        ref={options}
        onKeyDown={(e) => {
          if (menu && e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            more(false);
            options.current?.querySelector("button")?.focus();
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) more(false);
        }}
      >
        <button
          type="button"
          className="p-icon"
          aria-label="Tùy chọn phiếu lương"
          aria-expanded={menu}
          onClick={() => more(!menu)}
        >
          <Ellipsis />
        </button>
        {menu && (
          <div className="rk-slip-menu">
            <button onClick={() => go(false)}>Đầu phiếu</button>
            <button onClick={() => go(true)}>Đến thu nhập thực nhận</button>
            {canExplain && (
              <button
                disabled={masked}
                aria-pressed={formulas}
                onClick={() => {
                  showFormulas(!formulas);
                  more(false);
                }}
              >
                {formulas ? "Ẩn công thức" : "Hiển thị công thức"}
              </button>
            )}
            <button
              onClick={() => {
                more(false);
                showInfo(true);
              }}
            >
              Thông tin và phản hồi
            </button>
            {own && s && (
              <a href={ctx.home + "?tab=run&as=employee&slip=" + s.id}>
                Liên kết riêng của phiếu
              </a>
            )}
          </div>
        )}
      </div>
    </>
  );
  return (
    <Panel
      wide
      title={"Phiếu lương · " + formatMonth(c.month)}
      heading={heading}
      close={close}
      footer={
        <>
          <button className="rk-slip-meta" onClick={() => showInfo(true)}>
            {s
              ? s.obsolete
                ? "Đã điều chỉnh · Chỉ tra cứu"
                : s.state + " · Hạn " + s.due.split("-").reverse().join("/")
              : "Thông tin phiếu"}
            {s?.thread?.length || s?.answer || s?.question
              ? " · Xem trao đổi"
              : ""}
          </button>
          {own && s && (
            <>
              {settings.allowPrint !== false && (
                <button
                  disabled={!canPrint}
                  title={
                    masked ? "Hiện số tiền trước khi in" : "In phiếu lương"
                  }
                  onClick={async () => {
                    if (
                      canPrint &&
                      (await ctx.send({
                        op: "print",
                        period: c.id,
                        slip: s.id,
                      }))
                    )
                      window.print();
                  }}
                >
                  <Printer /> In / PDF
                </button>
              )}
              {respond && (
                <>
                  <button onClick={() => set(true)}>Khiếu nại</button>
                  <button
                    className="p-primary"
                    disabled={masked || !!r.issue}
                    title={
                      masked
                        ? "Hiện số tiền để kiểm tra trước khi xác nhận"
                        : undefined
                    }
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
      <div ref={sheet} className="rk-slip" data-print={canPrint ? "on" : "off"}>
        <div className="rk-slip-paper">
          {settings.logo && <small>VinaKIN · {c.name}</small>}
          <h2>{settings.title}</h2>
          <SlipIdentity c={c} r={r} />
        </div>
        <SlipTable r={r} masked={masked} formulas={formulas && canExplain} />
        <div className="rk-slip-paper">
          <p>{s?.note ?? settings.personalNote}</p>
          <p>
            {settings.signature} · {settings.manager || "VinaKIN"}
          </p>
          <small>Dữ liệu giả định · Không dùng để chi trả</small>
        </div>
      </div>
      {info && (
        <Panel title="Thông tin và phản hồi" close={() => showInfo(false)}>
          {settings.logo && <small>VinaKIN · {c.name}</small>}
          <h2>{settings.title}</h2>
          <p>
            {r.employee.name} · {r.employee.unit} · {r.employee.job}
          </p>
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
          <p>{s?.note ?? settings.personalNote}</p>
          <p>
            {settings.signature} · {settings.manager || "VinaKIN"}
          </p>
          <small>Dữ liệu giả định · Không dùng để chi trả</small>
        </Panel>
      )}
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
          visible={visible}
          close={() => view("")}
        />
      )}
    </>
  );
}
