import { BoardLayout } from "../../../shared/ui/BoardLayout";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  BellRing,
  LockKeyhole,
  RefreshCw,
  ArrowUpRight,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import { Panel } from "../Panels";
import { type Desk, money } from "./ledger";
import { formatMonth } from "./book";
import type { Cycle } from "./model";
import { SlipView } from "./Slips";
import { slipMonth } from "./slipRows";
import {
  annualSummary,
  effectiveSlips,
  matchPeriod,
  previous,
  personalRow,
  figures,
  differences,
  late,
  vnDay,
} from "../logic/overview";

const cash = (n: number) => money(n) + " đ";
const diff = (n: number) => (n > 0 ? "+" : "") + cash(n);
const reverse = (date: string) => date.split("-").reverse().join("/");
const colors = ["#306bb1", "#cf953b", "#168e82"];
const labels = ["Sau thuế và BH", "Thuế TNCN", "Bảo hiểm"];
function series(r: { post: number; tax: number; insurance: number }) {
  return [r.post, r.tax, r.insurance];
}
function chartsFor(c: Cycle) {
  const r = personalRow(c);
  return r ? { ...r, ...figures(r) } : undefined;
}

function Graphs({
  person,
  list,
  current,
  pick,
  year,
}: {
  person: string;
  list: Cycle[];
  current: string;
  pick: (id: string) => void;
  year: string;
}) {
  const sum = annualSummary(list);
  if (!sum)
    return (
      <p role="status">
        Chưa đủ chi tiết để tổng hợp. Không quy đổi dữ liệu thiếu thành 0.
      </p>
    );
  const rows = list.map((c) => ({ c, r: chartsFor(c)! })).reverse();
  const max = Math.max(...rows.map(({ r }) => r.gross), 1);
  const pct = (x: number) => (sum.gross ? (100 * x) / sum.gross : 0);
  const ring = sum.gross
    ? "conic-gradient(" +
      colors[0] +
      " 0 " +
      pct(sum.post) +
      "%," +
      colors[1] +
      " 0 " +
      pct(sum.post + sum.tax) +
      "%," +
      colors[2] +
      " 0)"
    : "var(--line)";
  const d = rows.find((x) => x.c.id === current) ?? rows[rows.length - 1];
  return (
    <BoardLayout board="payroll.employee" user={person} admin={false} title="Thu nhập"
      cards={[{id:"income",title:"Thu nhập theo kỳ",content:(
      <section className="vpay-box">
        <h2>Thu nhập theo kỳ</h2>
        <small>Chọn cột để đổi kỳ · Thu nhập gộp theo đồng</small>
        <div className="vpay-bars">
          {rows.map(({ c, r }) => (
            <button
              key={c.id}
              aria-label={"Xem " + c.name + " · " + cash(r.gross)}
              aria-pressed={c.id === current}
              onClick={() => pick(c.id)}
            >
              <b>{money(r.gross)}</b>
              <span className="vpay-stack">
                {series(r).map((v, j) => (
                  <i
                    key={j}
                    style={{
                      height: Math.max(0, (116 * v) / max),
                      background: colors[j],
                    }}
                  />
                ))}
              </span>
              <span>
                T{Number(c.month.slice(-2))}
                {c.seq > 1 ? " · K" + c.seq : ""}
              </span>
            </button>
          ))}
        </div>
        <div className="vpay-legend">
          {labels.map((l, i) => (
            <span key={l}>
              <i style={{ background: colors[i] }} />
              {l} <b>{money(series(d.r)[i])}</b>
            </span>
          ))}
        </div>
      </section>
      )},{id:"annual",title:"Lũy kế năm",content:(
      <section className="vpay-box">
        <h2>Lũy kế năm {year}</h2>
        <small>
          {list.length} phiếu đang có hiệu lực · Không cộng phiếu đã thay thế
        </small>
        <div className="vpay-ringrow">
          <div
            aria-hidden="true"
            className="vpay-ring"
            style={{ background: ring }}
          >
            <div>
              <b>{list.length}</b>phiếu
            </div>
          </div>
          <div className="vpay-values">
            {labels.map((l, i) => (
              <div className="vpay-row" key={l}>
                <span>
                  <i style={{ background: colors[i] }} />
                  {l}
                </span>
                <b>{money(series(sum)[i])}</b>
              </div>
            ))}
            <div className="vpay-row">
              <span>Ứng và trừ khác</span>
              <b>{money(sum.advance + sum.extra)}</b>
            </div>
          </div>
        </div>
        <div className="vpay-total vpay-row">
          Thực nhận <b>{cash(sum.net)}</b>
        </div>
      </section>
      )}]} />
  );
}
function ComparePay({
  curr,
  prev,
  close,
}: {
  curr: Cycle;
  prev: Cycle;
  close: () => void;
}) {
  const a = personalRow(curr),
    b = personalRow(prev);
  if (!a || !b) return null;
  const changes = differences(a, b);
  return (
    <Panel title="Vì sao thực nhận thay đổi?" close={close}>
      <p>
        {prev.name} → {curr.name}
      </p>
      <div className="vpay-row vpay-total">
        <span>
          {cash(b.net)} → {cash(a.net)}
        </span>
        <b>{diff(a.net - b.net)}</b>
      </div>
      {changes.map((d) => (
        <div className="vpay-row vpay-line" key={d.label}>
          <div>
            <b>{d.label}</b>
            <small>
              {cash(d.from)} → {cash(d.to)}
            </small>
          </div>
          <b>{diff(d.value)}</b>
        </div>
      ))}
      <p>
        {changes.length
          ? "Dấu cộng là phần làm tăng thực nhận. Khi khoản trừ giảm, thực nhận tăng. Các dòng không đổi đã được lược bớt."
          : "Không ghi nhận chênh lệch giữa hai kỳ."}
      </p>
    </Panel>
  );
}
export function Mine({
  ctx,
  unlock,
  locked,
  refresh,
}: {
  ctx: Desk;
  unlock: () => void;
  locked: boolean;
  refresh: () => void;
}) {
  const params = new URLSearchParams(location.search),
    linked = params.get("slip");
  const me = ctx.book.people[0];
  const allowed = ctx.book.periods
    .filter(
      (c) =>
        me &&
        c.status === 5 &&
        !c.deleted &&
        c.slips.length === 1 &&
        c.slips[0].person === me.id &&
        c.slips[0].state !== "Hẹn giờ",
    )
    .sort((a, b) => b.month.localeCompare(a.month) || b.seq - a.seq);
  const valid = effectiveSlips(allowed);
  const years = [...new Set(allowed.map((c) => c.month.slice(0, 4)))];
  const linkedPeriod = allowed.find((c) => c.slips[0].id === linked);
  const wanted = params.get("year") ?? "";
  const [year, setYear] = useState(
    linkedPeriod?.month.slice(0, 4) ??
      (years.includes(wanted) ? wanted : (years[0] ?? "")),
  );
  const [query, search] = useState(""),
    [status, filter] = useState(""),
    [selected, pick] = useState(linkedPeriod?.id ?? ""),
    [visible, show] = useState(false),
    [id, view] = useState(""),
    [profile, details] = useState(false),
    [compare, setCompare] = useState(false);
  const [today, tick] = useState(() => vnDay(new Date()));
  const [options, setOptions] = useState(false);
  const [preferences, change] = useState(() => {
    try {
      const mode = localStorage.getItem("vk.pay.employee.layout");
      return { first: mode === "list", charts: mode !== "compact" };
    } catch {
      return { first: false, charts: true };
    }
  });
  function choose(mode: string) {
    change({ first: mode === "list", charts: mode !== "compact" });
    try {
      localStorage.setItem("vk.pay.employee.layout", mode);
    } catch {
      ctx.notice("Chỉ áp dụng bố cục cho lần xem này.");
    }
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) {
        show(false);
        view("");
        setCompare(false);
        details(false);
      }
    }
    document.addEventListener("visibilitychange", hide);
    const timer = setInterval(() => tick(vnDay(new Date())), 60000);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      clearInterval(timer);
    };
  }, []);
  const disclosed = visible && !locked;
  const list = allowed.filter(
    (c) => c.month.startsWith(year) && (!linked || c === linkedPeriod),
  );
  const group = valid.filter((c) => c.month.startsWith(year));
  const active =
    list.find((c) => c.id === selected) ??
    (linked ? linkedPeriod : (group[0] ?? list[0]));
  const current = list.find((c) => c.id === id);
  const r = active && personalRow(active),
    s = active?.slips[0];
  const isLive = active && group.includes(active);
  const prior = active && isLive ? previous(active, valid) : undefined;
  const last = prior && personalRow(prior);
  const shown = (n: number | undefined) =>
    !disclosed ? "••••••" : n === undefined ? "Chưa có số liệu" : cash(n);
  const state = (c: Cycle) =>
    c.slips[0].obsolete ? "Đã điều chỉnh" : c.slips[0].state;
  const lateOnly = (c: Cycle) => late(c.slips[0], today);
  const warning =
    group.find(lateOnly) ??
    group.find((c) =>
      ["Đã phản hồi", "Chờ xác nhận", "Khiếu nại"].includes(state(c)),
    );
  const match = list.filter(
    (c) =>
      (!status || (status === "Quá hạn" ? lateOnly(c) : state(c) === status)) &&
      matchPeriod(c, query),
  );
  const open = async (c: Cycle) => {
    if (locked) {
      unlock();
      return;
    }
    if (!personalRow(c)) {
      ctx.notice("Chưa đủ thông tin phiếu. Liên hệ kế toán để kiểm tra.");
      return;
    }
    if (await ctx.send({ op: "open", period: c.id, slip: c.slips[0].id }))
      view(c.id);
  };
  const toggle = () => {
    if (locked) return unlock();
    show(!visible);
    setCompare(false);
  };
  function reset() {
    filter("");
    search("");
  }
  if (!me)
    return (
      <div className="vpay-box">
        Tài khoản chưa được gắn hồ sơ nhân sự. Liên hệ người quản lý hồ sơ.
      </div>
    );
  if (linked && !linkedPeriod)
    return (
      <div className="vpay-box">
        Không tìm thấy phiếu của bạn.{" "}
        <a href={ctx.home + "?tab=run&as=employee"}>Tất cả phiếu</a>
      </div>
    );
  return (
    <div className={preferences.first ? "vpay vpay-first" : "vpay"}>
      <div className="vpay-row vpay-tools">
        <button
          aria-label="Thông tin nhân sự"
          className="vpay-person"
          aria-expanded={profile}
          onClick={() => details(!profile)}
        >
          <span>
            {me.name
              .split(" ")
              .map((p) => p[0])
              .slice(-2)
              .join("")}
          </span>
          <div>
            {me.name}
            <small>
              {me.job} · {me.unit}
            </small>
          </div>
          <ChevronDown />
        </button>
        <div className="vpay-actions">
          {linked ? (
            <a href={ctx.home + "?tab=run&as=employee"}>Tất cả phiếu</a>
          ) : (
            years.length > 0 && (
              <select
                aria-label="Năm"
                value={year}
                onChange={(e) => {
                  const y = e.target.value;
                  setYear(y);
                  pick("");
                  reset();
                  setCompare(false);
                  const url = new URL(location.href);
                  url.searchParams.set("year", y);
                  history.replaceState(null, "", url);
                }}
              >
                {years.map((y) => (
                  <option value={y} key={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            )
          )}
          <button onClick={toggle}>
            {disclosed ? <EyeOff /> : <Eye />}
            {locked ? "Mở khóa" : disclosed ? "Ẩn số tiền" : "Hiện số tiền"}
          </button>
          {!linked && (
            <button
              aria-label="Tùy chỉnh tổng quan"
              title="Tùy chỉnh tổng quan"
              onClick={() => setOptions(true)}
            >
              <SlidersHorizontal />
            </button>
          )}
          <button
            aria-label="Tải lại"
            title="Tải lại"
            disabled={ctx.busy}
            onClick={() => {
              show(false);
              refresh();
            }}
          >
            <RefreshCw />
          </button>
        </div>
      </div>
      {options && (
        <Panel title="Tùy chỉnh tổng quan" close={() => setOptions(false)}>
          <div className="vpay-options">
            <p>
              Chọn bố cục trên trình duyệt này. Số tiền vẫn được che khi mở lại.
            </p>
            {[
              ["chart", "Biểu đồ trước danh sách"],
              ["list", "Danh sách trước biểu đồ"],
              ["compact", "Rút gọn, ẩn biểu đồ và lũy kế"],
            ].map(([key, label]) => (
              <label key={key}>
                <input
                  type="radio"
                  name="layout"
                  checked={
                    key ===
                    (!preferences.charts
                      ? "compact"
                      : preferences.first
                        ? "list"
                        : "chart")
                  }
                  onChange={() => choose(key)}
                />
                {label}
              </label>
            ))}
          </div>
        </Panel>
      )}
      {profile && (
        <div className="vpay-box">
          <h2>Thông tin nhân sự</h2>
          <p>
            {me.id} · {me.job} · {me.unit} · {me.contract}
          </p>
          {me.insured ? "Tham gia bảo hiểm" : "Chưa tham gia bảo hiểm"}
        </div>
      )}
      {active && s && (
        <div className="vpay-two">
          <section className="vpay-hero">
            <div className="vpay-row">
              <span className="vpay-cap">
                Thực nhận · {formatMonth(active.month)}
                {active.seq > 1 ? " · Kỳ " + active.seq : ""}
              </span>
              <button disabled={ctx.busy} onClick={() => open(active)}>
                {locked ? "Mở khóa phiếu" : "Xem phiếu"} <ArrowRight />
              </button>
            </div>
            <div className="vpay-major">
              {shown(r?.net)}
              {disclosed && r && last && (
                <small>{diff(r.net - last.net)}</small>
              )}
            </div>
            <div>
              {active.name} · {state(active)}
            </div>
            {isLive && prior && last && r && disclosed ? (
              <button className="vpay-link" onClick={() => setCompare(true)}>
                So với {formatMonth(prior.month)} · Vì sao thay đổi?{" "}
                <ArrowUpRight />
              </button>
            ) : (
              <small>
                {!isLive
                  ? "Phiếu cũ · Chỉ tra cứu"
                  : !disclosed
                    ? "Số tiền và biểu đồ đang được bảo vệ."
                    : "Chưa có kỳ trước tương ứng để so sánh."}
              </small>
            )}
            <div className="vpay-three">
              {["Thu nhập gộp", "Sau thuế và BH", "Ứng và trừ khác"].map(
                (l, i) => (
                  <div key={l}>
                    <small>{l}</small>
                    <b>
                      {shown(
                        r
                          ? [
                              r.gross,
                              figures(r).post,
                              r.input.advance + figures(r).extra,
                            ][i]
                          : undefined,
                      )}
                    </b>
                  </div>
                ),
              )}
            </div>
          </section>
          <section className="vpay-box vpay-action">
            <h2>
              <BellRing /> Việc cần theo dõi
            </h2>
            {warning && !linked ? (
              <div className="vpay-warn">
                <strong>
                  {lateOnly(warning) ? "Quá hạn xác nhận" : state(warning)} ·{" "}
                  {formatMonth(warning.month)}
                </strong>
                <p>
                  {state(warning) === "Khiếu nại"
                    ? "Đã gửi yêu cầu. Mở phiếu để xem trao đổi."
                    : "Hạn " +
                      reverse(warning.slips[0].due) +
                      " · " +
                      state(warning)}
                </p>
                <button onClick={() => open(warning)} disabled={ctx.busy}>
                  Kiểm tra phiếu <ArrowRight />
                </button>
              </div>
            ) : (
              <p>
                {linked
                  ? "Đang xem một phiếu từ liên kết riêng."
                  : group.length
                    ? "Không có phiếu cần phản hồi trong năm."
                    : "Chỉ có phiếu lưu trữ."}
              </p>
            )}
            <small>
              {!linked &&
              year === today.slice(0, 4) &&
              !group.some((c) => c.month === today.slice(0, 7))
                ? "Chưa có phiếu tháng " +
                  today.slice(5, 7) +
                  " trong tài khoản. "
                : ""}
              {formatMonth(active.month)} ·{" "}
              {active.adjusts
                ? "Kỳ điều chỉnh · Cần đối chiếu riêng."
                : active.paid
                  ? "Kỳ đã ghi nhận chi mẫu."
                  : "Chưa ghi nhận chi mẫu."}{" "}
              Xác nhận phiếu và chi trả là hai trạng thái riêng.
            </small>
          </section>
        </div>
      )}
      {!linked && preferences.charts && group.length > 0 && (
        <div className="vpay-analytics">
          {disclosed ? (
            <Graphs
              person={me.id}
              list={group}
              current={active?.id ?? ""}
              pick={pick}
              year={year}
            />
          ) : (
            <button className="vpay-cover" onClick={toggle}>
              <LockKeyhole /> Xem biểu đồ và lũy kế {year} · {group.length}{" "}
              phiếu
            </button>
          )}
        </div>
      )}
      <section className="vpay-box vpay-history">
        <div className="vpay-row vpay-listhead">
          <h2>
            Danh sách phiếu{" "}
            <small aria-live="polite">
              {match.length} / {list.length} phiếu
            </small>
          </h2>
          {!linked && (
            <div className="vpay-actions">
              <input
                aria-label="Tìm theo kỳ"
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
                <option>Quá hạn</option>
                {Array.from(new Set(list.map(state))).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        {(status || query) && (
          <small className="vpay-filter-note">
            Bộ lọc chỉ áp dụng cho danh sách. Biểu đồ và lũy kế giữ nguyên theo
            năm.
          </small>
        )}
        {match.map((c) => {
          const line = personalRow(c),
            slip = c.slips[0];
          return (
            <article key={c.id} className="vpay-slip">
              <div>
                <b>{c.name}</b>
                <small>{slipMonth(c.month).split(" · ")[1]}</small>
                <span className={lateOnly(c) ? "vpay-late" : ""}>
                  {state(c)}
                  {lateOnly(c) ? " · Quá hạn" : ""}
                </span>
                {slip.reminders > 0 && (
                  <small>Đã nhắc {slip.reminders} lần</small>
                )}
                <small>Hạn {reverse(slip.due)}</small>
              </div>
              {["Thực nhận", "Sau thuế và BH", "Bảo hiểm", "Thuế TNCN"].map(
                (l, i) => (
                  <div key={l}>
                    <small>{l}</small>
                    <b>
                      {shown(
                        line
                          ? [
                              line.net,
                              figures(line).post,
                              line.insurance,
                              line.tax,
                            ][i]
                          : undefined,
                      )}
                    </b>
                  </div>
                ),
              )}
              <button onClick={() => open(c)} disabled={ctx.busy}>
                {locked ? "Mở khóa phiếu" : "Xem phiếu"}
              </button>
            </article>
          );
        })}
        {!match.length && (
          <p role="status">
            {list.length
              ? "Không có phiếu khớp bộ lọc."
              : "Chưa có phiếu được phát hành trong năm."}{" "}
            {list.length > 0 && <button onClick={reset}>Bỏ bộ lọc</button>}
          </p>
        )}
      </section>
      {compare && active && prior && disclosed && (
        <ComparePay
          curr={active}
          prev={prior}
          close={() => setCompare(false)}
        />
      )}
      {current && personalRow(current) && !locked && (
        <SlipView
          ctx={ctx}
          c={current}
          r={personalRow(current)!}
          visible={disclosed}
          close={() => view("")}
        />
      )}
    </div>
  );
}
