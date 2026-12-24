import { menu, type ModuleSlug } from "./business-menu.config";
const extra = [
  {
    slug: "action-create",
    kind: "action",
    label: "Thêm mới",
    modules: [
      "crm-customers",
      "crm-contacts",
      "crm-deals",
      "crm-quotes",
      "crm-orders",
      "crm-products",
      "crm-product-categories",
      "crm-pricing-policy",
    ],
    permissions: ["create"],
    description: "Mở biểu mẫu tạo bản ghi.",
  },
  {
    slug: "action-import",
    kind: "action",
    label: "Nhập khẩu Excel",
    modules: [
      "crm-customers",
      "crm-contacts",
      "crm-deals",
      "crm-quotes",
      "crm-orders",
      "crm-products",
    ],
    permissions: ["create"],
    description: "Kiểm tra cột và dòng lỗi trước khi nhập.",
  },
  {
    slug: "action-convert-lead",
    kind: "action",
    label: "Chuyển đổi tiềm năng",
    modules: ["crm-deals"],
    permissions: ["create", "update"],
    description: "Tạo cơ hội từ khách tiềm năng.",
  },
  {
    slug: "action-from-customer",
    kind: "action",
    label: "Sinh từ khách hàng",
    modules: ["crm-deals", "crm-orders"],
    permissions: ["create"],
    description: "Liên kết hồ sơ khách đã chọn.",
  },
  {
    slug: "action-from-deal",
    kind: "action",
    label: "Sinh từ cơ hội",
    modules: ["crm-orders"],
    permissions: ["create"],
    description: "Kế thừa mặt hàng của cơ hội.",
  },
  {
    slug: "action-filter",
    kind: "action",
    label: "Bộ lọc",
    modules: ["crm-products"],
    permissions: ["read"],
    description: "Lọc theo tiêu chí hàng hóa.",
  },
  {
    slug: "action-search",
    kind: "action",
    label: "Tìm kiếm",
    modules: ["crm-contacts", "crm-products", "crm-reports"],
    permissions: ["read"],
    description: "Tra cứu theo mã hoặc tên.",
  },
  {
    slug: "action-ai-ad-image",
    kind: "action",
    label: "Tạo ảnh quảng cáo HH",
    modules: ["crm-products"],
    permissions: ["ai"],
    description: "Dựng ảnh từ thông tin hàng hóa.",
  },
  {
    slug: "action-ai-report",
    kind: "action",
    label: "Tìm và tạo báo cáo AI",
    modules: ["crm-reports"],
    permissions: ["ai"],
    description: "Tìm báo cáo với AVA hoặc tạo bằng AI.",
  },
  {
    slug: "activity-task",
    kind: "subfeature",
    label: "Nhiệm vụ",
    modules: ["crm-activities"],
    permissions: ["read"],
    description: "Giao việc và theo dõi hạn hoàn thành.",
  },
  {
    slug: "activity-meeting",
    kind: "subfeature",
    label: "Lịch hẹn",
    modules: ["crm-activities"],
    permissions: ["read"],
    description: "Lên lịch gặp khách hàng.",
  },
  {
    slug: "activity-call",
    kind: "subfeature",
    label: "Cuộc gọi",
    modules: ["crm-activities"],
    permissions: ["read"],
    description: "Ghi nhận kết quả gọi.",
  },
  {
    slug: "activity-route",
    kind: "subfeature",
    label: "Theo dõi tuyến",
    modules: ["crm-activities"],
    permissions: ["read"],
    description: "Xem lộ trình, mốc đến và rời điểm, ảnh theo từng nhân viên.",
  },
  {
    slug: "product-discount-accumulated",
    kind: "subfeature",
    label: "Chiết khấu tích lũy",
    modules: ["crm-products"],
    permissions: ["read"],
    description: "Xem mức giảm theo doanh số tích lũy.",
    alias: "CKTL",
  },
  {
    slug: "product-discount-order",
    kind: "subfeature",
    label: "Chiết khấu đơn hàng",
    modules: ["crm-products"],
    permissions: ["read"],
    description: "Xem ưu đãi trên từng đơn.",
    alias: "CKĐH",
  },
  {
    slug: "product-points",
    kind: "subfeature",
    label: "Đổi điểm",
    modules: ["crm-products"],
    permissions: ["read"],
    description: "Tra cứu chính sách quy đổi điểm.",
    alias: "DOIDIEM",
  },
  {
    slug: "report-debt",
    kind: "subfeature",
    label: "Công nợ",
    modules: ["crm-reports"],
    permissions: ["read"],
    description: "Theo dõi khoản phải thu và quá hạn.",
  },
  {
    slug: "report-pipeline-pool",
    kind: "subfeature",
    label: "Ao cơ hội",
    modules: ["crm-reports"],
    permissions: ["read"],
    description: "Tra cứu cơ hội chưa phân bổ.",
  },
  {
    slug: "report-promotion",
    kind: "subfeature",
    label: "Khuyến mại",
    modules: ["crm-reports"],
    permissions: ["read"],
    description: "Đánh giá chương trình ưu đãi.",
  },
  {
    slug: "report-inventory",
    kind: "subfeature",
    label: "Tồn kho",
    modules: ["crm-reports"],
    permissions: ["read"],
    description: "Xem số lượng hàng còn lại.",
  },
  {
    slug: "report-ecommerce",
    kind: "subfeature",
    label: "Gian hàng TMĐT",
    modules: ["crm-reports"],
    permissions: ["read"],
    description: "Tổng hợp hiệu quả gian hàng trực tuyến.",
  },
] as const satisfies readonly {
  slug: string;
  kind: string;
  label: string;
  modules: readonly ModuleSlug[];
  permissions: readonly string[];
  description: string;
  alias?: string;
}[];
export type Slug = ModuleSlug | (typeof extra)[number]["slug"];
// No reference was supplied. Keep the original artifact separate from this ordered view.
export const CRM_SCREEN_MAP = null;
export const verifiedScreenOrder = null;
export const pendingEvidence: readonly Slug[] = [...menu, ...extra].map(
  (t) => t.slug,
);
export const tags = [
  ...menu.map((t) => ({ ...t, kind: "module" as const, modules: [t.slug] })),
  ...extra,
].map((t) => {
  const related = menu.filter((x) => t.modules.some((s) => s === x.slug));
  return {
    ...t,
    id: t.slug,
    labelVi: t.label,
    group: t.kind,
    source: null,
    screenRef: null,
    parentModule:
      t.kind === "module" || related.length !== 1 ? null : related[0].slug,
    iconKey: t.slug === "crm-activities" || t.slug === "activity-route" ? related[0].activeIcon : related[0].icon,
    badgeFormat: "[CRM][" + t.label + "]",
    routes: related.map(
      (x) => x.route + (t.kind === "module" ? "" : "?tag=" + t.slug),
    ),
    acceptanceCriteria: [
      "Hiện đúng mô tả và sao chép được #" + t.slug,
      "Liên kết đúng " + related.map((x) => x.label).join(", "),
    ],
  };
});
