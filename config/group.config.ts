export const extensions = [
  {
    slug: "crm-design",
    route: "/crm/design",
    label: "Thiết kế & Thẩm mỹ",
    icon: "panels-top-left",
  },
  {
    slug: "crm-dealer",
    route: "/crm/dealer",
    label: "Cổng đại lý",
    icon: "store",
  },
  {
    slug: "crm-media",
    route: "/crm/media",
    label: "Kho media",
    icon: "images",
  },
] as const;
export type Extension = (typeof extensions)[number]["slug"];
export type PageSlug = import("./business-menu.config").ModuleSlug | Extension;
export function isExtension(slug: PageSlug): slug is Extension {
  return extensions.some((e) => e.slug === slug);
}
