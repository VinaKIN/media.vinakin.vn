import {
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  Check,
  ContactRound,
  House,
  Megaphone,
  MessagesSquare,
  Pin,
  Rows3,
  Search,
  Settings,
  WalletCards,
  LayoutDashboard,
  FolderKanban,
  Workflow,
  X,
} from "lucide-react";
import { attachLauncher } from "./launcher-behavior";
import { SuiteLinks } from "../../shared/shell/SuiteLinks";
import { PreviewDock } from "../../modules/hub/Dock";
import { PageStudio } from "../../shared/shell/PageStudio";
import { marketingEntry, canOpenMarketingPreview } from "../../shared/shell/marketing-entry";

export function LauncherButton() {
  return (
    <button
      type="button"
      className="vk-switch"
      popoverTarget="vk-picker"
      aria-label="Chuyển ứng dụng"
      title="Chuyển ứng dụng"
    >
      <span aria-hidden="true">
        <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor">
          {Array.from({ length: 9 }, (_, i) => (
            <rect
              key={i}
              x={1 + (i % 3) * 7}
              y={1 + Math.floor(i / 3) * 7}
              width="4"
              height="4"
              rx="1.15"
            />
          ))}
        </svg>
      </span>
    </button>
  );
}

export function LauncherMenu({
  home = false,
  marketing = false,
  marketingV10 = false,
  portable = false,
  light = false,
  chat = false,
  hr = false,
  center = false,
  suite,
  previews = portable || hr || !!suite || center,
  showDock = true,
}: {
  marketing?: boolean;
  marketingV10?: boolean;
  home?: boolean;
  portable?: boolean;
  light?: boolean;
  chat?: boolean;
  hr?: boolean;
  center?: boolean;
  suite?: "people" | "workflow" | "payroll";
  previews?: boolean;
  showDock?: boolean;
}) {
  const homeHref = portable ? "home.html" : "/home";
  const workflowHref = portable ? "workflow.html" : "/workflow";
  const v10 = canOpenMarketingPreview(portable, previews);
  const main = [
    {
      id: "marketing",
      label: "CRM Marketing",
      info: "Nội dung và chiến dịch",
      Icon: Megaphone,
      href: marketingEntry(portable, previews),
      current: marketing && (!v10 || marketingV10),
    },
    {
      id: "business",
      label: "CRM Kinh doanh",
      info: "Khách hàng và doanh số",
      Icon: BriefcaseBusiness,
      href: portable ? "business.html" : "/crm/workspace",
      current: !home && !marketing && !chat && !hr && !suite && !center,
    },
    {
      id: "chat",
      label: "VINAKIN CHAT",
      info: "Trao đổi và phê duyệt",
      Icon: MessagesSquare,
      href: portable ? "chat.html" : "/crm/chat",
      current: chat,
    },
    {
      id: "hr",
      label: "Nhân sự",
      info: "Chấm công và đơn từ",
      Icon: CalendarClock,
      href: portable ? "hr.html" : "/hr",
      current: hr,
    },
  ];
  const extra = [
    {
      id: "people",
      label: "Thông tin nhân sự",
      info: "Hồ sơ và tiếp nhận",
      Icon: ContactRound,
    },
    {
      id: "workflow",
      label: "Workflow",
      info: "Việc, mục tiêu và KPI",
      Icon: Workflow,
    },
    {
      id: "payroll",
      label: "Bảng lương",
      info: "Đối soát và phiếu lương",
      Icon: WalletCards,
    },
  ].map((item) => ({
    ...item,
    href: portable ? item.id + ".html" : "/" + item.id,
    current: item.id === suite,
  }));
  function item(
    { id, label, info, Icon, href, current }: (typeof main)[number],
    shortcut = false,
  ) {
    const inside = (
      <>
        <span className="vk-app-symbol">
          <Icon size={19} aria-hidden />
        </span>
        <span className="vk-app-label">
          {shortcut ? <b>{label}</b> : <strong>{label}</strong>}
          <small>{info}</small>
        </span>
        {current && <Check className="vk-here" size={16} aria-hidden />}
      </>
    );
    const attrs = {
      "data-app": id,
      "data-name": label,
      className: "vk-app",
      draggable: true,
    };
    return current ? (
      <button
        type="button"
        key={id}
        aria-current="true"
        popoverTarget="vk-picker"
        popoverTargetAction="hide"
        {...attrs}
      >
        {inside}
      </button>
    ) : (
      <a key={id} href={href} {...attrs}>
        {inside}
      </a>
    );
  }
  return (
    <>
    {showDock && previews && !chat && !home && !marketing && <PreviewDock portable={portable} light={light} />}
    <div
      id="vk-picker"
      popover="auto"
      className={light ? "vk-light" : ""}
      aria-label="Chọn phân hệ"
      ref={attachLauncher}
      data-scope={previews ? "preview" : "main"}
      data-layout={portable&&previews?"preview":undefined}
    >
      <section className="vk-pick-tools" aria-label="Tìm và sắp xếp ứng dụng">
        <span className="vk-find-row">
          <label className="vk-find">
            <Search size={18} aria-hidden />
            <input
              type="search"
              placeholder="Tìm ứng dụng"
              aria-label="Tìm ứng dụng"
              autoComplete="off"
              maxLength={80}
            />
          </label>
          {previews && !home && (
            <a
              className="vh-home-link"
              href={homeHref}
              aria-label="Bàn Làm Việc · VinaKIN"
              title="Bàn Làm Việc · VinaKIN"
            >
              <House size={17} aria-hidden />
              <span>Bàn Làm Việc</span>
            </a>
          )}
          <button
            className="vk-close"
            type="button"
            popoverTarget="vk-picker"
            popoverTargetAction="hide"
            aria-label="Đóng menu"
          >
            <X size={18} aria-hidden />
          </button>
        </span>
        <section className="vk-favorite" aria-label="Ứng dụng đã ghim">
          <span className="vk-pin-title">
            <b>Đã ghim</b>
            <button type="button" className="vk-density" aria-pressed="false" title="Bố cục gọn cho các ứng dụng">
              <Rows3 size={15} aria-hidden />
              <span>Bố cục gọn</span>
            </button>
            <button type="button" className="vk-edit" aria-pressed="false">
              <Pin size={15} aria-hidden />
              <span>Chỉnh ghim</span>
            </button>
          </span>
          <span className="vk-pins"></span>
          <span className="vk-hint"></span>
        </section>
      </section>
      {portable&&previews&&<button hidden type="button" className="vk-manage-page"><Settings size={16}/> Chỉnh trang và menu</button>}
      <section className="vk-directory" aria-label="Danh sách ứng dụng">
        <section className="vk-app-group" aria-label="Ứng dụng chính">
          <p>Ứng dụng chính</p>
          {main.map((app) => item(app))}
        </section>
        {previews && (
          <section
            className="vk-app-group"
            role="group"
            aria-label="Trang nhân sự"
          >
            <p>Nhân sự &amp; công việc</p>
            {extra.map((app) =>
              app.id === "workflow" && !chat ? (
                <span className="vk-workflow-row" key={app.id}>
                  {item(app, true)}
                  <a
                    className="vk-today"
                    href={workflowHref + "?tab=desk"}
                    aria-label="Hôm nay trong Workflow"
                    title="Hôm nay trong Workflow"
                  >
                    <CalendarDays size={17} aria-hidden />
                  </a>
                </span>
              ) : item(app, true),
            )}
            {item({ id: "settings", label: "Thiết lập", info: "Quản trị hệ thống", Icon: Settings, href: portable ? "settings.html" : "/settings", current: center }, true)}
          </section>
        )}
      </section>
      {portable&&previews&&<section hidden className="vk-custom-tables" aria-label="Bảng tùy chỉnh" />}
      {previews && !chat && (
        <section className="vk-desk-links" aria-label="Lối tắt cá nhân và công trình">
          <a href={homeHref} aria-current={home ? "page" : undefined}>
            <LayoutDashboard size={16} aria-hidden /> Bàn làm việc
          </a>
          <a href={workflowHref + "?tab=projects"}>
            <FolderKanban size={16} aria-hidden /> Hồ sơ công trình
          </a>
        </section>
      )}
      {v10 && (
        <a
          className="vk-legacy-marketing"
          href={portable ? "index.html" : "/index.html"}
          aria-current={marketing && !marketingV10 ? "true" : undefined}
        >
          <Megaphone size={16} aria-hidden /> Marketing cũ
        </a>
      )}
      {portable && previews && v10 && <SuiteLinks/>}
      <span className="vk-note" role="status" aria-live="polite"></span>
    </div>
    {portable&&previews&&!marketing&&<PageStudio/>}
    </>
  );
}
