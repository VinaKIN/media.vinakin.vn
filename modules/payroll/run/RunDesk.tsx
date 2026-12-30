"use client";
import { HeaderPanel } from "../../../components/crm/SuiteHeader";
import { SectionNav } from "../../../shared/ui/SectionNav";
import { panelIndex } from "../logic/navigation";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  WalletCards,
  Users,
  Layers,
  SlidersHorizontal,
  Boxes,
  ChartColumn,
  History as Clock,
  BookOpen,
  ArrowUpRight,
  ShieldCheck,
  LayoutDashboard,
} from "lucide-react";
import { useTheme } from "../../../components/crm/Appearance";
import { LauncherMenu } from "../../../components/crm/Launcher";
import { SuiteBrand, HeaderTools } from "../../../components/crm/SuiteHeader";
import { type Book, type Role, type Cycle, actors, operations } from "./model";
import { type Desk } from "./ledger";
import { fold, initial, type Catalog } from "../logic/catalog";
import { session } from "./session";
import { slipDue } from "./book";
import { Cycles } from "./Cycles";
import { Period } from "./Period";
import { Directory, Setup, Templates } from "./Setup";
import { Reports, History } from "./Reports";
import { Connections } from "./Connections";
import { Mine } from "./Income";
import { Overview } from "./Overview";
import { matchPeriod } from "../logic/overview";
import { Form, Field } from "./Forms";
import { Panel } from "../Panels";

export function RunDesk({
  portable,
  fixed,
}: {
  portable: boolean;
  fixed?: Role;
}) {
  const [light, toggle] = useTheme(),
    [role, as] = useState<Role>(() => {
      const r = new URLSearchParams(location.search).get("as") ?? "";
      return fixed ?? (Object.hasOwn(actors, r) ? (r as Role) : "finance");
    });
  const [selected, select] = useState(""),
    [searching, search] = useState(false),
    [help, guide] = useState(false);
  const home = portable ? "payroll.html" : "/payroll";
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        search(true);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function switchRole(next: Role) {
    if (fixed) return;
    as(next);
    history.replaceState(null, "", home + "?tab=run&as=" + next);
  }
  return (
    <div className={"shell ts rk" + (light ? " light" : "")}>
      <LauncherMenu
        suite="payroll"
        portable={portable}
        light={light}
        showDock={false}
      />
      <header className="ts-head vn-head">
        <SuiteBrand href={home}>
          <span>Tiền lương</span>
        </SuiteBrand>
        <HeaderTools
          bell={
            !fixed && (
              <HeaderPanel title="Thông báo">
                <span>Thông tin kỳ lương</span>
              </HeaderPanel>
            )
          }
          light={light}
          search={{
            label: "Tìm kỳ lương, chức năng…",
            run: () => search(true),
          }}
          toggle={toggle}
          center={portable ? "settings.html" : "/settings"}
        />
      </header>
      <Workspace
        key={role}
        role={role}
        server={!!fixed}
        selected={selected}
        select={select}
        switchRole={fixed ? undefined : switchRole}
        home={home}
        searching={searching}
        closeSearch={() => search(false)}
        help={() => guide(true)}
      />
      {help && (
        <Panel title="Bắt đầu với một kỳ lương" close={() => guide(false)}>
          <ol>
            {[
              "Nhân sự kiểm tra ngày công, bấm tên để sửa rồi chốt công.",
              "Kế toán nhập khoản bổ sung, tính lương và trình duyệt.",
              "Giám đốc kiểm tra từng phiếu rồi duyệt bằng mã thử hoặc trả lại kèm lý do.",
              "Kế toán khóa kỳ, phát hành phiếu và theo dõi phản hồi.",
              "Nhân viên mở phiếu, đối chiếu, xác nhận hoặc gửi thắc mắc.",
            ].map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p>
            {fixed
              ? "Mỗi cửa sổ phòng thử dùng một vai trò riêng. Tải lại để nhận thay đổi."
              : "Chọn vai trò trong menu để trải nghiệm cả quy trình trên cùng trình duyệt."}
          </p>
          <p>
            Tháng 12/2026 sẵn sàng để thử. Các tháng 9–11 đã có phiếu. Chỉ dùng
            dữ liệu giả định, không gửi thư hay chuyển tiền.
          </p>
        </Panel>
      )}
    </div>
  );
}
const menus = [
  ["Kỳ lương", WalletCards],
  ["Hồ sơ tính lương", Users],
  ["Mẫu bảng lương", Layers],
  ["Báo cáo", ChartColumn],
  ["Thiết lập", SlidersHorizontal],
  ["Nhật ký", Clock],
  ["Kết nối", ArrowUpRight],
  ["Danh sách kỳ", WalletCards],
] as const;
function Workspace({
  role,
  server,
  selected,
  select,
  switchRole,
  home,
  help,
  searching,
  closeSearch,
}: {
  role: Role;
  server: boolean;
  selected: string;
  select: (id: string) => void;
  switchRole?: (r: Role) => void;
  home: string;
  help: () => void;
  searching: boolean;
  closeSearch: () => void;
}) {
  const api = useMemo(() => session(role, server), [role, server]);
  const [page, changePage] = useState(() =>
      role !== "employee" &&
      new URLSearchParams(location.search).get("panel") === "overview"
        ? 8
        : panelIndex(new URLSearchParams(location.search).get("panel"), role),
    ),
    [startMetric, setMetric] = useState(0),
    [report, setReport] = useState({ index: 0, id: "" }),
    [state, update] = useState<{
      book: Book;
      catalog?: Catalog;
      expires?: number;
    }>(),
    [busy, setBusy] = useState(false),
    [loadError, setLoadError] = useState(""),
    [message, tell] = useState(""),
    [otp, prompt] = useState<{ period: string; code: string }>(),
    [value, type] = useState("");
  function go(page: number, metric = 0, index = 0, id = "") {
    setMetric(metric);
    setReport({ index, id });
    changePage(page);
    const url = new URL(location.href);
    if (page)
      url.searchParams.set("panel", page === 8 ? "overview" : String(page));
    else url.searchParams.delete("panel");
    history.replaceState(null, "", url);
    document.querySelector(".rk-main")?.scrollTo(0, 0);
  }
  const active = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notice = useCallback((s: string) => {
    tell(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tell(""), 6500);
  }, []);
  const refresh = useCallback(async () => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setLoadError("");
    tell("");
    try {
      update(await api.read());
    } catch (e) {
      update(undefined);
      prompt(undefined);
      type("");
      setLoadError((e as Error).message);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }, [api]);
  useEffect(() => {
    queueMicrotask(() => void refresh());
    return () => clearTimeout(timer.current);
  }, [refresh]);
  useEffect(() => {
    if (!state?.expires) return;
    const t = setTimeout(
      () => {
        update(undefined);
        prompt(undefined);
        type("");
        void refresh();
      },
      Math.max(1, state.expires - Date.now() + 50),
    );
    return () => clearTimeout(t);
  }, [state?.expires, refresh]);
  const finance = role === "finance",
    manager = finance || role === "director",
    own = role === "employee";
  const firstLabel = own
    ? "Phiếu lương của tôi"
    : role === "hr"
      ? "Kiểm tra công"
      : menus[0][0];
  const title =
    page === 8
      ? role === "hr"
        ? "Tổng quan ngày công"
        : finance
          ? "Điều hành kỳ lương"
          : "Tổng quan phê duyệt"
      : page === 0
        ? firstLabel
        : menus[page][0];
  useEffect(() => {
    if (!state || !finance) return;
    const book = state.book;
    const ready = book.periods.filter(
      (c) =>
        !c.deleted &&
        c.status === 5 &&
        c.slips.some((s) => s.state === "Hẹn giờ" && !s.obsolete),
    );
    if (!ready.length) return;
    let stopped = false;
    const tick = async () => {
      if (stopped || active.current || document.querySelector("dialog[open]"))
        return;
      const now = Date.now();
      const period = ready.find((c) => c.slips.some((s) => slipDue(s, now)));
      if (!period) return;
      active.current = true;
      try {
        const result = await api.write(book.revision, {
          op: "dispatch",
          period: period.id,
        });
        if (!stopped) {
          update(result);
          notice("Đã phát hành phiếu đến hạn trong phòng thử.");
        }
      } catch {
        if (!stopped) {
          stopped = true;
          notice("Chưa cập nhật phiếu hẹn giờ. Tải lại để kiểm tra.");
        }
      } finally {
        active.current = false;
      }
    };
    const timer = setInterval(tick, 15000);
    const first = setTimeout(tick, 1200);
    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [state, finance, api, notice]);
  if (!state)
    return (
      <main className="pc rk-main">
        {loadError ? (
          <p role="alert">{loadError}</p>
        ) : (
          <p role="status">Đang tải kỳ lương…</p>
        )}
        <button disabled={busy} onClick={refresh}>
          Tải lại
        </button>
      </main>
    );
  const ctx: Desk = {
    book: state.book,
    role,
    catalog: state.catalog ?? initial(),
    home,
    busy,
    notice,
    send,
  };
  async function send(command: Parameters<Desk["send"]>[0], code?: string) {
    if (!state) return;
    if (active.current) return;
    active.current = true;
    setBusy(true);
    try {
      const data = await api.write(state.book.revision, command, code);
      update(data);
      notice(operations[command.op] + " · Đã ghi nhận");
      return data.book;
    } catch (e) {
      notice((e as Error).message);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  async function challenge(c?: Cycle) {
    try {
      const period = c?.id ?? "";
      type("");
      prompt({ period, code: await api.challenge(period) });
    } catch (e) {
      notice((e as Error).message);
    }
  }
  const locked = !!state?.book.settings.protect && !state.expires;
  const modal = document.querySelector("dialog[open]:last-of-type .p-scroll");
  const toast = message && (
    <button role="status" className="rk-toast" onClick={() => tell("")}>
      {message} ×
    </button>
  );
  return (
    <>
      <aside className="pc rk-side">
        <div className="rk-person">
          <small>{server ? "Phòng thử · PostgreSQL" : "Thử trên máy"}</small>
          {switchRole ? (
            <select
              aria-label="Vai trò"
              value={role}
              onChange={(e) => switchRole(e.target.value as Role)}
            >
              {Object.entries(actors).map(([r, n]) => (
                <option key={r} value={r}>
                  {n}
                </option>
              ))}
            </select>
          ) : (
            <b>
              <ShieldCheck /> {actors[role]}
            </b>
          )}
        </div>
        <SectionNav label="Tiền lương">
          {!own && (
            <button aria-pressed={page === 8} onClick={() => go(8)}>
              <LayoutDashboard />
              Tổng quan
            </button>
          )}
          {menus.map(([label, Icon], i) =>
            i === 0 ||
            finance ||
            (i === 7 && !own) ||
            (manager && [3, 5].includes(i)) ? (
              <button
                key={label}
                aria-pressed={page === i}
                onClick={() => go(i)}
              >
                <Icon />
                {i === 0 ? firstLabel : label}
              </button>
            ) : null,
          )}
          {manager && (
            <a href={home + "?tab=components&role=" + role}>
              <Boxes />
              Thành phần lương
              <ArrowUpRight />
            </a>
          )}
          {manager && (
            <a
              href={
                home +
                "?tab=components&role=" +
                role +
                "&studio=" +
                encodeURIComponent("Tác động")
              }
            >
              <Layers />
              Mô phỏng tác động
              <ArrowUpRight />
            </a>
          )}
          {manager && !server && (
            <a href={home + "?tour=76"}>
              <Layers />
              Đối soát mẫu
              <ArrowUpRight />
            </a>
          )}
          <button onClick={help}>
            <BookOpen />
            Cách sử dụng
          </button>
        </SectionNav>
      </aside>
      <main className="pc rk-main" data-density={state?.book.settings.density}>
        <div className="rk-title">
          <div>
            <small>VINAKIN / TIỀN LƯƠNG</small>
            <h1>{title}</h1>
          </div>
          <button onClick={help}>
            <BookOpen />
            Hướng dẫn
          </button>
        </div>
        {own ? (
          <Mine
            ctx={ctx}
            locked={locked}
            unlock={() => challenge()}
            refresh={refresh}
          />
        ) : page === 8 ? (
          <Overview
            ctx={ctx}
            selected={selected}
            select={select}
            refresh={refresh}
            period={(id, n) => {
              select(id);
              go(0, n);
            }}
            report={(id, index) => {
              select(id);
              go(3, 0, index, id);
            }}
          />
        ) : page === 0 ? (
          <Period
            ctx={ctx}
            startMetric={startMetric}
            initialPeriod={selected}
            selected={selected}
            select={select}
            refresh={refresh}
            switchRole={switchRole}
            approve={challenge}
          />
        ) : page === 1 ? (
          <Directory ctx={ctx} />
        ) : page === 2 ? (
          <Templates ctx={ctx} />
        ) : page === 3 ? (
          <Reports
            key={report.id + ":" + report.index}
            ctx={ctx}
            initialIndex={report.index}
            scope={report.id}
          />
        ) : page === 4 ? (
          <Setup ctx={ctx} />
        ) : page === 7 ? (
          <Cycles
            ctx={ctx}
            open={(c) => {
              select(c.id);
              go(0);
            }}
          />
        ) : page === 6 ? (
          <Connections ctx={ctx} server={server} />
        ) : (
          <History ctx={ctx} />
        )}
        {searching && (
          <QuickFind ctx={ctx} close={closeSearch} go={go} select={select} />
        )}
        <footer>
          Dữ liệu giả định · Thông số chưa phê duyệt ·{" "}
          {server ? "Đồng bộ trong phòng thử" : "Lưu trên trình duyệt này"} ·
          Không chuyển tiền hoặc gửi thư thật
        </footer>
        {otp && (
          <Form
            title={otp.period ? "Phê duyệt bảng lương" : "Mở khóa phiếu"}
            label="Xác nhận mã"
            close={() => prompt(undefined)}
            disabled={value.length !== 6}
            save={async () => {
              if (otp.period) {
                const result = await ctx.send(
                  { op: "approve", period: otp.period },
                  value,
                );
                if (!result) throw Error("Kiểm tra mã hoặc tải lại kỳ.");
                return result;
              }
              const opened = await api.unlock(value);
              update(opened);
              notice("Đã mở khóa trong 5 phút.");
              return true;
            }}
          >
            <p>Mã thử một lần · hiệu lực 2 phút</p>
            <h2>{otp.code}</h2>
            <Field name="Nhập 6 chữ số" value={value} on={type} />
            <button
              onClick={() =>
                challenge(ctx.book.periods.find((c) => c.id === otp.period))
              }
            >
              Lấy mã mới
            </button>
          </Form>
        )}
        {modal && message && !message.endsWith("Đã ghi nhận")
          ? createPortal(toast, modal)
          : toast}
      </main>
    </>
  );
}
function QuickFind({
  ctx,
  close,
  go,
  select,
}: {
  ctx: Desk;
  close: () => void;
  go: (page: number) => void;
  select: (id: string) => void;
}) {
  const [q, set] = useState("");
  const own = ctx.role === "employee",
    finance = ctx.role === "finance",
    manager = finance || ctx.role === "director";
  const matches = (text: string) => fold(text).includes(fold(q));
  const items: { name: string; run: () => void }[] = [];
  for (const c of ctx.book.periods.filter(
    (c) => !c.deleted && (matchPeriod(c, q) || matches(c.unit)),
  )) {
    items.push({
      name: c.name + " · " + c.unit,
      run: () => {
        if (own)
          location.assign(
            ctx.home + "?tab=run&as=employee&slip=" + c.slips[0].id,
          );
        else {
          select(c.id);
          go(0);
        }
      },
    });
  }
  if (!own && matches("Tổng quan"))
    items.push({ name: "Tổng quan", run: () => go(8) });
  if (manager) {
    menus.forEach(([name], i) => {
      if (matches(name) && (finance || [0, 3, 5, 7].includes(i)))
        items.push({ name, run: () => go(i) });
    });
    if (matches("Thành phần lương"))
      items.push({
        name: "Thành phần lương",
        run: () =>
          location.assign(ctx.home + "?tab=components&role=" + ctx.role),
      });
  }
  return (
    <Panel title="Tìm nhanh" close={close}>
      <label className="rk-field">
        Kỳ lương hoặc chức năng
        <input
          data-first
          type="search"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && items[0]) {
              items[0].run();
              close();
            }
          }}
        />
      </label>
      <div className="rk-tools">
        {items.map(({ name, run }, i) => (
          <button
            key={i}
            onClick={() => {
              run();
              close();
            }}
          >
            {name}
          </button>
        ))}
        {!items.length && "Không có kết quả phù hợp."}
      </div>
    </Panel>
  );
}
