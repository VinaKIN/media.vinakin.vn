import { useState, useEffect, useRef } from "react";
import { figures, late, vnDay } from "../logic/overview";
import { slipRows } from "./slipRows";
import { Printer, Eye, EyeOff, Ellipsis } from "lucide-react";
import { type Cycle, type Result } from "./model";
import { type Desk, money } from "./ledger";
import { Panel } from "../Panels";
import { formatMonth } from "./book";
import { Ask, Form } from "./Forms";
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
    [confirm, approve] = useState(false),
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
                : s.state +
                  (late(s, vnDay(new Date())) ? " · Quá hạn " : " · Hạn ") +
                  s.due.split("-").reverse().join("/")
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
                    onClick={() => approve(true)}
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
        {own && !r.issue && (
          <div className="vpay-sliptop">
            <span>
              Thực nhận <b>{masked ? "••••••" : money(r.net) + " đ"}</b>
            </span>
            <span>
              Sau thuế và BH{" "}
              <b>{masked ? "••••••" : money(figures(r).post) + " đ"}</b>
            </span>
            <span>
              Ứng và trừ khác{" "}
              <b>
                {masked
                  ? "••••••"
                  : money(figures(r).extra + r.input.advance) + " đ"}
              </b>
            </span>
          </div>
        )}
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
      {confirm && s && own && respond && !masked && (
        <Form
          title="Xác nhận nội dung phiếu"
          close={() => approve(false)}
          label="Đồng ý xác nhận"
          disabled={ctx.busy}
          save={async () => {
            const result = await ctx.send({
              op: "accept",
              period: c.id,
              slip: s.id,
            });
            if (result) close();
            return result;
          }}
        >
          <p>
            {r.employee.name} · {c.name} · Thực nhận {money(r.net)} đ
          </p>
          <p>
            Bạn xác nhận đã kiểm tra nội dung phiếu. Trạng thái chi tiền được
            theo dõi riêng.
          </p>
        </Form>
      )}
      {ask && s && (
        <Ask
          title="Gửi khiếu nại"
          topics={slipRows(r, false)
            .slice(3)
            .map((v) => v.label)}
          close={() => set(false)}
          save={(reason) =>
            ctx.send({ op: "dispute", period: c.id, slip: s.id, reason })
          }
        />
      )}
    </Panel>
  );
}
