"use client";
import {
  useState,
  useSyncExternalStore,
  useEffect,
  useMemo,
  useRef,
} from "react";
import {
  ArrowRight,
  Boxes,
  Building2,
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
import { canConnect, chosen, remember } from "./logic/preview-identity";
import { rememberOperator, operatorSelected } from "./logic/operator-switch";
import { Channels } from "../operations/Channels";
import { useOperations } from "../operations/state";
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
import { Catalog, TableDensity } from "./center/Catalog";
import { settingsStorage as storage } from "./logic/grid-density";
import {activeAdmin,openStudio} from "../../shared/shell/preview";
import { DocumentImpact } from "./center/DocumentImpact";
import { Overview } from "./center/Overview";
import { NetworkTools } from "./center/NetworkEditor";
import { silhouette } from "./center/NetworkMap";
import { Directory, directoryLinks } from "./center/Directory";
import { CompanyProfile } from "./center/CompanyProfile";
import { Verification } from "./center/Verification";
import { reviewScope, scopes } from "./logic/impact";

const sections = [
  ["overview", "Tổng quan hệ thống", LayoutDashboard, "look reminders"],
  ["company", "Doanh nghiệp", Building2, "company places"],
  ["org", "Tổ chức và nhân sự", Network, "handoff availability"],
  ["roles", "Người dùng và phân quyền", UsersRound, "roles"],
  ["catalog", "Quản lý danh mục", Boxes, "lists codes fields extras"],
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

const watch = (fn: () => void) => {
  const names = [
    "storage",
    "hashchange",
    "pageshow",
    "vk-settings-change",
    "vk-group",
  ];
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
  operating?: boolean;
  book: Book;
  actor: Actor;
  change: (
    next: Book,
    message: string,
    bank?: Ticket,
    saved?: () => void,
    failed?: (message: string) => void,
  ) => void;
  go: (id: string, key?: Rule) => void;
  companyVersion: number;
  portable: boolean;
};
function IntegrationPanel({
  role,
  portable,
}: {
  role: "director" | "admin" | "finance" | "marketing";
  portable: boolean;
}) {
  const { ctx, notice, say } = useOperations(role, 0, portable);
  if (!ctx)
    return (
      <article role="alert">
        Không đọc được cấu hình kết nối. Đã khóa ghi.
      </article>
    );
  return (
    <div className="op sc-content">
      {notice && (
        <p className="sc-toast" role="status">
          {notice}
          <button onClick={() => say("")}>Đóng</button>
        </p>
      )}
      <Channels ctx={ctx} />
    </div>
  );
}
export function Center({ portable = false }: { portable?: boolean }) {
  const demo = useDemoRole(false);
  const operating = useSyncExternalStore(watch, () => {
    try {
      return portable && operatorSelected(sessionStorage, activeAdmin());
    } catch {
      return false;
    }
  }, () => false);
  const actor = useSyncExternalStore(
    watch,
    () => {
      try {
        const selected=chosen(sessionStorage)?.actor ?? demo;
        if(portable&&selected==="admin"&&!activeAdmin())return null;
        return selected;
      } catch {
        return null;
      }
    },
    () => demo,
  );
  const [problem, warn] = useState("");
  if (!actor || actor === "dealer" || problem)
    return (
      <main className="shell sc">
        <article role="alert">
          {problem ||
            "Không thể xác minh vai trò vào Thiết lập. Vui lòng chọn lại tài khoản."}
          {portable&&<p><a href="vinakin-id.html">Chọn tài khoản mẫu</a></p>}
        </article>
      </main>
    );
  const role = actor === "director" || actor === "manager" ? actor : "sale";
  return (
    <SalesProvider role={role} slug="crm-all" initial={{}} portable={portable}>
      <Workspace
        key={actor + String(operating)}
        operating={operating}
        actor={actor}
        choose={(selection) => {
          try {
            const who = selection==="operator"?"admin":selection;
            if (
              (who === "manager" || who === "director" || who === "sale") &&
              !setDemoRole(who)
            )
              throw Error();
            if (portable && selection === "operator") rememberOperator(sessionStorage);
            else remember(sessionStorage, who);
            window.dispatchEvent(new Event("vk-settings-change"));
          } catch {
            warn(
              "Không thể lưu vai trò. Vui lòng kiểm tra quyền lưu của trình duyệt.",
            );
          }
        }}
      />
    </SalesProvider>
  );
}
function Workspace({
  actor,
  operating,
  choose,
}: {
  actor: Actor;
  operating: boolean;
  choose: (a: Actor | "operator") => void;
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
  const focusScope = scopes.find((s) => encodeURIComponent(s) === ruleKey);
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
    const dismiss = () => say("");
    window.addEventListener("hashchange", dismiss);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("hashchange", dismiss);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (tab === "audit" && (focusScope || ruleKey === "versions")) {
      const section = document.getElementById(
        "sc-audit-" + (focusScope ?? "versions"),
      );
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: "center" });
    }
  }, [path, tab, ruleKey, focusScope]);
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
  const checks = scopes.map((scope) => reviewScope(book, scope, company?.bank));
  const gaps = checks.filter((item) => item.pending);

  const canAudit = director || actor === "admin";
  const networkPending = canAudit ? (book.network?.pending.length ?? 0) : 0;
  const regionPending = canAudit ? (book.territories?.pending.length ?? 0) : 0;
  const projectPending = director
    ? (book.territories?.visits.filter((v) => v.stage === "Chờ duyệt").length ??
      0)
    : 0;
  const rightsPending = canAudit ? (book.registry?.pending.length ?? 0) : 0;
  const visibleSections = sections.filter(
    ([k]) => k !== "links" || canConnect(actor),
  );
  const links = [
    ...visibleSections.map(([key, name]) => ({
      name,
      href: "#" + key,
      info: "Hệ thống",
    })),
    ...directoryLinks(actor),
    ...pages.map((p) => ({ name: p.name, href: sales(p.key), info: p.info })),
  ];
  const results = links
    .filter((x) => searchApp(x.name + " " + x.info).includes(searchApp(query)))
    .filter((x, i, rows) => rows.findIndex((row) => row.href === x.href) === i);
  const go = (key: string, rule?: Rule) => {
    location.hash = key + (rule ? "/" + rule : "");
    say("");
  };
  const change: Context["change"] = (next, message, bank, saved, failed) => {
    const save = () => {
      try {
          if (m.portable && actor === "admin") {
            const current = activeAdmin();
            if (!current || operating !== operatorSelected(sessionStorage, current))
              throw Error("Vai trò đã đổi. Hãy mở lại Thiết lập.");
          }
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
        (failed ?? say)(
          e instanceof Error && e.name !== "ZodError"
            ? e.message
            : "Không lưu được. Vui lòng kiểm tra dữ liệu và dung lượng trình duyệt.",
        );
      }
    };
    if (navigator.locks) void navigator.locks.request(storage, save);
    else save();
  };
  const ctx = { actor, book, change, go, companyVersion, portable: m.portable, operating };
  const rule = Object.hasOwn(rules, ruleKey) ? (ruleKey as Rule) : undefined;
  const nav = visibleSections.map(([key, label, Symbol]) => (
    <a
      key={key}
      href={"#" + key}
      aria-current={id === key ? "page" : undefined}
    >
      <Symbol size={18} />
      {label}
      {key === "roles" && rightsPending + regionPending > 0 && (
        <small>{rightsPending + regionPending}</small>
      )}
      {key === "org" && projectPending > 0 && <small>{projectPending}</small>}
      {key === "audit" && pending.length+networkPending > 0 && <small>{pending.length+networkPending}</small>}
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
            <HeaderPanel
              title="Thông báo"
              count={
                pending.length +
                networkPending +
                gaps.length +
                rightsPending +
                regionPending +
                projectPending
              }
            >
              <p>
                {pending.length+networkPending} phiếu chờ · {gaps.length} mục cần đối soát
              </p>
              {networkPending > 0 && <a href="#audit">{networkPending} đề nghị địa điểm</a>}
              {regionPending > 0 && (
                <a href="#roles/regional">
                  {regionPending} đề nghị quyền xem miền
                </a>
              )}
              {projectPending > 0 && (
                <a href="#org/projects">
                  {projectPending} công trình chờ duyệt
                </a>
              )}
              {rightsPending > 0 && (
                <a href="#roles/pending">
                  {rightsPending} phiếu quyền chờ xác nhận
                </a>
              )}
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
              <p>{operating ? "Vận hành" : actors[actor]} · Dữ liệu mẫu</p>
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
            {m.portable&&actor==="admin"&&<button type="button" onClick={openStudio} className="sc-primary"><Layers3 size={16}/>Chỉnh trang</button>}
            {(id === "overview" || (id === "roles" && !m.portable)) && (
              <a
                className="sc-primary"
                href={
                  m.portable
                    ? "#roles"
                    : "/system/permission/access-control/user"
                }
              >
                <UsersRound size={17} /> Hệ thống · Phân quyền
              </a>
            )}
            <span className="sc-flag">Dữ liệu mẫu</span>
            <select
              aria-label="Vai trò thử"
              value={operating?"operator":actor}
              onChange={(e) => choose(e.target.value as Actor|"operator")}
            >
              {m.portable && <option value="operator">Vận hành · mẫu</option>}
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
          {id === "links" && !canConnect(actor) && (
            <option value="links" disabled>
              Không có quyền kết nối
            </option>
          )}
          {visibleSections.map(([key, label]) => (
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
          {id === "catalog" && !ruleKey && <TableDensity {...ctx} />}
          <Directory ctx={ctx} page={id} tab={ruleKey}>
            {id === "overview" && (
              <Overview
                ctx={ctx}
                book={book}
                canOperate={actor === "warehouse" || director}
                pending={pending}
                checks={checks}
                crm={crm}
              />
            )}
            {id === "company" && (
              <>
                <CompanyProfile {...ctx} />
                {["finance", "director"].includes(actor) && (
                  <Policies {...ctx} start="bank" />
                )}
              </>
            )}
            {id === "org" && <Organisation {...ctx} siteId={ruleKey} />}
            {id === "roles" && (
              <>
                {(!canAudit || ruleKey === "trial") && (
                  <Entitlements {...ctx} />
                )}
                {canAudit && <Policies {...ctx} start="team" />}
              </>
            )}
            {id === "catalog" && (
              <>
                <Warehouse {...ctx} />
                {(actor === "warehouse" || director) && (
                  <Policies {...ctx} start="kerf" />
                )}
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
                    <DocumentImpact initial={ruleKey} />
                    <p>
                      Thông tin công ty được lưu khi gửi báo giá hoặc xác nhận
                      đơn. Bản nháp dùng thông tin hiện hành.
                    </p>
                  </>
                ) : (
                  <p>
                    Chọn vai trò CRM để đối chiếu chứng từ trong phạm vi được
                    xem.
                  </p>
                )}
              </article>
            )}
            {id === "data" && <Catalog {...ctx} />}
            {id === "links" &&
              canConnect(actor) &&
              (ruleKey === "status" ? (
                <Connections {...ctx} />
              ) : (
                <IntegrationPanel role={actor} portable={m.portable} />
              ))}
            {id === "audit" && (
              <>
                {networkPending > 0 && <article className="sc-heading">
                  <h2>Địa điểm chờ duyệt</h2>
                  <NetworkTools ctx={ctx} shape={silhouette}/>
                </article>}
                {review}
                <Verification {...ctx} />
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
          </Directory>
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
