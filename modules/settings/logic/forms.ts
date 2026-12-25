// What each form asks for. The screens, the spreadsheet templates and the
// "Trường hiển thị" settings all read this one description.
import { type ListKey, sameWord } from "./lists";
import {
  type ExtraField,
  type ExtraValues,
  type FormKind,
  type FormView,
  maxExtras,
} from "./schema";

export type FieldSpec = {
  key: string;
  label: string;
  type?: "tel" | "email" | "money" | "number" | "date" | "area" | "check";
  // A shared list from Settings; `hints` only suggests words.
  list?: ListKey;
  of?: readonly string[];
  hints?: readonly string[];
  // The screen draws this one itself, because it depends on other records.
  slot?: boolean;
  need?: boolean;
  // Why the field cannot be hidden.
  lock?: string;
  hint?: string;
  max?: number;
  // Written by the system on conversion and the like, so never pre-filled.
  noDefault?: boolean;
};
export type GroupSpec = { name: string; fold?: boolean; fields: FieldSpec[] };
const needed = "Phần tính toán hoặc tìm trùng cần trường này.";
const buildings = [
  "Nhà phố",
  "Biệt thự",
  "Căn hộ",
  "Văn phòng",
  "Khách sạn",
  "Nhà hàng, quán",
  "Nhà xưởng",
  "Công trình công cộng",
];
const systems = [
  "Cửa đi mở quay",
  "Cửa trượt",
  "Cửa xếp trượt",
  "Cửa sổ",
  "Vách kính",
  "Phụ kiện cửa",
];
const whens = [
  "Trong 1 tháng",
  "1 đến 3 tháng",
  "3 đến 6 tháng",
  "Trên 6 tháng",
  "Chưa rõ",
];
const titles = ["Anh", "Chị", "Ông", "Bà"];
const phone: FieldSpec = {
  noDefault: true,
  key: "phone",
  label: "Số điện thoại",
  type: "tel",
  lock: needed,
};
const email: FieldSpec = {
  key: "email",
  label: "Email",
  type: "email",
  noDefault: true,
};
const zalo: FieldSpec = {
  key: "zalo",
  label: "Zalo",
  type: "tel",
  noDefault: true,
};
const phone2: FieldSpec = {
  noDefault: true,
  key: "phone2",
  label: "Điện thoại khác",
  type: "tel",
};
const salute: FieldSpec = { key: "salute", label: "Xưng hô", of: titles };
const position: FieldSpec = {
  key: "position",
  label: "Chức danh",
  list: "title",
};
const source: FieldSpec = { key: "source", label: "Nguồn", list: "source" };
const campaign: FieldSpec = { key: "campaign", label: "Chiến dịch" };
const city: FieldSpec = { key: "city", label: "Tỉnh/thành", list: "city" };
const ward: FieldSpec = { key: "ward", label: "Phường/xã" };
const rep: FieldSpec = {
  key: "rep",
  label: "Nhân viên phụ trách",
  slot: true,
  lock: "Quyết định ai được xem hồ sơ.",
};
const customer: FieldSpec = {
  key: "customer",
  label: "Khách hàng",
  slot: true,
  need: true,
  lock: "Hồ sơ luôn gắn với một khách.",
};
const extraNote: FieldSpec = { key: "note", label: "Ghi chú", type: "area" };
const delivery: FieldSpec = {
  key: "delivery",
  label: "Hình thức giao",
  of: ["Xe công ty", "Nhà xe", "Chuyển phát", "Khách tự lấy"],
};
const payer: FieldSpec = {
  key: "freight",
  label: "Bên trả cước",
  of: ["VinaKIN trả", "Khách trả", "Đã gồm trong giá"],
};
const fee: FieldSpec = {
  key: "freightFee",
  label: "Cước vận chuyển (đ)",
  type: "money",
  hint: "In thành dòng riêng, không cộng vào tổng tiền hàng.",
};
const terms: FieldSpec = {
  key: "terms",
  label: "Điều khoản thanh toán",
  list: "terms",
};
const place: FieldSpec = { key: "place", label: "Công trình" };
const inside: FieldSpec = {
  key: "inside",
  label: "Ghi chú nội bộ",
  type: "area",
  hint: "Không in ra.",
};

export const formGroups: Record<FormKind, GroupSpec[]> = {
  customer: [
    {
      name: "Chung",
      fields: [
        {
          key: "name",
          label: "Tên khách hàng / doanh nghiệp",
          need: true,
          lock: "Tên là bắt buộc.",
          noDefault: true,
        },
        { key: "legal", label: "Loại hình", list: "legal", slot: true },
        { key: "taxId", label: "Mã số thuế", noDefault: true },
        phone,
        phone2,
        email,
        zalo,
        {
          key: "group",
          label: "Nhóm khách",
          of: ["Đại lý", "Nhà thầu", "Chủ đầu tư", "Doanh nghiệp"],
          lock: "Bảng giá đọc nhóm khách.",
        },
        source,
        rep,
      ],
    },
    {
      name: "Địa chỉ",
      fields: [
        city,
        ward,
        {
          key: "address",
          label: "Số nhà và đường",
          hint: "Địa chỉ in trên hóa đơn.",
          noDefault: true,
        },
      ],
    },
    {
      name: "Phân loại",
      fold: true,
      fields: [
        { key: "shortName", label: "Tên viết tắt", noDefault: true },
        { key: "website", label: "Website", noDefault: true },
        { key: "industry", label: "Ngành nghề", list: "industry" },
        { key: "scale", label: "Quy mô doanh thu", list: "scale" },
        { key: "parent", label: "Công ty mẹ", slot: true },
        { key: "brands", label: "Thương hiệu quan tâm", slot: true },
        {
          key: "showroom",
          label: "Showroom phụ trách",
          of: ["Hà Nội", "Đà Nẵng", "TP.HCM"],
        },
        { key: "tags", label: "Thẻ", slot: true },
      ],
    },
    {
      name: "Hóa đơn",
      fold: true,
      fields: [
        {
          key: "billing",
          label: "Tên trên hóa đơn",
          hint: "Để trống nếu giống tên khách.",
          noDefault: true,
        },
        {
          key: "invoiceEmail",
          label: "Email nhận hóa đơn",
          type: "email",
          noDefault: true,
        },
      ],
    },
    {
      name: "Giao hàng",
      fold: true,
      fields: [{ key: "places", label: "Địa chỉ giao hàng", slot: true }],
    },
    {
      name: "Thanh toán",
      fold: true,
      fields: [
        terms,
        { key: "credit", label: "Hạn mức nợ (đ)", type: "money" },
        { key: "days", label: "Số ngày nợ", type: "number", max: 3650 },
      ],
    },
    {
      name: "Liên hệ chính",
      fold: true,
      fields: [{ key: "person", label: "Liên hệ chính", slot: true }],
    },
    {
      name: "Khác",
      fold: true,
      fields: [
        {
          key: "founded",
          label: "Ngày thành lập hoặc sinh nhật",
          type: "date",
          noDefault: true,
        },
        { key: "external", label: "Mã hệ thống cũ", noDefault: true },
        extraNote,
      ],
    },
  ],
  lead: [
    {
      name: "Chung",
      fields: [
        {
          key: "name",
          label: "Tên",
          need: true,
          lock: "Tên là bắt buộc.",
          noDefault: true,
        },
        salute,
        {
          ...phone,
          label: "Điện thoại",
          hint: "Cần điện thoại hoặc Zalo.",
        },
        { ...zalo, lock: "Thay được cho điện thoại." },
        email,
        source,
        city,
        rep,
        { key: "note", label: "Nhu cầu", type: "area" },
      ],
    },
    {
      name: "Tổ chức",
      fold: true,
      fields: [
        { key: "org", label: "Tổ chức" },
        position,
        { key: "taxId", label: "Mã số thuế", noDefault: true },
        {
          key: "party",
          label: "Đối tượng",
          of: ["Chủ nhà", "Đại lý", "Kiến trúc sư", "Nhà thầu", "Chủ đầu tư"],
        },
        campaign,
        {
          key: "external",
          label: "Mã bên ngoài",
          hint: "Mã từ website hoặc hệ thống khác, nếu có.",
          noDefault: true,
        },
      ],
    },
    {
      name: "Công trình và nhu cầu",
      fold: true,
      fields: [
        { key: "building", label: "Loại công trình", hints: buildings },
        { key: "system", label: "Hệ cửa quan tâm", hints: systems },
        { key: "size", label: "Diện tích (m²)", type: "number", max: 1e6 },
        { key: "budget", label: "Ngân sách dự kiến (đ)", type: "money" },
        { key: "timing", label: "Thời điểm cần hàng", of: whens },
        {
          key: "agreed",
          label: "Khách đồng ý cho liên hệ",
          type: "check",
          hint: "Ghi lời khách nói. Chưa đồng ý thì không gọi, không nhắn.",
        },
      ],
    },
  ],
  contact: [
    {
      name: "Chung",
      fields: [
        customer,
        salute,
        {
          key: "name",
          label: "Người liên hệ",
          need: true,
          lock: "Tên là bắt buộc.",
          noDefault: true,
        },
        phone,
        email,
        position,
        { key: "job", label: "Vai trò quyết định", list: "job" },
        { key: "main", label: "Liên hệ chính", type: "check", noDefault: true },
      ],
    },
    {
      name: "Thêm",
      fold: true,
      fields: [
        { key: "org", label: "Bộ phận" },
        zalo,
        phone2,
        { key: "channel", label: "Kênh ưu tiên", list: "channel" },
        {
          key: "birthday",
          label: "Sinh nhật (ngày/tháng)",
          noDefault: true,
        },
        { key: "noCall", label: "Không gọi điện", type: "check" },
        { key: "noEmail", label: "Không gửi email", type: "check" },
        extraNote,
      ],
    },
  ],
  deal: [
    {
      name: "Chung",
      fields: [
        customer,
        {
          key: "name",
          label: "Tên cơ hội",
          need: true,
          lock: "Tên là bắt buộc.",
          noDefault: true,
        },
        { key: "contact", label: "Người liên hệ", slot: true },
        rep,
        { key: "amount", label: "Giá trị dự kiến (đ)", type: "money" },
        { key: "due", label: "Ngày dự kiến chốt", type: "date" },
        { key: "next", label: "Hẹn tiếp theo", type: "date" },
        { key: "step", label: "Bước và tỷ lệ", slot: true },
        { key: "note", label: "Nhu cầu", type: "area" },
      ],
    },
    {
      name: "Nguồn và công trình",
      fold: true,
      fields: [
        { ...source, slot: true },
        campaign,
        place,
        { key: "interest", label: "Loại hàng quan tâm", slot: true },
        { key: "rival", label: "Đối thủ" },
      ],
    },
    {
      name: "Theo dõi các bước",
      fold: true,
      fields: [
        { key: "verification", label: "Kết quả kiểm tra", noDefault: true },
        { key: "proposal", label: "Phương án kỹ thuật", noDefault: true },
        { key: "feedback", label: "Phản hồi của khách", noDefault: true },
        {
          key: "eta",
          label: "Ngày dự kiến có hàng",
          type: "date",
          noDefault: true,
        },
      ],
    },
  ],
  quote: [
    {
      name: "Chung",
      fields: [
        customer,
        { key: "contact", label: "Người nhận báo giá", slot: true },
        {
          key: "until",
          label: "Hiệu lực đến",
          slot: true,
          need: true,
          lock: "Báo giá phải có hạn.",
        },
        { key: "deal", label: "Cơ hội", slot: true },
        place,
        { key: "issued", label: "Ngày báo giá", slot: true },
      ],
    },
    {
      name: "Giao hàng và thanh toán",
      fold: true,
      fields: [
        { key: "address", label: "Địa chỉ giao", slot: true },
        { key: "leadTime", label: "Thời gian giao dự kiến" },
        delivery,
        payer,
        fee,
        { ...terms, slot: true },
      ],
    },
    {
      name: "Ghi chú",
      fold: true,
      fields: [
        { key: "note", label: "Ghi chú cho khách", type: "area" },
        inside,
      ],
    },
  ],
  order: [
    {
      name: "Chung",
      fields: [
        customer,
        { key: "contact", label: "Liên hệ đặt hàng", slot: true },
        { key: "issued", label: "Ngày đặt", slot: true },
        { key: "warehouse", label: "Kho", slot: true, lock: needed },
        {
          key: "due",
          label: "Hạn thu",
          slot: true,
          lock: "Cần khi xác nhận đơn.",
        },
        { key: "eta", label: "Ngày dự kiến có hàng", type: "date" },
        { key: "deadline", label: "Hạn giao cho khách", type: "date" },
      ],
    },
    {
      name: "Giao hàng",
      fields: [
        {
          key: "receiver",
          label: "Người nhận",
          slot: true,
          lock: "Cần khi xác nhận đơn.",
        },
        { key: "phone", label: "Điện thoại người nhận", slot: true },
        {
          key: "address",
          label: "Địa chỉ giao",
          slot: true,
          lock: "Cần khi xác nhận đơn.",
        },
        delivery,
        payer,
        fee,
      ],
    },
    {
      name: "Hóa đơn và thanh toán",
      fold: true,
      fields: [
        { ...terms, slot: true },
        { key: "billing", label: "Tên trên hóa đơn", slot: true },
        { key: "taxId", label: "Mã số thuế", slot: true },
        {
          key: "invoiceEmail",
          label: "Email nhận hóa đơn",
          type: "email",
          slot: true,
        },
        { key: "plan", label: "Lịch thu dự kiến", slot: true },
      ],
    },
    {
      name: "Ghi chú",
      fold: true,
      fields: [
        place,
        { key: "note", label: "Ghi chú cho khách", type: "area" },
        inside,
      ],
    },
  ],
  activity: [
    {
      name: "Nội dung",
      fields: [
        customer,
        {
          key: "name",
          label: "Nội dung",
          slot: true,
          need: true,
          lock: needed,
        },
        { key: "date", label: "Ngày", slot: true, need: true, lock: needed },
        { key: "time", label: "Giờ", slot: true, lock: needed },
        { key: "status", label: "Trạng thái", slot: true, lock: needed },
        { key: "progress", label: "Tiến độ (%)", slot: true },
        { key: "location", label: "Địa điểm", slot: true },
        { key: "attendees", label: "Người tham gia", slot: true },
        { key: "duration", label: "Thời lượng dự kiến (phút)", slot: true },
        { key: "outcome", label: "Kết quả cuộc gọi", slot: true },
        { key: "priority", label: "Ưu tiên", slot: true },
        { key: "points", label: "Các điểm đến", slot: true, lock: needed },
      ],
    },
    {
      name: "Thông tin khác",
      fold: true,
      fields: [
        { ...rep, label: "Người thực hiện" },
        { key: "repeat", label: "Lặp lại", of: ["Tuần", "Tháng"] },
        { key: "deal", label: "Cơ hội", slot: true },
        { key: "order", label: "Đơn hàng", slot: true },
        extraNote,
      ],
    },
  ],
  product: [
    {
      name: "Nhận diện",
      fields: [
        { key: "id", label: "Mã hàng", slot: true, need: true, lock: needed },
        {
          key: "name",
          label: "Tên hàng",
          need: true,
          lock: "Tên là bắt buộc.",
          noDefault: true,
        },
        {
          key: "parent",
          label: "Loại hàng",
          slot: true,
          need: true,
          lock: needed,
        },
        {
          key: "nature",
          label: "Tính chất",
          slot: true,
          need: true,
          lock: needed,
        },
        { key: "brand", label: "Thương hiệu", list: "brand" },
        { key: "origin", label: "Xuất xứ", list: "origin" },
        { key: "color", label: "Màu", list: "color" },
        { key: "spec", label: "Quy cách" },
        { key: "image", label: "Ảnh", slot: true },
        { key: "keywords", label: "Từ khóa" },
        { key: "description", label: "Mô tả", type: "area" },
      ],
    },
    {
      name: "Bán hàng",
      fields: [
        { key: "unit", label: "Đơn vị", slot: true, need: true, lock: needed },
        { key: "mode", label: "Cách tính lượng", slot: true },
        { key: "bar", label: "Chiều dài một cây (mm)", slot: true },
        { key: "minimum", label: "Tối thiểu mỗi ô (m²)", slot: true },
        { key: "convert", label: "Đơn vị quy đổi" },
        { key: "ratio", label: "Tỷ lệ quy đổi", slot: true },
        { key: "tax", label: "Thuế (%)", slot: true, lock: needed },
        { key: "note", label: "Diễn giải khi bán", type: "area" },
      ],
    },
    {
      name: "Giá",
      fields: [
        {
          key: "prices",
          label: "Bảng giá",
          slot: true,
          need: true,
          lock: needed,
        },
      ],
    },
    {
      name: "Kho và bảo hành",
      fold: true,
      fields: [
        {
          key: "warehouse",
          label: "Kho mặc định",
          of: ["Hà Nội", "TP.HCM"],
        },
        { key: "minStock", label: "Tồn tối thiểu", type: "number", max: 1e6 },
        { key: "length", label: "Dài (mm)", type: "number", max: 1e6 },
        { key: "width", label: "Rộng (mm)", type: "number", max: 1e6 },
        { key: "height", label: "Cao (mm)", type: "number", max: 1e6 },
        { key: "radius", label: "Bán kính (mm)", type: "number", max: 1e6 },
        { key: "weight", label: "Khối lượng (kg)", type: "number", max: 1e6 },
        { key: "density", label: "Tỷ trọng", type: "number", max: 1e6 },
        {
          key: "warranty",
          label: "Bảo hành (tháng)",
          type: "number",
          max: 600,
        },
        { key: "terms", label: "Điều kiện bảo hành", type: "area" },
      ],
    },
  ],
};
export const formNames: Record<FormKind, string> = {
  customer: "Khách hàng",
  lead: "Tiềm năng",
  contact: "Liên hệ",
  deal: "Cơ hội",
  quote: "Báo giá",
  order: "Đơn hàng",
  activity: "Hoạt động",
  product: "Hàng hóa",
};
export const extraGroup = "Trường tự thêm";
type FormSettings =
  | {
      forms?: Partial<Record<FormKind, FormView>>;
      extras?: Partial<Record<FormKind, ExtraField[]>>;
    }
  | undefined;
export const viewOf = (s: FormSettings, kind: FormKind): FormView =>
  s?.forms?.[kind] ?? { hide: [], need: [], order: [], set: {} };
export const extrasOf = (s: FormSettings, kind: string): ExtraField[] =>
  (s?.extras?.[kind as FormKind] ?? []).filter((x) => !x.off);
export const extraKey = (key: string) => "extra." + key;

export type ShownField = FieldSpec & {
  need: boolean;
  preset?: string;
  extra?: ExtraField;
};
export type ShownGroup = { name: string; fold: boolean; fields: ShownField[] };
const extraSpec = (x: ExtraField): ShownField => ({
  key: extraKey(x.key),
  label: x.name,
  type:
    x.type === "text" || x.type === "choice" ? undefined : (x.type as "number"),
  of: x.type === "choice" ? x.options : undefined,
  need: !!x.need && x.type !== "check",
  extra: x,
});
// The groups of one form after Settings had its say. A hidden field is simply
// not asked for; whatever the record already holds stays untouched.
export function shownGroups(s: FormSettings, kind: FormKind): ShownGroup[] {
  const view = viewOf(s, kind),
    at = (key: string) => {
      const i = view.order.indexOf(key);
      return i < 0 ? 1e6 : i;
    };
  const groups = formGroups[kind].map((g): ShownGroup => {
    const fields = g.fields
      .filter((f) => f.lock || f.need || !view.hide.includes(f.key))
      .map((f, i) => ({ f, i }))
      .sort((a, b) => at(a.f.key) - at(b.f.key) || a.i - b.i)
      .map(({ f }): ShownField => ({
        ...f,
        need: !!f.need || view.need.includes(f.key),
        preset: f.noDefault ? undefined : view.set[f.key],
      }));
    return {
      name: g.name,
      // A group with something that must be filled in never starts closed.
      fold: !!g.fold && !fields.some((f) => f.need),
      fields,
    };
  });
  const own = extrasOf(s, kind).map(extraSpec);
  if (own.length)
    groups.push({
      name: extraGroup,
      fold: !own.some((f) => f.need),
      fields: own,
    });
  return groups.filter((g) => g.fields.length);
}

export function checkForm(kind: FormKind, view: FormView): string | undefined {
  const specs = new Map(
    formGroups[kind].flatMap((g) => g.fields).map((f) => [f.key, f]),
  );
  for (const key of [...view.hide, ...view.need, ...Object.keys(view.set)])
    if (!specs.has(key)) return "Trường không có trong biểu mẫu.";
  const locked = view.hide.find(
    (key) => specs.get(key)!.lock || specs.get(key)!.need,
  );
  if (locked)
    return "Không ẩn được " + specs.get(locked)!.label.toLowerCase() + ".";
  const lost = view.need.find((key) => view.hide.includes(key));
  if (lost)
    return (
      specs.get(lost)!.label + " đang ẩn nên không thể bắt buộc. Hãy hiện lại."
    );
}
export function checkExtras(
  before: ExtraField[],
  next: ExtraField[],
): string | undefined {
  const live = next.filter((x) => !x.off);
  if (live.length > maxExtras)
    return "Tối đa " + maxExtras + " trường tự thêm mỗi phân hệ.";
  if (new Set(next.map((x) => x.key)).size !== next.length)
    return "Mã trường bị trùng.";
  if (
    live.some((x, i) => live.some((y, j) => j < i && sameWord(x.name, y.name)))
  )
    return "Tên trường đã có.";
  if (live.some((x) => x.type === "choice" && !x.options?.length))
    return "Trường chọn cần ít nhất một giá trị.";
  // Stored values would no longer fit, and dropping a field would strand them.
  for (const old of before) {
    const now = next.find((x) => x.key === old.key);
    if (!now) return "Chỉ ngừng dùng trường, không xóa, để giữ dữ liệu.";
    if (now.type !== old.type) return "Không đổi kiểu của trường đã tạo.";
  }
}
export function nextExtraKey(all: ExtraField[]) {
  return "x" + (Math.max(0, ...all.map((x) => Number(x.key.slice(1)))) + 1);
}
// Reads one typed value; undefined when the box was left empty.
export function readExtra(
  x: ExtraField,
  value: string,
): { value?: string | number | boolean; error?: string } {
  const v = value.trim();
  if (x.type === "check")
    return { value: /^(1|x|on|có|co|true|yes)$/i.test(v) };
  if (!v) return x.need ? { error: "Nhập " + x.name.toLowerCase() + "." } : {};
  if (x.type === "number") {
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n)
      ? { value: n }
      : { error: x.name + " cần là số." };
  }
  if (x.type === "date")
    return /^\d{4}-\d\d-\d\d$/.test(v)
      ? { value: v }
      : { error: x.name + " cần là ngày." };
  if (x.type === "choice") {
    const known = x.options?.find((o) => sameWord(o, v));
    return known
      ? { value: known }
      : { error: x.name + ' "' + v + '" không có trong danh sách.' };
  }
  return { value: v };
}
export function extraText(x: ExtraField, values: ExtraValues | undefined) {
  const v = values?.[x.key];
  return v === undefined || v === ""
    ? ""
    : typeof v === "boolean"
      ? v
        ? "Có"
        : "Không"
      : x.type === "date"
        ? String(v).split("-").reverse().join("/")
        : typeof v === "number"
          ? v.toLocaleString("vi-VN", { maximumFractionDigits: 4 })
          : v;
}

// What the person typed in the boxes a form shows. Boxes the screen draws by
// itself, and those Settings hides, are left out and so keep what is on file.
export function readFields(f: FormData, s: FormSettings, kind: FormKind) {
  const data: Record<string, unknown> = {},
    extra: ExtraValues = {},
    wrong: Record<string, string> = {};
  let own = false;
  for (const field of shownGroups(s, kind).flatMap((g) => g.fields)) {
    const typed = String(f.get(field.key) ?? "").trim();
    if (field.extra) {
      own = true;
      const x = field.extra,
        read = readExtra(
          x,
          x.type === "check" && f.has(field.key) ? "1" : typed,
        );
      if (read.error) wrong[field.key] = read.error;
      else extra[x.key] = read.value ?? "";
    } else if (field.slot) continue;
    else if (field.type === "check") data[field.key] = f.has(field.key);
    else if (field.type === "number" || field.type === "money")
      data[field.key] = typed === "" ? undefined : Number(typed);
    else if (field.type === "date") data[field.key] = typed || undefined;
    else data[field.key] = typed;
  }
  if (own) data.extra = extra;
  return { data, wrong };
}
