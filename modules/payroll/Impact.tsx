import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Undo2,
  FileSpreadsheet,
  Layers,
  ArrowUpRight,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  CircleAlert,
  Bot,
  LockKeyhole,
  SlidersHorizontal,
} from "lucide-react";
import { sourceIds } from "./logic/exchange";
import { Panel } from "./Panels";
import { SlipTable } from "./run/SlipTable";
import { Accounting, Exchange } from "./Exchange";
import { explain } from "./logic/assistant";
import { type Catalog } from "./logic/catalog";
import {
  samplePack,
  demoShifts,
  baseRules,
  scenario,
  formatRate,
  formatCash,
  signCash,
  netChange,
  rateKey,
  scopeKeys,
  labelScope,
  sourceLabels,
  type Rules,
  type PersonView,
} from "./logic/scenario";
const tabs = [
  "Tác động",
  "Nguồn dữ liệu",
  "Phiếu lương mẫu",
  "Cảnh báo",
  "Kế toán",
  "Trợ lý",
] as const;
export type StudioTab = (typeof tabs)[number];
export function isTab(t: string | null): t is StudioTab {
  return tabs.some((k) => k === t);
}
function Trace({
  row,
  masked,
  loaded,
}: {
  row: PersonView;
  masked: boolean;
  loaded: boolean;
}) {
  const cash = (n: number) => (masked ? "••••" : formatCash(n) + " đ");
  return (
    <div className="pa-trace pa-stack">
      <div className="pa-between">
        <b>CRM · Doanh số đủ điều kiện</b>
        <strong>{cash(row.eligible)}</strong>
      </div>
      {row.orders.length === 0 && <p>Chưa có đơn trong lô.</p>}
      {row.orders.map((o) => (
        <details key={o.order}>
          <summary>
            <span>
              <ChevronRight />
              {o.order} · {o.brand} · {o.group}
            </span>
            <small className={o.eligible ? "pa-ok" : "pa-note"}>
              {o.reason}
            </small>
            <strong>{cash(o.commission)}</strong>
          </summary>
          <div className="pa-detail">
            <p>
              Trước VAT {cash(o.net)} · Phải thu {cash(o.gross)} · Đã xác nhận{" "}
              {cash(o.confirmed)}
            </p>
            {o.payments.map((r) => (
              <p key={r.ref}>
                {r.ref} ·{" "}
                {r.confirmed ? "Kế toán đã xác nhận" : "Đang chờ xác nhận"} ·{" "}
                {cash(r.value)}
              </p>
            ))}
            <p>
              {o.delivered ? "Đã giao đủ" : "Giao chưa đủ"} ·{" "}
              {o.approved ? "Đã duyệt doanh số" : "Chờ duyệt doanh số"} · Tỷ lệ
              chia {o.share}% · Hoa hồng {formatRate(o.rate)}
            </p>
            {o.eligible > 0 && (
              <b>
                {cash(o.net)} × {o.share}% × {formatRate(o.rate)} ={" "}
                {cash(o.commission)}
              </b>
            )}
            {o.adjustment > 0 && (
              <p className="pa-note">
                Đã chi {cash(o.adjustment)} · Chờ duyệt điều chỉnh, chưa trừ.
              </p>
            )}
          </div>
        </details>
      ))}
      <details>
        <summary>
          <span>
            <ChevronRight />
            Workflow · KPI
          </span>
          <strong>{row.points} điểm</strong>
        </summary>
        <div className="pa-detail">
          {row.tasks.map((t) => (
            <p key={t.work}>
              {t.work} · {t.reason} · {t.counted ? t.points : 0} điểm
            </p>
          ))}
          <p>
            {row.key
              ? labelScope(row.key) + " · Từ " + row.since
              : "Chưa cấu hình"}{" "}
            · {masked ? "••••" : row.formula}
          </p>
          <b>Hiệu suất {cash(row.kpi)}</b>
        </div>
      </details>
      <details>
        <summary>
          <span>
            <ChevronRight />
            Chấm công · {row.time?.lot ?? "Chưa bàn giao"}
          </span>
          <strong>
            {row.time?.days ?? "—"}/{row.time?.standard ?? "—"} công
          </strong>
        </summary>
        <div className="pa-detail">
          {row.time?.locked ? "Lô đã khóa" : "Thiếu lô đã khóa"} ·{" "}
          {row.time?.month} · Lương theo công{" "}
          {row.result ? cash(row.result.wage) : "Chưa tính"}
          {loaded ? (
            <p>Lô nhập chỉ có tổng công. Chưa có chi tiết từng ca.</p>
          ) : (
            <details>
              <summary>Xem 31 ngày · Ca và đơn điều chỉnh</summary>
              <small>
                Lịch minh họa · Giữ nguyên công bàn giao, không tự khấu trừ.
              </small>
              <div className="pa-daily">
                {demoShifts(row.person.id).map((d) => (
                  <div key={d.date}>
                    <b>
                      {d.date} · {d.shift}
                    </b>
                    <span>
                      {d.clock} · {d.credit} công
                    </span>
                    {d.note && <small>{d.note}</small>}
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </details>
      <details>
        <summary>
          <span>
            <ChevronRight />
            Hồ sơ · {row.person.id}
          </span>
          <strong>{row.person.job}</strong>
        </summary>
        <div className="pa-detail">
          {row.person.unit} · Lương cơ bản {cash(row.person.salary)} · Đóng bảo
          hiểm {cash(row.person.base)}
        </div>
      </details>
    </div>
  );
}
function Advice({
  row,
  old,
  masked,
  apply,
  admin,
}: {
  row: PersonView;
  old: PersonView;
  masked: boolean;
  admin: boolean;
  apply: (s: string) => void;
}) {
  const [q, ask] = useState(""),
    [sent, set] = useState("Tính hoa hồng đơn hàng");
  const answer = masked ? undefined : explain(sent, row, old);
  return (
    <div className="pa-stack">
      <div>
        <h3>
          <Bot /> Trợ lý Tiền lương
        </h3>
        <p>
          Phân loại câu hỏi trên máy · 5 nhóm câu hỏi · Không gửi dữ liệu ra
          ngoài.
        </p>
      </div>
      <div className="p-row">
        {[
          "Tính hoa hồng đơn hàng",
          "KPI làm lại",
          "Ngày công chuẩn",
          "So sánh thực lĩnh",
          "Gợi ý công thức KPI",
        ].map((x) => (
          <button key={x} aria-pressed={sent === x} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="pa-panel" aria-live="polite">
        <b>{masked ? "Số liệu đang ẩn" : sent}</b>
        <p>{answer?.text ?? "Mở số liệu để tra cứu hồ sơ mẫu."}</p>
        {answer?.draft && admin && (
          <button onClick={() => apply(answer.draft!)}>
            Xem thử gợi ý <ArrowRight />
          </button>
        )}
      </div>
      <form
        className="pa-ask"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) {
            set(q.trim());
            ask("");
          }
        }}
      >
        <input
          maxLength={160}
          aria-label="Câu hỏi cho trợ lý"
          placeholder="Ví dụ · Vì sao thực lĩnh thay đổi?"
          value={q}
          onChange={(e) => ask(e.target.value)}
        />
        <button className="p-primary" disabled={!q.trim() || masked}>
          Hỏi
        </button>
      </form>
    </div>
  );
}
export function Impact({
  catalog,
  admin,
  close,
  start,
}: {
  catalog: Catalog;
  admin: boolean;
  close: () => void;
  start: StudioTab;
}) {
  const [pack, setPack] = useState(samplePack),
    [tab, setTab] = useState<StudioTab>(start),
    [index, select] = useState(0),
    [expanded, expand] = useState(0),
    [masked, hide] = useState(true),
    [showImport, importing] = useState(false);
  const [rules, set] = useState<Rules>({ ...baseRules, rate: 200 }),
    [scope, choose] = useState("all"),
    [since, begin] = useState("2026-12-01"),
    [segment, filter] = useState("all"),
    [editing, form] = useState(false),
    [fx, draft] = useState(""),
    [loaded, load] = useState(false),
    [privacy, lock] = useState(false);
  const old = useMemo(
    () => scenario(pack, baseRules, catalog.items),
    [pack, catalog],
  );
  const view = useMemo(
    () => scenario(pack, rules, catalog.items),
    [pack, rules, catalog],
  );
  const row = view.rows[index],
    prior = old.rows[index];
  const cash = (n: number) => (masked ? "••••" : formatCash(n) + " đ"),
    delta = (n: number) => (masked ? "••••" : signCash(n) + " đ");
  const segments = [
    "all",
    "group:B2B",
    "group:B2C",
    ...new Set(pack.sales.map(rateKey)),
    ...new Set(pack.staff.map((e) => "job:" + e.job)),
  ];
  const rate =
    segment === "all"
      ? rules.rate
      : (rules.rates[segment] ??
        (segment.startsWith("brand:")
          ? rules.rates["group:" + segment.split("|").at(-1)]
          : undefined) ??
        rules.rate);
  const setRate = (n: number) =>
    set(
      segment === "all"
        ? { ...rules, rate: n }
        : { ...rules, rates: { ...rules.rates, [segment]: n } },
    );
  const scopes = [
    "all",
    ...new Set(pack.staff.flatMap((e) => scopeKeys(e).slice(0, 3))),
  ];
  const available = rules.formulas[scope];
  const formulaTrial = useMemo(
    () =>
      editing && since && since <= "2026-12-31"
        ? scenario(
            pack,
            {
              ...rules,
              starts: { ...rules.starts, [scope]: since },
              formulas: { ...rules.formulas, [scope]: fx },
            },
            catalog.items,
          )
        : undefined,
    [editing, scope, fx, rules, pack, catalog, since],
  );
  function show(t: StudioTab) {
    setTab(t);
    form(false);
    if (t === "Tác động") expand(index);
  }
  function focus(i: number) {
    select(i);
    expand(i);
  }
  function openRule(k: string, s: string) {
    choose(k);
    begin(rules.starts?.[k] ?? "2026-12-01");
    draft(s);
    form(true);
    setTab("Tác động");
  }
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("studio", tab);
    history.replaceState(history.state, "", url);
  }, [tab]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function restart() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        hide(true);
        lock(true);
        importing(false);
        form(false);
      }, 120000);
    }
    function visibility() {
      if (document.hidden) {
        hide(true);
        form(false);
        lock(true);
        importing(false);
      }
    }
    restart();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", restart);
    window.addEventListener("pointerdown", restart);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", restart);
      window.removeEventListener("pointerdown", restart);
    };
  }, []);
  const spike = view.rows.flatMap((v, i) => {
    const before = old.rows[i].result?.net,
      change = netChange(old.rows[i], v);
    return before &&
      change !== undefined &&
      Math.abs(change) * 100 >= before * 10
      ? [{ id: v.person.id, message: "Thực lĩnh thay đổi từ 10% so với mẫu" }]
      : [];
  });
  const notices = [...view.alerts, ...spike];
  const warn = notices.length;
  return (
    <Panel
      wide
      title="Mô phỏng tác động"
      close={close}
      heading={
        <>
          <div className="pa-brand">
            <Layers />
          </div>
          <div className="pa-heading">
            <h2>Mô phỏng tác động</h2>
            <small>
              Tháng 12/2026 · {loaded ? "Lô nhập thử" : "Dữ liệu mẫu"} ·{" "}
              {pack.staff.length} hồ sơ
            </small>
          </div>
          <button
            className="pa-hide"
            aria-label={masked ? "Hiện số tiền" : "Ẩn số tiền"}
            onClick={() => {
              hide(!masked);
              lock(false);
              form(false);
              importing(false);
            }}
          >
            {masked ? <Eye /> : <EyeOff />}
            <span>{masked ? "Hiện số tiền" : "Ẩn số tiền"}</span>
          </button>
        </>
      }
      footer={
        <>
          <small className="pa-caption">
            <LockKeyhole />
            Chỉ tính thử · Không sửa kỳ đã khóa
          </small>
          <button
            onClick={() => {
              set(baseRules);
              filter("all");
              choose("all");
              form(false);
            }}
          >
            <Undo2 />
            Về mức gốc
          </button>
          <button className="p-primary" onClick={close}>
            Đóng mô phỏng
          </button>
        </>
      }
    >
      <div className="pa-impact">
        {privacy && (
          <div className="pa-locked">
            <LockKeyhole />
            <h3>Đã che số liệu khi tạm rời</h3>
            <button onClick={() => lock(false)}>Quay lại bản thử</button>
          </div>
        )}
        {!privacy && (
          <>
            <div className="pa-summary">
              <div className="pa-slider">
                <div className="pa-between">
                  <label htmlFor="pa-rate">Tỷ lệ hoa hồng</label>
                  <strong>{formatRate(rate)}</strong>
                </div>
                <select
                  aria-label="Phạm vi hoa hồng"
                  value={segment}
                  onChange={(e) => filter(e.target.value)}
                >
                  {segments.map((key) => (
                    <option key={key} value={key}>
                      {key === "all" ? "Tỷ lệ chung" : labelScope(key)}
                    </option>
                  ))}
                </select>
                <input
                  type="range"
                  id="pa-rate"
                  min={0}
                  max={500}
                  step={5}
                  value={rate}
                  aria-valuetext={formatRate(rate)}
                  onChange={(e) => setRate(+e.target.value)}
                />
                <div className="pa-between">
                  <small>0%</small>
                  <small>Mẫu gốc 1,5%</small>
                  <small>5%</small>
                </div>
              </div>
              <div className="pa-total">
                <span>Hoa hồng dự kiến</span>
                <div
                  className="pa-num"
                  key={masked ? "hidden" : view.commission}
                >
                  {cash(view.commission)}
                </div>
                <strong
                  className={
                    view.commission >= old.commission ? "pa-ok" : "pa-note"
                  }
                  aria-live="polite"
                >
                  {delta(view.commission - old.commission)}{" "}
                  <small>so với mức gốc</small>
                </strong>
                <small>Doanh số đủ điều kiện · {cash(view.eligible)}</small>
              </div>
            </div>
            {segment !== "all" && (
              <small>
                Ưu tiên mức riêng theo thương hiệu và nhóm → chức danh → nhóm
                khách → chung.
              </small>
            )}
            {Object.keys(rules.rates).length > 0 && (
              <div className="p-row pa-overrides">
                {Object.entries(rules.rates).map(([k, v]) => (
                  <button
                    key={k}
                    title="Bỏ tỷ lệ riêng"
                    onClick={() => {
                      const rates = { ...rules.rates };
                      delete rates[k];
                      set({ ...rules, rates });
                    }}
                  >
                    {labelScope(k)} · {formatRate(v)} ×
                  </button>
                ))}
              </div>
            )}
            <div className="pa-tabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => show(t)}
                >
                  {t}
                  {t === "Cảnh báo" && warn > 0 && <b>{warn}</b>}
                </button>
              ))}
            </div>
            <section key={tab} className="pa-view pa-stack">
              {["Phiếu lương mẫu", "Trợ lý", "Nguồn dữ liệu"].includes(tab) && (
                <div className="pa-between">
                  <select
                    aria-label="Chọn hồ sơ thử"
                    value={index}
                    onChange={(e) => focus(+e.target.value)}
                  >
                    {pack.staff.map((e, i) => (
                      <option key={e.id} value={i}>
                        {e.id} · {masked ? e.job : e.name}
                      </option>
                    ))}
                  </select>
                  <small>
                    {row.person.unit} · {row.person.job}
                  </small>
                </div>
              )}
              {tab === "Tác động" && (
                <>
                  <div className="pa-between">
                    <b>Chênh lệch theo nhân viên</b>
                    <div className="p-row">
                      {admin && (
                        <button
                          disabled={masked}
                          onClick={() => openRule("all", rules.formulas.all)}
                        >
                          <SlidersHorizontal />
                          Công thức KPI
                        </button>
                      )}
                      <button onClick={() => show("Nguồn dữ liệu")}>
                        <FileSpreadsheet />
                        Nguồn & nhập
                      </button>
                    </div>
                  </div>
                  {editing && admin && !masked && (
                    <div className="pa-stack pa-panel">
                      <div className="pa-between">
                        <label>
                          Áp dụng cho{" "}
                          <select
                            aria-label="Phạm vi KPI"
                            value={scope}
                            onChange={(e) => {
                              const v = e.target.value;
                              choose(v);
                              begin(rules.starts?.[v] ?? "2026-12-01");
                              draft(rules.formulas[v] ?? rules.formulas.all);
                            }}
                          >
                            {scopes.map((k) => (
                              <option key={k} value={k}>
                                {labelScope(k)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <small>
                          Ưu tiên cá nhân → chức danh → đơn vị → chung
                        </small>
                      </div>
                      <div className="pa-between">
                        <label>
                          Ngày hiệu lực{" "}
                          <input
                            type="date"
                            aria-label="Ngày hiệu lực"
                            max="2026-12-31"
                            value={since}
                            onChange={(e) => begin(e.target.value)}
                          />
                        </label>
                        <small>
                          So sánh tại 31/12/2026 · Không chia tỷ lệ theo ngày.
                        </small>
                      </div>
                      {(!since || since > "2026-12-31") && (
                        <p role="alert">
                          Chọn ngày hiệu lực không sau ngày cuối kỳ thử.
                        </p>
                      )}
                      <input
                        aria-label="Công thức KPI thử"
                        maxLength={600}
                        value={fx}
                        onChange={(e) => draft(e.target.value)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const name = e.dataTransfer.getData("text/plain");
                          if (/^[A-Z_]+$/.test(name)) draft(fx + name);
                        }}
                      />
                      <div className="p-row">
                        {[
                          "DIEM_KPI",
                          "SO_CONG",
                          "CONG_CHUAN",
                          "LUONG_CO_BAN",
                          "DOANH_SO",
                          "HOA_HONG",
                        ].map((n) => (
                          <button
                            key={n}
                            draggable
                            onDragStart={(e) =>
                              e.dataTransfer.setData("text/plain", n)
                            }
                            onClick={() => draft(fx + n)}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <small>
                        Công thức trả về tiền hiệu suất. Mọi đơn giá đều là ví
                        dụ.
                      </small>
                      {formulaTrial?.rows
                        .filter((r) => r.key === scope)
                        .map((r) => (
                          <details className="pa-slip-live" key={r.person.id}>
                            <summary>
                              <span>
                                {r.person.id} · {r.points} điểm · Xem phiếu
                              </span>
                              <b>
                                {r.issues.join(" · ") ||
                                  "KPI " +
                                    cash(r.kpi) +
                                    (r.result
                                      ? " · Thực lĩnh " + cash(r.result.net)
                                      : "")}
                              </b>
                            </summary>
                            {r.result && <SlipTable r={r.result} combined />}
                          </details>
                        ))}
                      <div className="p-row">
                        {scope !== "all" && available && (
                          <button
                            onClick={() => {
                              const formulas = { ...rules.formulas };
                              delete formulas[scope];
                              const starts = { ...rules.starts };
                              delete starts[scope];
                              set({ ...rules, formulas, starts });
                              form(false);
                            }}
                          >
                            Bỏ công thức riêng
                          </button>
                        )}
                        <button onClick={() => form(false)}>Hủy</button>
                        <button
                          className="p-primary"
                          disabled={
                            !formulaTrial?.rows.some((r) => r.key === scope) ||
                            formulaTrial?.rows.some(
                              (r) => r.key === scope && r.issues.length > 0,
                            )
                          }
                          onClick={() => {
                            set({
                              ...rules,
                              starts: { ...rules.starts, [scope]: since },
                              formulas: { ...rules.formulas, [scope]: fx },
                            });
                            form(false);
                          }}
                        >
                          Dùng thử công thức
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="pa-list">
                    <div className="pa-line pa-th">
                      <span>Nhân viên</span>
                      <span>Doanh số đủ</span>
                      <span>Hoa hồng</span>
                      <span>Δ thực lĩnh</span>
                      <span />
                    </div>
                    {view.rows.map((v, i) => {
                      const diff = netChange(old.rows[i], v);
                      return (
                        <div className="pa-block" key={v.person.id}>
                          <button
                            className="pa-line"
                            aria-expanded={expanded === i}
                            onClick={() => {
                              select(i);
                              expand(expanded === i ? -1 : i);
                            }}
                          >
                            <span>
                              <b>{v.person.id}</b>
                              <small>
                                {masked ? v.person.job : v.person.name}
                              </small>
                            </span>
                            <span>{cash(v.eligible)}</span>
                            <span>{cash(v.commission)}</span>
                            <strong
                              className={
                                diff !== undefined && diff >= 0
                                  ? "pa-ok"
                                  : "pa-note"
                              }
                            >
                              {diff === undefined
                                ? "Cần kiểm tra"
                                : delta(diff)}
                            </strong>
                            <ChevronRight />
                          </button>
                          {expanded === i && (
                            <div className="pa-reveal">
                              <Trace loaded={loaded} row={v} masked={masked} />
                              <div className="pa-between">
                                <small>
                                  {v.result
                                    ? "Thực lĩnh sau mô phỏng · " +
                                      cash(v.result.net)
                                    : v.issues.join(" · ")}
                                </small>
                                <button onClick={() => show("Phiếu lương mẫu")}>
                                  Xem phiếu <ArrowUpRight />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              {tab === "Nguồn dữ liệu" && (
                <>
                  <div className="pa-between">
                    <h3>Liên kết theo mã nhân viên</h3>
                    {admin && (
                      <button
                        className="p-primary"
                        onClick={() => importing(true)}
                      >
                        <FileSpreadsheet />
                        Nhập Excel
                      </button>
                    )}
                  </div>
                  <div className="pa-channels">
                    {sourceIds.map((k) => (
                      <span key={k}>
                        {sourceLabels[k]} <b>{pack[k].length}</b>
                      </span>
                    ))}
                  </div>
                  <div className="pa-flow">
                    <span>Giao đủ & duyệt</span>
                    <ArrowRight />
                    <span>Kế toán xác nhận</span>
                    <ArrowRight />
                    <span>Hoa hồng</span>
                    <ArrowRight />
                    <span>Phiếu lương</span>
                  </div>
                  <div className="pa-flow">
                    <span>Công · {row.time?.days ?? "—"} ngày</span>+
                    <span>KPI · {row.points} điểm</span>+
                    <span>Hoa hồng {cash(row.commission)}</span>
                    <ArrowRight />
                    <span>
                      Thu nhập {row.result ? cash(row.result.gross) : "—"}
                    </span>
                    <ArrowRight />
                    <span>
                      Thực lĩnh {row.result ? cash(row.result.net) : "—"}
                    </span>
                  </div>
                  <Trace loaded={loaded} row={row} masked={masked} />
                  <p>
                    Nhận lô mẫu qua Excel. Kế toán xác nhận thu đủ theo tổng
                    phải thu, hoa hồng tính trên giá trị trước VAT. Chỉ số KPI
                    tính một lần cho mỗi việc gốc.
                  </p>
                  {loaded && (
                    <button
                      onClick={() => {
                        setPack(samplePack());
                        load(false);
                        focus(0);
                        filter("all");
                        set(baseRules);
                      }}
                    >
                      Trở về 5 nguồn mẫu
                    </button>
                  )}
                </>
              )}
              {tab === "Phiếu lương mẫu" &&
                (row.result ? (
                  <>
                    <div className="pa-between">
                      <b>Thực lĩnh dự kiến · {cash(row.result.net)}</b>
                      <button onClick={() => show("Nguồn dữ liệu")}>
                        Truy xuất nguồn <ArrowRight />
                      </button>
                    </div>
                    {masked ? (
                      <div className="pa-locked">
                        <ShieldCheck />
                        Phiếu đang ẩn
                        <button onClick={() => hide(false)}>
                          Xem số liệu mẫu
                        </button>
                      </div>
                    ) : (
                      <SlipTable key={row.person.id} r={row.result} combined />
                    )}
                    <small>
                      Giả định thử dùng hồ sơ chính thức, đóng bảo hiểm, không
                      có người phụ thuộc và thông số minh họa của kỳ.
                    </small>
                  </>
                ) : (
                  <p role="alert">{row.issues.join(" · ")}</p>
                ))}
              {tab === "Cảnh báo" && (
                <>
                  <div className="pa-between">
                    <b>{warn} điểm cần đối chiếu</b>
                    <small>Ngưỡng tham khảo · 10% thực lĩnh</small>
                  </div>
                  {!warn && (
                    <p>
                      <CheckCircle2 /> Không phát hiện chênh lệch cần kiểm tra.
                    </p>
                  )}
                  {notices.map((n, i) => (
                    <button
                      className="pa-alert"
                      key={i}
                      onClick={() => {
                        focus(view.rows.findIndex((x) => x.person.id === n.id));
                        show("Nguồn dữ liệu");
                      }}
                    >
                      <CircleAlert />
                      {n.id} · {n.message}
                      <ChevronRight />
                    </button>
                  ))}
                </>
              )}
              {tab === "Kế toán" && (
                <Accounting view={view} admin={admin} masked={masked} />
              )}
              {tab === "Trợ lý" && (
                <Advice
                  row={row}
                  old={prior}
                  masked={masked}
                  admin={admin}
                  apply={(s) => openRule("id:" + row.person.id, s)}
                />
              )}
            </section>
          </>
        )}
        {showImport && admin && (
          <Exchange
            pack={pack}
            close={() => importing(false)}
            apply={(next) => {
              setPack(next);
              set(baseRules);
              focus(0);
              filter("all");
              load(true);
              importing(false);
              hide(true);
            }}
          />
        )}
      </div>
    </Panel>
  );
}
