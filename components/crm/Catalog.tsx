"use client";
import { MarketingRecords } from "../../shared/shell/MarketingRecords";
import { kinds as excelSources } from "../../modules/excel/logic/catalog";
import { useState, useEffect, Fragment, type ReactNode } from "react";
import { menu, type ModuleSlug } from "../../config/business-menu.config";
import {
  extensions,
  isExtension,
  type PageSlug,
} from "../../config/group.config";
import { GroupWorkspace } from "./GroupWorkspace";
import { SalesMetrics } from "./SalesMetrics";
import { SalesProvider, useSales, type SalesScope } from "./useSales";
import { QuickBar } from "./QuickBar";
import { Trail } from "./relations/RelationUI";
import { kindFor } from "../../lib/crm/relations";
import { SalesPage } from "./SalesPage";
import {VisitArea} from "../../modules/visits/preview";
import {ExcelButton, ExcelProvider, SourceLink} from "../../modules/excel/Excel";
import { positions, titles } from "../../lib/group/model";
import { setDemoRole, useDemoRole } from "./useGroup";
import { tags } from "../../config/crm-tags.config";
import { screenState, getTagsByModule } from "../../lib/crm/tag-helpers";
import { BusinessMenuIcon, MenuLink } from "./BusinessMenuIcon";
import { useSetting, useTheme } from "./Appearance";
import { SuiteBrand, HeaderPanel, HeaderTools } from "./SuiteHeader";
import { LauncherMenu } from "./Launcher";
import { intro, presentationSteps, Progress, Summary } from "./SalesDemo";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Grid3X3,
  Layers,
  LayoutGrid,
  Menu,
  MessagesSquare,
  MousePointerClick,
  PanelLeft,
  Search,
  X,
} from "lucide-react";

const groups: Record<number, string> = {
  10: "Tổng quan",
  20: "Kinh doanh",
  80: "Sản phẩm",
  110: "Phân tích & hệ thống",
};
type Props = {
  slug: PageSlug;
  live?: boolean;
  visits?: ReactNode;
  path: string;
  selected?: string;
  portable?: boolean;
  view?: string;
  query?: Record<string, string>;
  /** Màn khách từ web của phiên thật. Trang truyền vào để bản tĩnh không chứa nó. */
  customers?: ReactNode;
};
export default function Catalog({
  slug,
  path,
  selected,
  portable = false,
  live = false,
  visits,
  view,
  query = {},
  customers,
}: Props) {
  const [luxury] = useSetting("vk.crm.style.v1", "luxury", "classic"),
    [mini, collapse] = useSetting("vk.crm.mini", "1", "0"),
    [preference, toggle] = useTheme();
  const [mobile, show] = useState(false);
  const [slide, move] = useState<number | null>(null);
  const presenting = slide !== null;
  const active = presenting ? presentationSteps[slide] : slug;
  const light = preference;
  const selectedRole = useDemoRole(live);
  const preview = !live && typeof window !== "undefined"
    ? (window as Window & { vkV5?: { profile?: string; crmTeam?: { team: string }; crmSale?: { team: string }; crmRole?: "manager" | "director" | "sale" } }).vkV5
    : undefined;
  const role = preview?.crmTeam ? "manager" : preview?.crmSale ? "sale" : preview?.crmRole ?? selectedRole;
  const dealer = !live && role === "dealer" && !isExtension(slug);
  const workspace = active === "crm-workspace";
  const group =
    !presenting &&
    (workspace ||
      isExtension(active) ||
      active === "crm-orders" ||
      active === "crm-quotes");
  const showLegacy = !live && !isExtension(active) && !dealer;
  const sales: SalesScope | undefined =
    !showLegacy || presenting || isExtension(active)
      ? undefined
      : {
          role,
          slug: active,
          portable,
          initial: {
            ...query,
            ...(view ? { view } : {}),
            ...(selected ? { tag: selected } : {}),
          },
        };
  const current =
    [...menu, ...extensions].find((m) => m.slug === active) ?? menu[0];
  const all = active === "crm-all";
  const href = (id: PageSlug) => (portable ? "#" + id : "/crm/" + id.slice(4));
  const hero = live || isExtension(active) || dealer ? null : intro(active);
  function step(next: number | null) {
    move(next);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if (
        document.querySelector("dialog[open],:popover-open") ||
        e.target instanceof HTMLInputElement
      )
        return;
      if (e.key === "Escape") {
        show(false);
        if (presenting) step(null);
      }
      if (slide !== null) {
        if (e.key === "ArrowRight" && slide < presentationSteps.length - 1)
          step(slide + 1);
        if (e.key === "ArrowLeft" && slide > 0) step(slide - 1);
      }
    };
    document.addEventListener("keydown", keyboard);
    return () => document.removeEventListener("keydown", keyboard);
  }, [presenting, slide]);
  const visibleMenu = menu
    .filter(
      (m) =>
        !live ||
        ["crm-workspace", "crm-orders", "crm-quotes"].includes(
          m.slug,
        ) ||
        (!!customers && m.slug === "crm-customers") ||
        (!!visits && m.slug === "crm-activities"),
    );
  const shell = (
    <div
      className={[
        "shell",
        light ? "light" : "executive",
        "vn-business",
        sales ? "vk-atelier" : "",
        sales && luxury ? "vk-modern" : "",
        sales && kindFor(active) ? "rel-shell" : "",
        mini ? "mini" : "",
        mobile ? "expanded" : "",
        presenting ? "presenting" : "",
      ].join(" ")}
    >
      <LauncherMenu portable={portable} light={light} previews={!live} />
      <header className="bar vn-head">
        <SuiteBrand>
          <button
            className="drawer-open vn-nav"
            aria-label="Mở menu"
            aria-expanded={mobile}
            onClick={() => show(true)}
          >
            <Menu size={19} />
          </button>
          {sales && kindFor(active) ? (
            <Trail label={current.label} />
          ) : (
            <h1>{current.label}</h1>
          )}
        </SuiteBrand>
        <div className="toolbar">
          {presenting ? (
            <div className="deck">
              <button
                className="round"
                aria-label="Trang trước"
                disabled={slide === 0}
                onClick={() => step(slide - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <span aria-live="polite">
                {slide + 1} / {presentationSteps.length}
              </span>
              <button
                className="round"
                aria-label="Trang sau"
                disabled={slide === presentationSteps.length - 1}
                onClick={() => step(slide + 1)}
              >
                <ChevronRight size={18} />
              </button>
              <button
                className="round"
                aria-label="Thoát trình bày"
                title="Thoát (Esc)"
                onClick={() => step(null)}
              >
                <X size={18} />
              </button>
            </div>
          ) : sales ? (
            <QuickBar
              chat={portable ? "chat.html" : "/crm/chat"}
              present={role === "director" ? () => step(0) : undefined}
            />
          ) : (
            <HeaderTools
              light={light}
              toggle={toggle}
              present={
                !live && !dealer && role === "director"
                  ? { label: "Trình bày", run: () => step(0) }
                  : undefined
              }
              extras={
                <a href={portable ? "chat.html" : "/crm/chat"}>
                  <MessagesSquare size={17} />
                  VINAKIN CHAT
                </a>
              }
              account={
                !live && role ? (
                  <HeaderPanel
                    title="Tài khoản"
                    account={titles[role]
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  >
                    <p>{titles[role]}</p>
                  </HeaderPanel>
                ) : undefined
              }
            />
          )}
        </div>
      </header>
      {mobile && (
        <button
          className="scrim"
          aria-label="Đóng thanh điều hướng"
          onClick={() => show(false)}
        />
      )}
      <aside>
        <nav aria-label="CRM Kinh doanh">
          {visibleMenu.map((item) => (
              <Fragment key={item.slug}>
                {groups[item.order] && (
                  <div className="group-label">{groups[item.order]}</div>
                )}
                <MenuLink
                  item={item}
                  collapsed={mini && !mobile}
                  path={path}
                  href={
                    item.slug === "crm-activities" && !live
                      ? href(item.slug) +
                        (role === "sale" ? "?tour=all" : "?tour=all&vt=track")
                      : href(item.slug)
                  }
                />
              </Fragment>
            ))}
          <div className="group-label">Cộng tác</div>
          {extensions
            .filter((e) => e.slug === "crm-design")
            .map((e) => (
              <MenuLink
                key={e.slug}
                path={path}
                collapsed={mini && !mobile}
                href={href(e.slug)}
                item={{
                  ...e,
                  iconMode: "lucide",
                  activeIcon: e.icon,
                  tooltip: e.label,
                }}
              />
            ))}
        </nav>
        <button
          className="collapse"
          aria-label={mini ? "Mở rộng menu" : "Thu gọn menu"}
          aria-expanded={!mini}
          onClick={collapse}
        >
          <PanelLeft size={17} />
          {!mini && "Thu gọn menu"}
        </button>
        <button className="drawer-close" onClick={() => show(false)}>
          <X size={16} />
          Đóng menu
        </button>
      </aside>
      {!presenting && !mobile && (
        <nav className="vk-phone-bar" aria-label="Lối tắt kinh doanh">
          {visibleMenu.filter(item=>["crm-workspace","crm-customers","crm-deals","crm-orders"].includes(item.slug)).map(item=>(
            <a key={item.slug} href={href(item.slug)} aria-current={item.slug===active?"page":undefined}>
              <BusinessMenuIcon name={item.icon} active={item.slug===active}/>
              {item.slug==="crm-workspace"?"Dashboard":item.slug==="crm-deals"?"Cơ hội":item.label}
            </a>
          ))}
          <button type="button" onClick={()=>show(true)}><Menu size={19}/>Thêm</button>
        </nav>
      )}
      <ExcelProvider>
        <main>
          <div className="sheet">
            {!live && !presenting && !isExtension(active) && (
              <div className="vx-toolbar">
                {sales && <ExcelButton slug={active} />}
                <div className="sx-role">
                  {preview?.profile ? (
                    <span aria-label="Tài khoản đang xem">
                      {titles[role]} · {preview.profile}
                      {(preview.crmTeam || preview.crmSale) && <strong> · Đội {(preview.crmTeam ?? preview.crmSale)?.team}</strong>}
                    </span>
                  ) : (
                    <>
                      <label>
                        Vai trò{" "}
                        <select
                          aria-label="Vai trò"
                          value={role}
                          onChange={(e) =>
                            setDemoRole(
                              e.target.value as (typeof positions)[number],
                            )
                          }
                        >
                          {positions.map((p) => (
                            <option key={p} value={p}>
                              {titles[p]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {role === "manager" && portable && (
                        <a href="v5/permissions.html#3.10">Chọn quản lý có mã đội</a>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
            {portable && !live && !preview && !presenting && !dealer && slug==="crm-customers" &&
              <MarketingRecords role={role} mode="sales"/>}
            {live && slug === "crm-customers" && customers}
            {live && slug === "crm-activities" && visits}
            {live &&
              !group &&
              !(slug === "crm-customers" && customers) &&
              !(slug === "crm-activities" && visits) && (
                <section className="panel sx">
                  <h2>Phân hệ chưa kết nối</h2>
                  <p>Chức năng này chỉ có trong phiên dùng dữ liệu mẫu.</p>
                  <a className="sx-link" href={href("crm-workspace")}>
                    Về Dashboard
                  </a>
                </section>
              )}
            {dealer && (
              <section className="panel">
                <h2>Cổng đại lý</h2>
                <p>
                  Đăng ký công trình và theo dõi đơn của bạn tại Cổng đại lý.
                </p>
                <a
                  className="customer-button primary"
                  href={href("crm-dealer")}
                >
                  Mở Cổng đại lý
                </a>
              </section>
            )}
            {showLegacy && presenting && hero && (
              <section className="hero">
                <Progress />
                <h2>{hero.title}</h2>
                <p>{hero.subtitle}</p>

                <svg
                  className="circuit"
                  aria-hidden="true"
                  viewBox="0 0 340 120"
                >
                  <path d="M340 20H250L230 40H170M340 60H280L262 78H200L186 92H120M340 100H300L290 110H230" />
                  <circle cx="170" cy="40" r="3" />
                  <circle cx="120" cy="92" r="3" />
                  <circle cx="230" cy="110" r="3" />
                </svg>
                <div className="mascot" aria-hidden="true" />
              </section>
            )}
            {showLegacy && !presenting && !isExtension(active) && selected && (
              <TagDetail
                key={selected}
                slug={active}
                selected={selected}
                back={href(active)}
              />
            )}
            {showLegacy && !isExtension(active) && (
              <>
                {presenting ? (
                  <Summary slug={active} href={href} />
                ) : (
                  <VisitArea>
                    <SalesPage />
                  </VisitArea>
                )}
                {!presenting &&
                  (all ? (
                    <TagGrid slug={active} href={href(active)} />
                  ) : (
                    <details className="tools-list">
                      <summary>Chức năng liên quan</summary>
                      <TagGrid slug={active} href={href(active)} />
                    </details>
                  ))}
              </>
            )}
            {group && !dealer && (live || role !== "manager") && (
              <GroupWorkspace
                slug={active}
                href={href}
                selected={
                  view &&
                  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(view)
                    ? view
                    : undefined
                }
                live={live}
              />
            )}
            <footer>
              VinaKIN · CRM Kinh doanh{" "}
              <span>
                {live
                  ? "VinaKIN Group"
                  : "Dữ liệu giả định · 18/12/2026 · Đơn vị VND"}
              </span>
            </footer>
          </div>
        </main>
      </ExcelProvider>
    </div>
  );
  return (
    <Stage key={active + role} sales={sales}>
      {shell}
    </Stage>
  );
}
// The top bar and the page body read the same sales data, so one provider
// covers both. Pages without sample sales data get no provider at all.
function Stage({
  sales,
  children,
}: {
  sales?: SalesScope;
  children: ReactNode;
}) {
  return sales ? (
    <SalesProvider {...sales}>{children}</SalesProvider>
  ) : (
    children
  );
}
const tagGroups = [
  { kind: "all", title: "Tất cả thẻ", icon: Grid3X3 },
  { kind: "module", title: "Phân hệ", icon: LayoutGrid },
  { kind: "action", title: "Thao tác", icon: MousePointerClick },
  { kind: "subfeature", title: "Chức năng chi tiết", icon: Layers },
] as const;

const tagStatus: Record<string, string> = {
  "action-create": "Chọn loại hồ sơ được phép tạo.",
  "action-import":
    "Nhập tệp .xlsx, .csv cho " + excelSources.length + " loại dữ liệu, xem lỗi trước khi lưu và hoàn tác được. Hoặc nhập nhiều trang tính liên kết theo mã.",
  "action-from-customer": "Chọn khách để tạo cơ hội, báo giá hoặc đơn mua lại.",
  "action-from-deal":
    "Mở cơ hội để lập báo giá hoặc tạo đơn và trình duyệt.",
  "action-convert-lead":
    "Mở danh sách tiềm năng để kiểm tra và chuyển đổi hồ sơ.",
  "action-ai-ad-image": "Minh họa bằng SVG. Chưa kết nối dịch vụ tạo ảnh.",
  "action-ai-report": "Gợi ý theo quy tắc. Chưa kết nối AI.",
  "activity-route": "Lập tuyến tuần, duyệt điểm ghé, kiểm tra ảnh và GPS mô phỏng.",
  "report-promotion": "Chưa có báo cáo khuyến mại riêng. Có thể xem báo giá.",
  "report-ecommerce": "Chưa có nguồn dữ liệu gian hàng.",
  "product-points": "Minh họa quy đổi điểm, chưa ghi nhận giao dịch.",
  "product-discount-accumulated": "Tính thử chiết khấu tích lũy.",
  "product-discount-order": "Tính thử chiết khấu đơn hàng.",
};
function target(slug: string, context: ModuleSlug, portable: boolean) {
  const root = (code: string) => (portable ? "#crm-" : "/crm/") + code;
  const local = context.slice(4);
  const aliases: Record<string, string> = {
    "action-create": "all?op=action-create",
    "action-import": "all?op=action-import",
    "action-convert-lead": "customers?tab=Tiềm năng",
    "action-from-customer": "all?op=action-from-customer",
    "action-from-deal": "deals?metric=0",
    "action-filter": "products",
    "action-search": local === "all" ? "customers" : local,
    "action-ai-ad-image": "products?layout=cards&source=art",
    "action-ai-report": "ai-center",
    "report-debt": "reports?period=Năm&tab=Công nợ",
    "report-inventory": "reports?tab=Hàng hóa",
    "report-pipeline-pool": "deals?tab=Ao cơ hội",
    "report-promotion": "reports?tab=Báo giá&source=promo",
    "report-ecommerce": "all?tag=report-ecommerce",
    "activity-task": "activities?view=new&type=Nhiệm vụ",
    "activity-call": "activities?view=new&type=Cuộc gọi",
    "crm-activities": "activities?tour=all",
    "activity-route": "activities?tour=all&vt=track",
    "activity-meeting": "activities?view=new&type=Lịch hẹn",
    "product-discount-accumulated":
      "products?tab=Chiết khấu %26 điểm&section=CKTL",
    "product-discount-order": "products?tab=Chiết khấu %26 điểm&section=CKĐH",
    "product-points": "products?tab=Chiết khấu %26 điểm&section=DOIDIEM",
  };
  return root(aliases[slug] ?? slug.slice(4));
}
function TagGrid({ slug, href }: { slug: ModuleSlug; href: string }) {
  const sales=useSales();
  const [q, query] = useState("");
  const [kind, choose] = useState<(typeof tagGroups)[number]["kind"]>("all");
  const rows = slug === "crm-all" ? tags : getTagsByModule(slug);
  const map = screenState();
  const matching = rows.filter((t) =>
    [t.label, t.kind, t.slug, "alias" in t ? t.alias : ""]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  const result = matching.filter((t) => kind === "all" || t.kind === kind);
  return (
    <section className="tag-catalog">
      {slug === "crm-all" && (
        <SalesMetrics
          label="Lọc theo nhóm thẻ"
          items={tagGroups.map((group) => ({
            ...group,
            value:
              group.kind === "all"
                ? matching.length
                : matching.filter((t) => t.kind === group.kind).length,
            pressed: kind === group.kind,
            select: () => choose(group.kind),
          }))}
        />
      )}
      <div className="section-title">
        <h2 aria-live="polite">{result.length} thẻ chức năng</h2>
        <label className="finder">
          <Search size={16} />
          <input
            type="search"
            aria-label="Tìm chức năng"
            placeholder="Tên, nhóm, mã thẻ…"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </label>
      </div>
      <div className="tag-grid">
        {result.map((t) => {
          const here = slug === "crm-all" && t.slug === slug;
          return (
          <div className="vx-tag" key={t.slug}>
          <a
            className="panel"
            href={href + "?tag=" + t.slug}
            aria-current={here ? "page" : undefined}
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey) return;
              if (here) {
                const detail = document.querySelector<HTMLElement>('[data-tag="crm-all"]');
                if (detail) {
                  e.preventDefault();
                  detail.focus();
                  detail.scrollIntoView({ block: "center" });
                }
                return;
              }
              e.preventDefault();
              if (t.slug === "crm-activities" && sales.leader)
                location.assign(sales.href("crm-activities", { tour: "all", vt: "track" }));
              else location.assign(target(t.slug, slug, href.startsWith("#")));
            }}
          >
            <span className="tag-icon">
              <BusinessMenuIcon name={t.iconKey} />
            </span>
            <div>
              <h3>{t.label}</h3>
              <p>{tagStatus[t.slug] ?? t.description}</p>
              <small>
                {"alias" in t && t.alias ? t.alias + " · " : ""}
                {t.slug}{here && " · Đang xem"}
              </small>
            </div>
            {here ? <strong>Chi tiết</strong> : <ChevronRight size={15} aria-hidden />}
          </a>
          <div className="vx-tools"><SourceLink slug={t.slug}/><ExcelButton slug={t.slug} compact/></div>
          </div>
          );
        })}
      </div>
      {!result.length && <p>Không tìm thấy chức năng.</p>}
      <p className="map-status" role="status">
        {map.status === "unconfigured"
          ? "Chưa cấu hình bản đồ màn hình MISA"
          : map.status === "invalid"
            ? "Sai bản đồ tại vị trí " + map.positions.join(", ")
            : "Đã đối chiếu bản đồ màn hình"}
      </p>
    </section>
  );
}
function TagDetail({
  slug,
  selected,
  back,
}: {
  slug: ModuleSlug;
  selected: string;
  back: string;
}) {
  const [notice, notify] = useState("");
  const detail = (slug === "crm-all" ? tags : getTagsByModule(slug)).find(
    (t) => t.slug === selected,
  );
  useEffect(() => {
    if (!detail || (selected !== "crm-all" && selected !== "report-ecommerce")) return;
    const frame = requestAnimationFrame(() => {
      const panel = document.querySelector<HTMLElement>(".detail[data-tag]");
      panel?.focus();
      panel?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [detail, selected]);
  if (!detail) return <p>Thẻ không thuộc phân hệ này.</p>;
  return (
    <section className="detail panel" aria-label="Chi tiết thẻ" data-tag={selected} tabIndex={-1}>
      <div className="section-title">
        <span className="tag-icon">
          <BusinessMenuIcon name={detail.iconKey} />
        </span>
        <h2>{detail.label}</h2>
        <a className="round" aria-label="Đóng chi tiết thẻ" href={back}>
          <X size={17} />
        </a>
      </div>
      <p>{tagStatus[selected] ?? detail.description}</p>
      <ExcelButton slug={detail.slug} compact/>
      {selected !== "report-ecommerce" && selected !== slug && (
        <a
          className="text-link"
          href={target(selected, slug, back.startsWith("#"))}
        >
          Mở chức năng →
        </a>
      )}
      <div className="tag-code">
        <code>{detail.slug}</code>
        <button
          className="customer-button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(detail.slug);
              notify("Đã sao chép");
            } catch {
              notify("Hãy chọn mã thẻ để sao chép");
            }
          }}
        >
          <Copy size={16} /> Sao chép
        </button>
        <span role="status">{notice}</span>
      </div>
      <details>
        <summary>Thông tin thẻ</summary>
        <p>Quyền yêu cầu · {detail.permissions.join(", ")}</p>
        {!tagStatus[selected] &&
          detail.acceptanceCriteria.map((x) => <p key={x}>{x}</p>)}
        <p>Nguồn đối chiếu chờ xác minh</p>
      </details>
    </section>
  );
}
