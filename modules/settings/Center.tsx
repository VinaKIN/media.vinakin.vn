"use client";
import {
  useState,
  useSyncExternalStore,
  useEffect,
  useMemo,
  useRef,
} from "react";
import {
  Activity,
  ArrowRight,
  BookOpenCheck,
  Boxes,
  Building2,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  CloudCog,
  Database,
  FileText,
  GitBranch,
  Layers3,
  LayoutDashboard,
  LockKeyhole,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
} from "lucide-react";
import { LauncherMenu } from "../../components/crm/Launcher";
import { searchApp } from "../../components/crm/launcher-behavior";
import {
  HeaderTools,
  SuiteBrand,
  HeaderPanel,
} from "../../components/crm/SuiteHeader";
import { useTheme } from "../../components/crm/Appearance";
import { SalesProvider, useSales } from "../../components/crm/useSales";
import { useDemoRole, setDemoRole } from "../../components/crm/useGroup";
import { groups, settingsTab } from "./Settings";
import {
  actors,
  initialBook,
  ledger,
  rules,
  display,
  type Actor,
  type Book,
  type Rule,
  type Ticket,
} from "./logic/control";
import { Policies, Queue } from "./center/Policies";
import {
  Warehouse,
  Entitlements,
  Pipeline,
  Organisation,
  Connections,
  Assistant,
} from "./center/Labs";
import { Catalog } from "./center/Catalog";

const sections = [
  ["overview", "Tổng quan hệ thống", LayoutDashboard, "look reminders"],
  ["company", "Doanh nghiệp", Building2, "company places"],
  ["org", "Tổ chức và nhân sự", Network, "handoff availability"],
  ["roles", "Người dùng và phân quyền", UsersRound, "roles"],
  ["catalog", "Danh mục dùng chung", Boxes, "lists codes fields extras"],
  [
    "sales",
    "Chính sách kinh doanh",
    Layers3,
    "limits holds ranks goals service",
  ],
  ["flow", "Quy trình tự động", GitBranch, "stages docs intake scoring idle"],
  ["prints", "Biểu mẫu và chứng từ", FileText, "prints"],
  ["data", "Trung tâm dữ liệu", Database, "import dupes quality backup bin"],
  ["links", "Kết nối và tích hợp", CloudCog, "links"],
  ["audit", "Bảo mật và nhật ký", ShieldCheck, "log"],
  ["ai", "Trợ lý AI", Sparkles, ""],
] as const;
const storage = "vk.settings.simulation.1";
const watch = (fn: () => void) => {
  const names = ["storage", "hashchange", "pageshow", "vk-settings-change"];
  names.forEach((n) => window.addEventListener(n, fn));
  return () => names.forEach((n) => window.removeEventListener(n, fn));
};
function read() {
  try {
    return localStorage.getItem(storage);
  } catch {
    return "blocked";
  }
}
export type Context = {
  book: Book;
  actor: Actor;
  change: (
    next: Book,
    message: string,
    bank?: Ticket,
    saved?: () => void,
  ) => void;
  go: (id: string, key?: Rule) => void;
  companyVersion: number;
  portable: boolean;
};
export function Center({ portable = false }: { portable?: boolean }) {
  const demo = useDemoRole(false);
  const [test, set] = useState<Actor | null>(null);
  const actor = test ?? (demo === "dealer" ? "sale" : demo);
  const role = actor === "director" || actor === "manager" ? actor : "sale";
  return (
    <SalesProvider role={role} slug="crm-all" initial={{}} portable={portable}>
      <Workspace
        key={actor}
        actor={actor}
        choose={(who) => {
          if (who === "manager" || who === "director" || who === "sale") {
            if (setDemoRole(who)) set(null);
            else set(who);
          } else set(who);
        }}
      />
    </SalesProvider>
  );
}
function Workspace({
  actor,
  choose,
}: {
  actor: Actor;
  choose: (a: Actor) => void;
}) {
  const m = useSales(),
    [light, toggle] = useTheme();
  const raw = useSyncExternalStore(watch, read, () => null);
  const path = useSyncExternalStore(
    watch,
    () => location.hash.slice(1),
    () => "",
  );
  const [tab, ruleKey] = path.split("/");
  const [id, title, Icon, related] =
    sections.find((s) => s[0] === tab) ?? sections[0];
  const data = useMemo(() => {
    try {
      return raw === null ? initialBook() : ledger.parse(JSON.parse(raw));
    } catch {
      return null;
    }
  }, [raw]);
  const book = data ?? initialBook();
  const [notice, say] = useState(""),
    [query, search] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const open = () => {
    search("");
    dialog.current?.showModal();
  };
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  const director = actor === "director",
    leader = director || actor === "manager",
    crm = leader || actor === "sale";
  const company = m.db.settings?.company,
    companyVersion = m.db.settings?.companyVersion ?? 1;
  const sales = (section: string) =>
    (m.portable ? "business.html" : "") +
    m.href("crm-all", { tab: settingsTab, section });
  const pages = groups
    .flatMap((g) => g.pages)
    .filter(
      (p) =>
        crm && (p.who === "all" || (p.who === "director" ? director : leader)),
    );
  const relatedPages = pages.filter((p) => related.split(" ").includes(p.key));
  const pending = book.requests.filter(
    (t) => t.status === "Chờ duyệt" && (director || t.actor === actor),
  );
  const gaps = Object.entries(book.received).filter(([scope, v]) =>
    book.requests.some(
      (t) =>
        t.status === "Đã duyệt" &&
        rules[t.key].scope === scope &&
        t.version >= v,
    ),
  );
  const canAudit = director || actor === "admin";
  const links = [
    ...sections.map(([key, name]) => ({
      name,
      href: "#" + key,
      info: "Hệ thống",
    })),
    ...pages.map((p) => ({ name: p.name, href: sales(p.key), info: p.info })),
  ];
  const results = links.filter((x) =>
    searchApp(x.name + " " + x.info).includes(searchApp(query)),
  );
  const go = (key: string, rule?: Rule) => {
    location.hash = key + (rule ? "/" + rule : "");
    say("");
  };
  const change: Context["change"] = (next, message, bank, saved) => {
    const save = () => {
      try {
        if (!data || read() !== raw)
          throw Error(
            "Dữ liệu vừa đổi hoặc không đọc được. Tải lại để kiểm tra.",
          );
        const updated = ledger.parse({
          ...next,
          journal: [
            { by: actor, text: message, at: new Date().toISOString() },
            ...next.journal,
          ],
        });
        const encoded = JSON.stringify(updated);
        if (bank) {
          if (
            !director ||
            bank.actor !== "finance" ||
            bank.companyVersion !== companyVersion ||
            bank.key !== "bank" ||
            bank.status !== "Chờ duyệt"
          )
            throw Error("Phiếu không còn hợp lệ.");
          const target = display("bank", bank.to);
          if (
            !m.run({
              id: "settings",
              action: "save",
              bankRequest: {
                proposedBy: "finance",
                id: bank.id,
                target,
                fromVersion: companyVersion,
              },
              data: {
                company: {
                  name: "VinaKIN Group",
                  address: "",
                  taxId: "",
                  phone: "",
                  email: "",
                  footer: "",
                  ...company,
                  bank: target,
                },
              },
            })
          )
            return;
        }
        localStorage.setItem(storage, encoded);
        saved?.();
        window.dispatchEvent(new Event("vk-settings-change"));
        say(message);
      } catch (e) {
        say(
          e instanceof Error && e.name !== "ZodError"
            ? e.message
            : "Không lưu được. Vui lòng kiểm tra dữ liệu và dung lượng trình duyệt.",
        );
      }
    };
    if (navigator.locks) void navigator.locks.request(storage, save);
    else save();
  };
  const ctx = { actor, book, change, go, companyVersion, portable: m.portable };
  const rule = Object.hasOwn(rules, ruleKey) ? (ruleKey as Rule) : undefined;
  const banner = (
    <div className="sc-summary">
      <div>
        <span className="sc-eyebrow">
          <Activity size={16} /> TRUNG TÂM ĐIỀU HÀNH
        </span>
        <h2>Thiết lập VinaKIN</h2>
        <p>Thử quy định, xem tác động và trình duyệt thay đổi.</p>
        <button onClick={() => go("sales", "credit")}>
          Chạy thử quy định <ArrowRight size={16} />
        </button>
      </div>
      <div
        className="sc-orbit"
        style={{
          background:
            "conic-gradient(#55e7ce " +
            (100 - gaps.length * 20) +
            "%,#ffffff33 0)",
        }}
      >
        <div>
          <b>{5 - gaps.length}/5</b>
          <small>Đúng phiên bản</small>
        </div>
      </div>
    </div>
  );
  const nav = sections.map(([key, label, Symbol]) => (
    <a
      key={key}
      href={"#" + key}
      aria-current={id === key ? "page" : undefined}
    >
      <Symbol size={18} />
      {label}
      {key === "audit" && pending.length > 0 && <small>{pending.length}</small>}
    </a>
  ));
  const review = <Queue {...ctx} />;
  return (
    <div className={"shell sc" + (light ? " light" : "")}>
      <LauncherMenu center portable={m.portable} light={light} />
      <header className="vn-head">
        <SuiteBrand href="#overview">
          <span>Thiết lập</span>
        </SuiteBrand>
        <HeaderTools
          light={light}
          toggle={toggle}
          search={{ label: "Tìm thiết lập…", run: open }}
          bell={
            <HeaderPanel title="Thông báo" count={pending.length + gaps.length}>
              <p>
                {pending.length} phiếu chờ · {gaps.length} mục cần đối soát
              </p>
              <a href="#audit">Xem nhật ký và phê duyệt</a>
            </HeaderPanel>
          }
          account={
            <HeaderPanel
              title="Vai trò thử"
              account={actors[actor]
                .split(" ")
                .map((a) => a[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            >
              <p>{actors[actor]} · Dữ liệu mẫu</p>
              <a href="#roles">Kiểm tra quyền</a>
            </HeaderPanel>
          }
          extras={<a href="#ai">Trợ lý AI</a>}
        />
      </header>
      <nav className="sc-nav" aria-label="Thiết lập hệ thống">
        <small>QUẢN TRỊ</small>
        {nav.slice(0, 4)}
        <small>VẬN HÀNH</small>
        {nav.slice(4, 8)}
        <small>DỮ LIỆU VÀ KIỂM SOÁT</small>
        {nav.slice(8)}
        <p>
          <LockKeyhole size={15} /> Bản thử trên máy này
        </p>
      </nav>
      <main className="sc-main">
        <div className="sc-top">
          <h1>
            <Icon size={23} />
            {title}
          </h1>
          <div className="sc-actions">
            <span className="sc-flag">Dữ liệu mẫu</span>
            <select
              aria-label="Vai trò thử"
              value={actor}
              onChange={(e) => choose(e.target.value as Actor)}
            >
              {Object.entries(actors).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <select
          className="sc-mobile"
          aria-label="Mục thiết lập"
          value={id}
          onChange={(e) => go(e.target.value)}
        >
          {sections.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {(!data || m.invalid || m.error) && (
          <p role="alert" className="sc-warn">
            {m.error ||
              "Lỗi đọc bản lưu. Vui lòng kiểm tra trước khi tiếp tục."}
          </p>
        )}
        {notice && (
          <div role="status" className="sc-toast">
            {notice}
            <button aria-label="Đóng thông báo" onClick={() => say("")}>
              <X size={17} />
            </button>
          </div>
        )}
        <div className="sc-content" key={path}>
          {id === "overview" && (
            <>
              {banner}
              <div className="sc-stats">
                {(
                  [
                    [ClipboardCheck, pending.length, "Phiếu chờ", "audit"],
                    [Layers3, "v" + book.version, "Quy định mẫu", "sales"],
                    [Database, book.catalog.length, "Mã danh mục", "catalog"],
                    [ShieldCheck, gaps.length, "Cần đối soát", "audit"],
                  ] as const
                ).map(([Symbol, v, label, target]) => (
                  <button key={label} onClick={() => go(target)}>
                    <Symbol size={22} />
                    <span>
                      <b>{v}</b>
                      {label}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
              <div className="sc-grid">
                <article>
                  <h2>Kiểm tra nhanh</h2>
                  {(
                    [
                      [
                        Boxes,
                        "Cắt nhôm và hẹn giao",
                        "So chiều dài liền, hao hụt và lịch xe",
                        "catalog",
                      ],
                      [
                        UsersRound,
                        "Kiểm tra quyền",
                        "Xem ai được xuất dữ liệu theo đội",
                        "roles",
                      ],
                      [
                        BookOpenCheck,
                        "Kiểm tra công nợ",
                        "Xem cấp duyệt trước khi xuất hàng",
                        "sales",
                      ],
                      [
                        Database,
                        "Kiểm duyệt Excel",
                        "Ghép cột, phát hiện trùng và xác nhận",
                        "data",
                      ],
                    ] as const
                  ).map(([Symbol, name, desc, target]) => (
                    <button
                      key={target}
                      className="sc-row"
                      onClick={() => go(target)}
                    >
                      <Symbol size={20} />
                      <span>
                        {name}
                        <small>{desc}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </article>
                <article>
                  <h2>Phê duyệt của tôi</h2>
                  {pending.length ? (
                    pending.slice(0, 4).map((t) => (
                      <button
                        className="sc-row"
                        key={t.id}
                        onClick={() => go("audit")}
                      >
                        <ClipboardCheck size={20} />
                        <span>
                          {rules[t.key].label}
                          <small>
                            #{t.id} · {actors[t.actor]} · Chờ duyệt
                          </small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ))
                  ) : (
                    <p className="sc-ok">
                      <CheckCircle2 size={18} /> Không có phiếu chờ trong phạm
                      vi xem.
                    </p>
                  )}
                  <h3>Thử tình huống đầu tiên</h3>
                  <p>
                    Chọn vai Kế toán, chạy thử hạn mức và gửi phiếu. Đổi sang
                    Giám đốc để xem khác biệt và quyết định.
                  </p>
                  <button className="sc-primary" onClick={() => go("audit")}>
                    Mở sổ phê duyệt <ArrowRight size={16} />
                  </button>
                </article>
              </div>
            </>
          )}
          {id === "company" && (
            <>
              <article>
                <h2>{(crm && company?.name) || "VinaKIN Group"}</h2>
                <p>3 showroom · Hà Nội, Đà Nẵng, TP.HCM</p>
                <p>2 kho · Hà Nội và TP.HCM</p>
                {director && (
                  <>
                    <p>
                      {company?.address || "Chưa có địa chỉ mẫu"} · Mẫu in v
                      {companyVersion}
                    </p>
                    <a className="sc-primary" href={sales("company")}>
                      Hồ sơ công ty và logo <ArrowRight size={16} />
                    </a>
                  </>
                )}
              </article>
              {["finance", "director"].includes(actor) && (
                <Policies {...ctx} start="bank" />
              )}
            </>
          )}
          {id === "org" && <Organisation {...ctx} />}
          {id === "roles" && (
            <>
              <Entitlements {...ctx} />
              {canAudit && <Policies {...ctx} start="team" />}
            </>
          )}
          {id === "catalog" && (
            <>
              <Warehouse {...ctx} />
              {(actor === "warehouse" || director) && (
                <Policies {...ctx} start="kerf" />
              )}
              <Catalog {...ctx} compact />
            </>
          )}
          {id === "sales" && (
            <Policies
              {...ctx}
              start={rule === "deal" || rule === "days" ? rule : "credit"}
            />
          )}
          {id === "flow" && <Pipeline {...ctx} />}
          {id === "prints" && (
            <article>
              <h2>Mẫu in công ty · v{companyVersion}</h2>
              {crm ? (
                <>
                  <p>
                    {company?.name || "VinaKIN Group"} ·{" "}
                    {company?.address || "Chưa khai báo địa chỉ"}
                  </p>
                  {(["quote", "order"] as const).map((k) => {
                    const rows = m.rows(k);
                    return (
                      <details key={k}>
                        <summary>
                          {k === "quote" ? "Báo giá" : "Đơn hàng"} ·{" "}
                          {rows.length}
                        </summary>
                        {rows.map((r) => (
                          <a
                            className="sc-row"
                            key={r.id}
                            href={
                              (m.portable ? "business.html" : "") +
                              m.href(
                                k === "quote" ? "crm-quotes" : "crm-orders",
                                { view: r.id },
                              )
                            }
                          >
                            <span>
                              {r.id} · {r.status}
                              <small>
                                {r.companyVersion
                                  ? "Mẫu v" + r.companyVersion
                                  : r.sent || r.reservation !== undefined
                                    ? "Mẫu gốc"
                                    : "Xem lại mẫu hiện hành"}
                              </small>
                            </span>
                            <ChevronRight size={16} />
                          </a>
                        ))}
                      </details>
                    );
                  })}
                  <p>
                    Thông tin công ty được lưu khi gửi báo giá hoặc xác nhận
                    đơn. Bản nháp dùng thông tin hiện hành.
                  </p>
                </>
              ) : (
                <p>
                  Chọn vai trò CRM để đối chiếu chứng từ trong phạm vi được xem.
                </p>
              )}
            </article>
          )}
          {id === "data" && <Catalog {...ctx} />}
          {id === "links" && <Connections {...ctx} />}
          {id === "audit" && (
            <>
              {review}
              <article>
                <h2>Đối soát phiên bản mô phỏng</h2>
                <p>
                  Phiên bản chung v{book.version} · Kiểm tra những mục bị tác
                  động sau mỗi lần duyệt.
                </p>
                {Object.entries(book.received).map(([scope, v]) => {
                  const diff = gaps.some(([s]) => s === scope);
                  return (
                    <div className="sc-row" key={scope}>
                      <span>
                        {scope}
                        <small>
                          Đã nhận v{v} ·{" "}
                          {diff ? "Chờ cập nhật" : "Khớp quy định"}
                        </small>
                      </span>
                      {diff && canAudit ? (
                        <button
                          onClick={() =>
                            change(
                              {
                                ...book,
                                received: {
                                  ...book.received,
                                  [scope]: book.version,
                                },
                              },
                              "Đã đối soát " + scope + " v" + book.version,
                            )
                          }
                        >
                          Đồng bộ mẫu
                        </button>
                      ) : (
                        !diff && <CheckCircle2 size={17} />
                      )}
                    </div>
                  );
                })}
              </article>
              <article>
                <h2>Nhật ký trên trình duyệt</h2>
                <p>
                  Mỗi lần chỉ dùng một vai trò. Quyền và thiết bị thật giữ
                  nguyên.
                </p>
                {book.journal
                  .filter((x) => canAudit || x.by === actor)
                  .map((x, i) => (
                    <div key={i} className="sc-row">
                      <span>
                        {x.text}
                        <small>
                          {actors[x.by]} ·{" "}
                          {new Date(x.at).toLocaleString("vi-VN")}
                        </small>
                      </span>
                    </div>
                  ))}
              </article>
            </>
          )}
          {id === "ai" && <Assistant {...ctx} />}
          {!!relatedPages.length && (
            <article>
              <h2>Thiết lập trong CRM</h2>
              <div className="sc-links">
                {relatedPages.map((p) => (
                  <a className="sc-row" key={p.key} href={sales(p.key)}>
                    <span>
                      {p.name}
                      <small>{p.info}</small>
                    </span>
                    <ArrowRight size={16} />
                  </a>
                ))}
              </div>
            </article>
          )}
          <footer>
            Chỉ dùng dữ liệu giả định. Mô phỏng lưu trong trình duyệt. Không
            nhập thông tin thật.
          </footer>
        </div>
      </main>
      <dialog className="sc-dialog" ref={dialog} aria-label="Tìm thiết lập">
        <div className="sc-actions">
          <Search size={18} />
          <input
            placeholder="Tìm theo tên hoặc từ khóa"
            aria-label="Tìm theo tên"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button
            aria-label="Đóng tìm kiếm"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {results.map((x) => (
          <a
            key={x.href}
            href={x.href}
            className="sc-row"
            onClick={() => dialog.current?.close()}
          >
            <span>
              {x.name}
              <small>{x.info}</small>
            </span>
            <ArrowRight size={16} />
          </a>
        ))}
        {!results.length && <p>Không tìm thấy mục phù hợp.</p>}
      </dialog>
    </div>
  );
}
