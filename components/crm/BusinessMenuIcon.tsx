import {
  LayoutDashboard,
  PanelsTopLeft,
  MessagesSquare,
  Building2,
  Contact,
  Target,
  FileText,
  ShoppingCart,
  CalendarCheck,
  Route,
  Package,
  Folders,
  Tags,
  ChartColumn,
  Sparkles,
  Grid3x3,
} from "lucide-react";
import {
  badge,
  activeRoute,
  type BusinessItem,
} from "../../config/business-menu.config";
const glyphs: Record<string, typeof Contact> = {
  "layout-dashboard": LayoutDashboard,
  "panels-top-left": PanelsTopLeft,
  "messages-square": MessagesSquare,
  "building-2": Building2,
  contact: Contact,
  target: Target,
  "file-text": FileText,
  "shopping-cart": ShoppingCart,
  "calendar-check": CalendarCheck,
  route: Route,
  package: Package,
  folders: Folders,
  tags: Tags,
  "chart-column": ChartColumn,
  sparkles: Sparkles,
  "grid-3x3": Grid3x3,
};
export function BusinessMenuIcon({
  name,
  mode = "lucide",
  active = false,
}: {
  name: string;
  mode?: "svg" | "lucide";
  active?: boolean;
}) {
  const Icon = Object.hasOwn(glyphs, name) ? glyphs[name] : null;
  if (mode === "lucide" && Icon)
    return <Icon aria-hidden size={20} strokeWidth={active ? 2.5 : 1.8} />;
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden
    >
      <path d="M1 1h8v8H1zm10 0h8v8h-8zM1 11h8v8H1zm10 0h8v8h-8z" />
    </svg>
  );
}
import { useOptionalSales } from "./useSales";
import { kindFor } from "../../lib/crm/relations";
import { list } from "../../lib/crm/sales-model";
export function MenuLink({
  item,
  path,
  collapsed,
  href,
}: {
  href?: string;
  item: Pick<BusinessItem, "badge" | "iconMode" | "activeIcon"> & {
    route: string;
    label: string;
    icon: string;
    tooltip: string;
  };
  path: string;
  collapsed: boolean;
}) {
  const active = activeRoute(path, item.route);
  const m = useOptionalSales(),
    kind = kindFor("crm-" + item.route.split("/").at(-1));
  const n =
    m && kind && !collapsed
      ? String(list(m.db, kind).length)
      : badge(item.badge);
  return (
    <a
      href={href ?? item.route}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.dataset.dismissed = "yes";
      }}
      onFocus={(e) => delete e.currentTarget.dataset.dismissed}
      onMouseEnter={(e) => delete e.currentTarget.dataset.dismissed}
    >
      <BusinessMenuIcon
        name={active || item.activeIcon === "route" ? item.activeIcon : item.icon}
        active={active}
        mode={item.iconMode}
      />
      {!collapsed && item.label}
      {n && item.activeIcon !== "route" && <small>{n}</small>}
      {collapsed && <span role="tooltip">{item.tooltip}</span>}
    </a>
  );
}
