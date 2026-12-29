import { useEffect, useState } from "react";
import {
  ChevronRight,
  ArrowRight,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  Globe2,
  Pause,
  Play,
  RotateCcw,
  Layers,
  Inbox,
  UserRoundCheck,
  ClipboardList,
  BadgeCheck,
  Send,
  ScanLine,
  History,
  ChevronLeft,
} from "lucide-react";
import { Sources, Trend } from "./Dashboard";
import {
  filterRows,
  type Lead,
  type Criteria,
  start,
  change,
  flowKey,
  brands,
  actors,
  faults,
  action,
  steps,
  access,
  issues,
  tiers,
  dealer,
  type Role,
  type User,
  type Brand,
  type State,
  type Fault,
  type Case,
} from "./logic";
const guides = [
  "Cổng gửi một đề nghị xét hạng cho tài khoản đại lý hiện hữu. CRM kiểm tra dữ liệu đăng ký và tạo phiếu theo thương hiệu.",
  "Marketing kiểm tra thông tin và nhu cầu. Hồ sơ của đại lý hiện hữu được chuyển về Sale đang phụ trách.",
  "Sale xác nhận tiếp nhận yêu cầu. Xem thông báo chưa được tính là nhận việc.",
  "QLKD kiểm tra hồ sơ và đề xuất Bạc lên Vàng cho riêng thương hiệu này. Mức xét trong bài thử đã cho sẵn.",
  "Giám đốc kiểm tra đề xuất của QLKD. Duyệt xong, hạng trong CRM có hiệu lực và còn chờ cổng nhận.",
  "Gửi mã đại lý, thương hiệu, hạng và phiên bản 2 tới đúng cổng. Cổng còn lại phải giữ nguyên.",
  "So sánh mã đại lý, phiên bản và hạng trên cổng với quyết định đã duyệt trong CRM.",
  "Cổng đã xác nhận và đối soát thành công. Một lần ghi nhận cho phiên bản 2.",
];
const icons = [
  Globe2,
  Inbox,
  UserRoundCheck,
  ClipboardList,
  BadgeCheck,
  Send,
  ScanLine,
];
const reasons: Record<Fault, string> = {
  "Thành công": "Cổng phản hồi sau khi ghi nhận hạng mới.",
  "Mất kết nối":
    "Cổng chưa nhận được yêu cầu. Khôi phục đường truyền rồi gửi lại cùng mã.",
  "Mất phản hồi":
    "Cổng đã ghi hạng nhưng CRM chưa nhận biên nhận. Gửi lại cùng mã để lấy xác nhận.",
  "Sai phiên bản":
    "Cổng từ chối bản cũ. Gửi lại quyết định mới nhất rồi đối soát.",
  "Sai thương hiệu":
    "Yêu cầu gửi nhầm cổng bị chặn trước khi ghi. Sửa đích và gửi lại đúng thương hiệu.",
};
export function stateLabel(c: Case) {
  return c.fault !== "Thành công"
    ? c.fault
    : c.step === 0
      ? "Sẵn sàng thử"
      : c.step === 7
        ? "Đã đối soát"
        : c.step === 6
          ? "Đã xác nhận"
          : c.step === 5
            ? "Chờ đồng bộ"
            : c.step === 4
              ? "Chờ duyệt"
              : steps[c.step];
}
const statusClass = (c: Case) =>
  "badge " + (c.fault !== "Thành công" ? "amber" : c.step === 7 ? "green" : "");
function Compare({
  s,
  b,
  pick,
}: {
  s: State;
  b: Brand;
  pick?: (b: Brand) => void;
}) {
  return (
    <div className="compare">
      {brands.map((k) => {
        const c = s.cases[k];
        return (
          <article
            key={k}
            className={"card portal " + (b === k ? "selected" : "")}
          >
            <div className="blocktitle">
              <h3>
                <Globe2 size={18} />
                {k}
              </h3>
              <span className={statusClass(c)}>{stateLabel(c)}</span>
            </div>
            <small>
              {c.ref} · Cổng thử {k.toLowerCase()}.com
            </small>
            <div className="ranks">
              {[
                ["Ban đầu", "Bạc"],
                ["CRM", tiers[c.crm]],
                ["Trên cổng", tiers[c.web]],
              ].map(([label, val], i) => (
                <div key={i}>
                  <small>{label}</small>
                  <b className={val === "Vàng" ? "gold" : ""}>{val}</b>
                </div>
              ))}
            </div>
            <div className="flex">
              <small>
                Phiên bản {c.version} · {c.writes} lần ghi
              </small>
              {pick && (
                <button className="link push" onClick={() => pick(k)}>
                  Mở {k} <ChevronRight size={15} />
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
function Simulation({ fault, set }: { fault: Fault; set: (f: Fault) => void }) {
  return (
    <div className="modes">
      {faults.map((f) => (
        <button
          key={f}
          className={"chip " + (fault === f ? "on" : "")}
          aria-pressed={fault === f}
          onClick={() => set(f)}
        >
          {f}
        </button>
      ))}
    </div>
  );
}
function Trail({ c }: { c: Case }) {
  return (
    <ol className="trail">
      {steps.map((label, i) => {
        const Icon = icons[i];
        return (
          <li
            key={label}
            className={i === c.step ? "here" : i < c.step ? "done" : ""}
            aria-current={i === c.step ? "step" : undefined}
          >
            <i>{i < c.step ? <Check /> : <Icon />}</i>
            <b>{label}</b>
            <small>{actors[i]}</small>
          </li>
        );
      })}
    </ol>
  );
}
export function Log({ s, b, role }: { s: State; b?: Brand; role: User }) {
  const [onlyErrors, filter] = useState(false);
  const [which, pick] = useState<string>(b || "");
  const [id, detail] = useState(0);
  if (!access(role, "logs"))
    return (
      <p className="notice">
        Vai trò này chỉ xem trạng thái chung. Chi tiết đối soát dành cho Giám
        đốc và Quản trị trong bản thử.
      </p>
    );
  const lines = s.log
    .filter(
      (e) =>
        (!which || e.brand === which) &&
        (!onlyErrors || e.fault !== "Thành công"),
    )
    .reverse();
  return (
    <article className="card log">
      <div className="blocktitle">
        <h3>
          <History size={18} />
          Nhật ký đối soát
        </h3>
        <div className="tools">
          {!b && (
            <select
              aria-label="Chọn cổng"
              value={which}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Cả hai cổng</option>
              {brands.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          )}
          <label className="flex">
            <input
              type="checkbox"
              checked={onlyErrors}
              onChange={(e) => filter(e.target.checked)}
            />{" "}
            Chỉ lần lỗi
          </label>
        </div>
      </div>
      {lines.length ? (
        lines.map((e) => (
          <div key={e.id}>
            <button
              className="logline"
              onClick={() => detail(id === e.id ? 0 : e.id)}
              aria-expanded={id === e.id}
            >
              {e.fault !== "Thành công" ? (
                <AlertTriangle className="warning" />
              ) : (
                <CheckCircle2 className="success" />
              )}
              <small>{e.at}</small>
              <b>{e.brand}</b>
              <span>{e.title}</span>
              <small>{e.role}</small>
              <ChevronRight size={15} />
            </button>
            {id === e.id && (
              <div className="notice">
                Mã {e.key} · Bước {e.step + 1} · CRM {tiers[e.crm]} · Cổng{" "}
                {tiers[e.web]}
                {e.fault !== "Thành công" && <p>{reasons[e.fault]}</p>}
              </div>
            )}
          </div>
        ))
      ) : (
        <p className="blank">
          {onlyErrors
            ? "Không có lần gửi lỗi."
            : "Chưa có sự kiện. Mở một cổng để bắt đầu."}
        </p>
      )}
    </article>
  );
}
type Props = {
  fault: Fault;
  set: (f: Fault) => void;
  s: State;
  brand: Brand;
  role: User;
  pick: (b: Brand) => void;
  switchTo: (r: User) => void;
  next: (b: Brand, step: number, role: Role, f: Fault) => void;
  logs: () => void;
  openLead: () => void;
  reset: () => void;
};
export function Portal({
  fault,
  set,
  s,
  brand: b,
  role,
  pick,
  switchTo,
  next,
  logs,
  openLead,
  reset,
}: Props) {
  const c = s.cases[b],
    i = c.step,
    who = actors[i],
    error = c.fault !== "Thành công";
  const can =
    who === role ||
    ((who === "Hệ thống" || who === "Cổng") &&
      (role === "Giám đốc" ||
        role === "Quản trị" ||
        (i === 0 && role === "Marketing")));
  const seeLead =
    i > 0 &&
    role !== "Quản trị" &&
    (i >= 2 || role === "Marketing" || role === "Giám đốc");
  const pickRole =
    who === "Cổng" ? "Marketing" : who === "Hệ thống" ? "Quản trị" : who;
  return (
    <>
      <div className="rowtitle">
        <div>
          <h1>Cổng đại lý · {b}</h1>
          <p>
            {role === "Quản trị" ? c.ref : dealer + " · " + c.ref} · Luồng xét
            hạng độc lập
          </p>
        </div>
        <div className="tools">
          <button className="btn" onClick={logs}>
            <ArrowLeftRight />
            Trung tâm kết nối
          </button>
        </div>
      </div>
      <Compare s={s} b={b} pick={pick} />
      <section className="card work">
        <div className="blocktitle">
          <h3>Hành trình xét hạng</h3>
          <small>{flowKey(c, s.round)}</small>
        </div>
        <Trail c={c} />
        <div className="stepBody">
          <div>
            <small>
              {i < 7 ? "BƯỚC " + (i + 1) + " / 7 · " + who : "HOÀN TẤT"}
            </small>
            <h2>
              {error ? c.fault : i === 7 ? "Đã khớp hạng " + b : action[i]}
            </h2>
            <p>{error ? reasons[c.fault] : guides[i]}</p>
            {seeLead && (
              <button className="link" onClick={openLead}>
                Xem hồ sơ {flowKey(c, s.round)} <ArrowRight size={16} />
              </button>
            )}
          </div>
          <div className="actions">
            {i === 7 ? (
              <button className="btn" onClick={reset}>
                <RotateCcw />
                Lượt thử mới
              </button>
            ) : can ? (
              <button
                className="btn primary"
                onClick={() => next(b, i, who, error ? "Thành công" : fault)}
              >
                {error
                  ? c.fault === "Sai thương hiệu"
                    ? "Gửi lại đúng cổng"
                    : "Gửi lại cùng mã"
                  : action[i]}
                <ArrowRight />
              </button>
            ) : (
              <button className="btn" onClick={() => switchTo(pickRole)}>
                Chuyển vai {pickRole}
                <ArrowRight />
              </button>
            )}
          </div>
        </div>
        {i < 6 && !error && (
          <div className="options">
            <b>Tình huống khi gửi ở bước 6</b>
            <Simulation fault={fault} set={set} />
            <small>{reasons[fault]}</small>
          </div>
        )}
        {error && (
          <p className="notice">
            Lần gửi {c.retries} · Mã giữ nguyên khi thử lại ·{" "}
            {flowKey(c, s.round)}-H2
          </p>
        )}
      </section>
      <Log s={s} b={b} role={role} />
    </>
  );
}
export function Monitor({
  s,
  role,
  open,
}: {
  s: State;
  role: User;
  open: (b: Brand) => void;
}) {
  return (
    <>
      <div className="rowtitle">
        <div>
          <h1>Trung tâm kết nối</h1>
          <p>Theo dõi hai cổng thử · tất cả thương hiệu</p>
        </div>
      </div>
      <Compare s={s} b="GERTIO" pick={open} />
      <article className="card exceptions">
        <div className="blocktitle">
          <h3>Việc đối soát</h3>
          <span className="badge amber">{issues(s).length} lỗi</span>
        </div>
        {Object.values(s.cases).map((c) => (
          <button className="task" key={c.brand} onClick={() => open(c.brand)}>
            <ShieldCheck />
            <b>{c.brand}</b>
            <span>
              {c.fault !== "Thành công"
                ? reasons[c.fault]
                : c.step === 7
                  ? "Khớp hai bên"
                  : c.step === 0
                    ? "Chưa có yêu cầu"
                    : steps[c.step]}
            </span>
            <ChevronRight className="push" />
          </button>
        ))}
      </article>
      <Log s={s} role={role} />
    </>
  );
}
function Analysis({ data }: { data: Lead[] }) {
  const [days, period] = useState("28"),
    [filter, apply] = useState<Criteria>({}),
    [title, label] = useState("Cả kỳ");
  const active = filterRows(data, { days }),
    subset = filterRows(active, filter);
  function open(name: string, f: Criteria) {
    apply(f);
    label(name);
  }
  const count = subset.length,
    dealt = subset.filter((r) => r.stage >= 4).length;
  return (
    <>
      <div className="rowtitle">
        <div>
          <h1>Tiếp nhận và bàn giao</h1>
          <p>Số liệu theo vai trò đang xem · Đến 28/12/2026</p>
        </div>
        <div className="tools">
          {["7", "14", "28"].map((d) => (
            <button
              key={d}
              aria-pressed={d === days}
              className={"chip " + (d === days ? "on" : "")}
              onClick={() => {
                period(d);
                open("Cả kỳ", {});
              }}
            >
              {d} ngày
            </button>
          ))}
        </div>
      </div>
      <div className="charts" key={days}>
        <Trend data={active} period={Number(days)} open={open} />
        <Sources data={active} open={open} />
      </div>
      <div className="blocktitle">
        <h3>{title}</h3>
        <button className="link" onClick={() => open("Cả kỳ", {})}>
          Xem cả kỳ
        </button>
      </div>
      <div className="kpis" key={title + days}>
        {[
          ["Tổng Lead", count],
          ["Đã bàn giao", dealt],
          [
            "Tỷ lệ bàn giao",
            count
              ? ((dealt * 100) / count).toLocaleString("vi-VN", {
                  maximumFractionDigits: 1,
                }) + "%"
              : "—",
          ],
          ["Quá hạn", subset.filter((r) => r.late).length],
        ].map(([k, v]) => (
          <div className="card" key={k}>
            <small>{k}</small>
            <strong className="number">{v}</strong>
          </div>
        ))}
      </div>
      <p>Bấm ngày hoặc nguồn để xem số liệu tương ứng ở bốn thẻ bên dưới.</p>
    </>
  );
}
export function Show({ exit, data }: { exit: () => void; data: Lead[] }) {
  const [analysis, setAnalysis] = useState(false);
  const [brand, pick] = useState<Brand>("GERTIO"),
    [fault, set] = useState<Fault>("Thành công"),
    [playing, play] = useState(false),
    [hist, put] = useState([start()]);
  const state = hist[hist.length - 1],
    c = state.cases[brand],
    i = c.step,
    bad = c.fault !== "Thành công";
  function newRun() {
    play(false);
    put([start()]);
  }
  function advance() {
    if (i >= 7) return;
    const s = change(state, brand, actors[i], i, bad ? "Thành công" : fault);
    put([...hist, s]);
    if (s.cases[brand].fault !== "Thành công" || s.cases[brand].step === 7)
      play(false);
  }
  useEffect(() => {
    if (playing) {
      const handle = window.setTimeout(advance, 2350);
      return () => clearTimeout(handle);
    }
  });
  useEffect(() => {
    function leave(e: KeyboardEvent) {
      if (e.key === "Escape") exit();
    }
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [exit]);
  return (
    <div className="stage">
      <div className="stageInner">
        <div className="flex">
          <span className="flex">
            <Layers />
            VinaKIN · Trình bày
          </span>
          <button className="btn push" onClick={exit}>
            <ChevronLeft />
            Thoát trình bày
          </button>
        </div>
        {!!data.length && (
          <div className="tools">
            <button
              className={"chip " + (!analysis ? "on" : "")}
              aria-pressed={!analysis}
              onClick={() => setAnalysis(false)}
            >
              Hành trình đại lý
            </button>
            <button
              className={"chip " + (analysis ? "on" : "")}
              aria-pressed={analysis}
              onClick={() => {
                play(false);
                setAnalysis(true);
              }}
            >
              Biểu đồ Lead
            </button>
          </div>
        )}
        {analysis ? (
          <Analysis data={data} />
        ) : (
          <>
            <div className="rowtitle">
              <div>
                <h1>Hành trình đại lý {brand}</h1>
                <p>{dealer} · Phiên trình bày độc lập</p>
              </div>
              <div className="tools">
                {brands.map((b) => (
                  <button
                    key={b}
                    className={"chip " + (b === brand ? "on" : "")}
                    onClick={() => {
                      newRun();
                      pick(b);
                    }}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <Simulation
              fault={fault}
              set={(f) => {
                newRun();
                set(f);
              }}
            />
            <div className="card work">
              <div
                className="progress"
                role="progressbar"
                aria-label="Tiến độ hành trình"
                aria-valuemin={0}
                aria-valuemax={7}
                aria-valuenow={i}
              >
                <div style={{ width: (i * 100) / 7 + "%" }} />
              </div>
              <Trail c={c} />
              <div className="stepBody" aria-live="polite">
                <div>
                  <small>
                    {i === 7
                      ? "7 / 7 · HOÀN TẤT"
                      : bad
                        ? "TẠM DỪNG · CẦN XỬ LÝ"
                        : i + 1 + " / 7 · " + actors[i]}
                  </small>
                  <h2>
                    {bad
                      ? c.fault
                      : i === 7
                        ? "Đã khớp hạng Vàng trên " + brand
                        : steps[i]}
                  </h2>
                  <p>{bad ? reasons[c.fault] : guides[i]}</p>
                </div>
                <div className="tools">
                  <button
                    className="icon"
                    aria-label="Lùi một bước"
                    disabled={hist.length === 1}
                    onClick={() => {
                      play(false);
                      put(hist.slice(0, -1));
                    }}
                  >
                    <ChevronLeft />
                  </button>
                  {i < 7 ? (
                    <>
                      <button
                        className="btn primary"
                        onClick={() => {
                          if (bad) advance();
                          else play(!playing);
                        }}
                      >
                        {playing ? <Pause /> : <Play />}
                        {bad
                          ? "Gửi lại cùng mã"
                          : playing
                            ? "Tạm dừng"
                            : i
                              ? "Tiếp tục"
                              : "Chạy thử"}
                      </button>
                      <button
                        className="icon"
                        aria-label="Bước tiếp theo"
                        onClick={() => {
                          play(false);
                          advance();
                        }}
                      >
                        <ChevronRight />
                      </button>
                    </>
                  ) : (
                    <button className="btn primary" onClick={newRun}>
                      <RotateCcw />
                      Chạy lại
                    </button>
                  )}
                </div>
              </div>
            </div>
            <Compare s={state} b={brand} />
            <p>
              {state.log.at(-1)?.title || "Bấm Chạy thử để theo dõi từng bước."}{" "}
              · {c.writes} lần ghi trên {brand}
            </p>
          </>
        )}
        <footer>Dữ liệu giả định · Không thay đổi phiên làm việc</footer>
      </div>
    </div>
  );
}
