import {
  BriefcaseBusiness,
  Check,
  CalendarClock,
  ChevronDown,
  Megaphone,
  MessagesSquare,
} from "lucide-react";

export function LauncherButton() {
  return (
    <button
      type="button"
      className="vk-switch"
      popoverTarget="vk-picker"
      aria-label="Chuyển ứng dụng"
      title="Chuyển ứng dụng"
    >
      <svg
        viewBox="0 0 20 20"
        width="20"
        height="20"
        aria-hidden
        fill="currentColor"
      >
        {Array.from({ length: 9 }, (_, i) => (
          <rect
            key={i}
            x={1 + (i % 3) * 7}
            y={1 + Math.floor(i / 3) * 7}
            width={4}
            height={4}
            rx={1}
          />
        ))}
      </svg>
      <ChevronDown size={14} aria-hidden />
    </button>
  );
}
export function LauncherMenu({
  marketing = false,
  portable = false,
  light = false,
  chat = false,
  hr = false,
}: {
  marketing?: boolean;
  portable?: boolean;
  light?: boolean;
  chat?: boolean;
  hr?: boolean;
}) {
  const items = [
    {
      label: "CRM Marketing",
      description: "Nội dung và chiến dịch",
      Icon: Megaphone,
      href: portable ? "index.html" : "/index.html",
      current: marketing,
    },
    {
      label: "CRM Kinh doanh",
      description: "Khách hàng và doanh số",
      Icon: BriefcaseBusiness,
      href: portable ? "business.html" : "/crm/workspace",
      current: !marketing && !chat && !hr,
    },
    {
      label: "VINAKIN CHAT",
      description: "Trao đổi và phê duyệt",
      Icon: MessagesSquare,
      href: portable ? "chat.html" : "/crm/chat",
      current: chat,
    },
    {
      label: "Nhân sự",
      description: "Chấm công và đơn từ",
      Icon: CalendarClock,
      href: portable ? "hr.html" : "/hr",
      current: hr,
    },
  ];
  return (
    <div
      id="vk-picker"
      popover="auto"
      className={light ? "vk-light" : ""}
      aria-label="Chọn phân hệ"
    >
      <p>VinaKIN Group</p>
      {items.map(({ label, description, Icon, href, current }) => {
        const content = (
          <>
            <span className="vk-picker-icon">
              <Icon size={19} aria-hidden />
            </span>
            <span>
              <strong>{label}</strong>
              <small>{description}</small>
            </span>
            {current && <Check size={17} aria-hidden />}
          </>
        );
        return current ? (
          <button
            type="button"
            key={label}
            aria-current="true"
            popoverTarget="vk-picker"
            popoverTargetAction="hide"
          >
            {content}
          </button>
        ) : (
          <a key={label} href={href}>
            {content}
          </a>
        );
      })}
    </div>
  );
}
