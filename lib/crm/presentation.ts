// Isolated, synthetic board presentation. All values in millions of VND.
// The fixed cut-off makes slides, tables and comparisons reproducible offline.
import type { ModuleSlug } from "../../config/business-menu.config";
export const asOf = 18;
export const target = 6000;
export const money = (n: number) =>
  n >= 1000
    ? (n / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 3 }) + " tỷ"
    : n.toLocaleString("vi-VN") + " triệu";
export const pct = (n: number, total: number) =>
  Math.round((n * 100) / total) + "%";
export const day = (n: number) => String(n).padStart(2, "0") + "/12";
export const reps = ["Hoàng Anh", "Minh Khang", "Bảo Trâm", "Đức Huy"];
export const customers = [
  ["An Lâm", "Hà Nội", "Nhà thầu", "Ngọc Lan", "Giám đốc dự án", "Hội thảo"],
  [
    "Lam Giang",
    "Đà Nẵng",
    "Đại lý",
    "Đức Nam",
    "Trưởng phòng mua hàng",
    "Website",
  ],
  ["Minh Phúc", "TP.HCM", "Chủ đầu tư", "Thu Hà", "Giám đốc", "Facebook"],
  ["Nam Sơn", "Bắc Ninh", "Nhà thầu", "Minh Tâm", "Kế toán trưởng", "Hội thảo"],
  ["Gia Hòa", "Hải Phòng", "Đại lý", "Hải Yến", "Quản lý cửa hàng", "Website"],
  ["Trúc Việt", "Huế", "Nhà thầu", "Hữu Đạt", "Chỉ huy trưởng", "Facebook"],
  ["Hải Vân", "Đà Nẵng", "Đại lý", "Mai Chi", "Giám đốc", "Zalo"],
  ["Vĩnh An", "TP.HCM", "Nhà thầu", "Bảo Anh", "Phụ trách mua hàng", "Zalo"],
  [
    "Tân Phong",
    "Quảng Ninh",
    "Chủ đầu tư",
    "Thế Vinh",
    "Giám đốc dự án",
    "Website",
  ],
  [
    "Hưng Lộc",
    "Hà Nội",
    "Đại lý",
    "Thảo Nguyên",
    "Quản lý cửa hàng",
    "Facebook",
  ],
  ["Bình An", "Cần Thơ", "Nhà thầu", "Tuấn Kiệt", "Chỉ huy trưởng", "Zalo"],
  [
    "Việt Khánh",
    "Hải Phòng",
    "Nhà thầu",
    "Linh Đan",
    "Thiết kế trưởng",
    "Hội thảo",
  ],
].map(([name, city, type, contact, role, source], i) => ({
  name,
  city,
  type,
  contact,
  role,
  source,
  rep: reps[i % 4],
  code: "KH-" + (101 + i),
}));
export const products = [
  ["Cửa trượt Panorama", "Hệ cửa trượt", "bộ", "24 triệu", "42"],
  ["Vách kính Horizon", "Vách mặt dựng", "m²", "2,5 triệu", "360"],
  ["Cửa mở quay S65", "Hệ cửa mở quay", "bộ", "15 triệu", "56"],
  ["Bộ khóa Atlas", "Phụ kiện", "bộ", "2 triệu", "180"],
  ["Tay nắm Nova", "Phụ kiện", "bộ", "1 triệu", "240"],
  ["Cửa trượt Slim", "Hệ cửa trượt", "bộ", "20 triệu", "32"],
].map(([name, category, unit, price, stock], i) => ({
  name,
  category,
  unit,
  price,
  stock,
  code: "SP-0" + (i + 1),
}));
export const orders = [
  [2, 960, 960, 10, 0, 40],
  [4, 820, 820, 12, 5, 41],
  [6, 750, 750, 16, 2, 50],
  [8, 640, 320, 15, 1, 256],
  [11, 560, 340, 20, 5, 28],
  [13, 480, 280, 22, 0, 20],
  [16, 390, 150, 25, 2, 26],
  [18, 260, 100, 28, 3, 130],
].map(([date, amount, paid, due, product, qty], i) => ({
  date,
  amount,
  paid,
  due,
  qty,
  product: products[product],
  dueAmount: amount - paid,
  overdue: due < asOf && amount > paid,
  ...customers[i],
  id: "ĐH-" + (1201 + i),
  delivery: i < 5 ? "Đã giao" : i < 7 ? "Đang giao" : "Chờ giao",
}));
export const stages = ["Khảo sát", "Tư vấn", "Báo giá", "Đàm phán"];
export const deals = [
  [8, 3, 1120, 0, 19],
  [4, 3, 680, 5, 20],
  [9, 2, 570, 2, 18],
  [5, 2, 900, 1, 21],
  [6, 2, 420, 3, 22],
  [10, 1, 730, 5, 23],
  [11, 1, 860, 1, 23],
  [1, 1, 640, 0, 24],
  [7, 0, 320, 3, 25],
  [2, 0, 780, 1, 26],
  [0, 0, 510, 2, 27],
  [3, 0, 390, 5, 28],
].map(([index, stage, amount, product, next], i) => ({
  ...customers[index],
  stage,
  amount,
  product: products[product],
  next,
  id: "CH-" + (241 + i),
  quote: stage >= 2 ? "BG-" + (121 + i) : "",
}));
export const total = (rows: readonly { amount: number }[]) =>
  rows.reduce((sum, r) => sum + r.amount, 0);
export const sales = total(orders),
  received = orders.reduce((n, o) => n + o.paid, 0),
  balance = sales - received;
export const overdue = orders.filter((o) => o.overdue),
  late = overdue.reduce((n, o) => n + o.dueAmount, 0);
export const potential = total(deals),
  gap = target - sales;
export const closing = deals.filter((d) => d.stage === 3);
export const quotes = deals.filter((d) => d.quote);
export const previous = [480, 1210, 2020, 2820, 3360, 4050];
export const trend = previous.map((prior, i) => ({
  date: 3 * (i + 1),
  prior,
  amount: total(orders.filter((o) => o.date <= 3 * (i + 1))),
}));
export const growth = pct(sales - previous[5], previous[5]);
export const team = reps.map((name, i) => {
  const own = orders.filter((o) => o.rep === name);
  return {
    name,
    amount: total(own),
    paid: own.reduce((sum, o) => sum + o.paid, 0),
    goal: [1800, 1500, 1400, 1300][i],
    count: own.length,
  };
});
export const agenda = [
  ["08:30", "Cuộc gọi", "Xác nhận lịch thu tiền", 3],
  ["10:00", "Báo giá", "Theo dõi báo giá BG-123", 9],
  ["14:00", "Lịch hẹn", "Chốt quy cách cửa trượt", 8],
  ["15:30", "Đi tuyến", "Khảo sát showroom đại lý", 4],
  ["16:30", "Nhiệm vụ", "Gửi mẫu phụ kiện", 6],
] as const;
export type TableRow = {
  cells: string[];
  more: string;
  localCode?: string;
  caption?: string;
  search?: string;
};
export type DemoTable = {
  heading: string;
  headers: string[];
  rows: TableRow[];
};
function row(cells: string[], more: string) {
  return { cells, more };
}
export const receivables: DemoTable = {
  heading: "Công nợ phải thu",
  headers: ["Khách hàng", "Đơn hàng", "Hạn thu", "Còn lại", "Trạng thái"],
  rows: orders
    .filter((o) => o.dueAmount)
    .map((o) =>
      row(
        [
          o.name,
          o.id,
          day(o.due),
          money(o.dueAmount),
          o.overdue ? "Quá hạn " + (asOf - o.due) + " ngày" : "Trong hạn",
        ],
        o.rep +
          " phụ trách. Đã thu " +
          money(o.paid) +
          " trên tổng " +
          money(o.amount) +
          ". Liên hệ " +
          o.contact +
          " để xác nhận lịch thanh toán.",
      ),
    ),
};
export const tables: Partial<Record<ModuleSlug, DemoTable>> = {
  "crm-customers": {
    heading: "Danh sách khách hàng",
    headers: ["Khách hàng", "Phân nhóm", "Khu vực", "Nguồn", "Phụ trách"],
    rows: customers.map((c) => ({
      search: [c.code, c.contact].join(" "),
      ...row(
        [c.name, c.type, c.city, c.source, c.rep],
        c.code +
          " · " +
          c.contact +
          " – " +
          c.role +
          ". Doanh số tháng 12: " +
          money(total(orders.filter((o) => o.code === c.code))) +
          ".",
      ),
    })),
  },
  "crm-contacts": {
    heading: "Danh bạ liên hệ",
    headers: ["Liên hệ", "Đơn vị", "Chức danh", "Phụ trách"],
    rows: customers.map((c) => ({
      search: c.code,
      ...row(
        [c.contact, c.name, c.role, c.rep],
        c.type + " tại " + c.city + ". Nguồn tiếp cận: " + c.source + ".",
      ),
    })),
  },
  "crm-deals": {
    heading: "Cơ hội đang theo dõi",
    headers: ["Khách hàng", "Giai đoạn", "Giá trị", "Hẹn lại", "Phụ trách"],
    rows: deals.map((d) =>
      row(
        [d.name, stages[d.stage], money(d.amount), day(d.next), d.rep],
        d.id +
          " · " +
          d.product.name +
          " tại " +
          d.city +
          ". " +
          (d.quote ? "Báo giá " + d.quote + ". " : "") +
          "Liên hệ " +
          d.contact +
          " qua kênh " +
          d.source +
          ".",
      ),
    ),
  },
  "crm-quotes": {
    heading: "Báo giá đang mở",
    headers: ["Mã báo giá", "Khách hàng", "Giá trị", "Trạng thái", "Phụ trách"],
    rows: quotes.map((d) =>
      row(
        [
          d.quote,
          d.name,
          money(d.amount),
          d.stage === 3 ? "Đàm phán" : "Chờ phản hồi",
          d.rep,
        ],
        d.product.name +
          " · " +
          d.id +
          ". Hẹn " +
          d.contact +
          " ngày " +
          day(d.next) +
          ".",
      ),
    ),
  },
  "crm-orders": {
    heading: "Đơn hàng tháng 12",
    headers: ["Mã đơn", "Khách hàng", "Giá trị", "Đã thu", "Giao hàng"],
    rows: [...orders]
      .reverse()
      .map((o) =>
        row(
          [o.id, o.name, money(o.amount), money(o.paid), o.delivery],
          day(o.date) +
            " · " +
            o.product.name +
            " × " +
            o.qty +
            " " +
            o.product.unit +
            ". " +
            (o.dueAmount
              ? "Còn " + money(o.dueAmount) + ", hạn " + day(o.due) + "."
              : "Đã thanh toán đủ.") +
            " Phụ trách: " +
            o.rep +
            ".",
        ),
      ),
  },
  "crm-activities": {
    heading: "Lịch làm việc ngày 18/12",
    headers: ["Giờ", "Hoạt động", "Nội dung", "Khách hàng", "Phụ trách"],
    rows: agenda.map(([time, type, action, i]) =>
      row(
        [time, type, action, customers[i].name, customers[i].rep],
        customers[i].contact +
          " · " +
          customers[i].role +
          " tại " +
          customers[i].city +
          ".",
      ),
    ),
  },
  "crm-products": {
    heading: "Danh mục hàng hóa",
    headers: ["Sản phẩm", "Phân loại", "Đơn vị", "Giá bán mẫu", "Tồn kho"],
    rows: products.map((p) =>
      row(
        [p.name, p.category, p.unit, p.price, p.stock + " " + p.unit],
        p.code +
          " · Doanh số: " +
          money(total(orders.filter((o) => o.product === p))) +
          ".",
      ),
    ),
  },
  "crm-product-categories": {
    heading: "Doanh số theo loại hàng",
    headers: ["Nhóm hàng", "Số mã hàng", "Số đơn", "Doanh số"],
    rows: [...new Set(products.map((p) => p.category))].map((category) => {
      const list = products.filter((p) => p.category === category),
        sold = orders.filter((o) => o.product.category === category);
      return row(
        [
          category,
          String(list.length),
          String(sold.length),
          money(total(sold)),
        ],
        list.map((p) => p.name).join(" · "),
      );
    }),
  },
  "crm-pricing-policy": {
    heading: "Chính sách giá bán minh họa",
    headers: ["Chính sách", "Áp dụng cho", "Điều kiện", "Ưu đãi", "Hiệu lực"],
    rows: [
      row(
        ["Đồng hành đại lý", "Đại lý", "Từ 500 triệu", "5%", "01–31/12"],
        "Áp dụng cho đơn hàng hệ cửa trượt.",
      ),
      row(
        ["Dự án cuối năm", "Nhà thầu", "Từ 1 tỷ", "3%", "15–31/12"],
        "Áp dụng cho nhóm vách mặt dựng.",
      ),
      row(
        ["Phụ kiện đồng bộ", "Chủ đầu tư", "Từ 100 bộ", "2%", "01–31/12"],
        "Áp dụng cho bộ khóa đồng bộ.",
      ),
    ],
  },
  "crm-reports": {
    heading: "Hiệu suất đội ngũ",
    headers: ["Nhân viên", "Số đơn", "Doanh số", "Đã thu", "Đạt chỉ tiêu"],
    rows: team.map((r) =>
      row(
        [
          r.name,
          String(r.count),
          money(r.amount),
          money(r.paid),
          pct(r.amount, r.goal),
        ],
        "Mục tiêu: " +
          money(r.goal) +
          ". Còn phải thu " +
          money(r.amount - r.paid) +
          ".",
      ),
    ),
  },
  "crm-ai-center": {
    heading: "Gợi ý hành động minh họa",
    headers: ["Ưu tiên", "Nội dung", "Giá trị liên quan", "Phụ trách"],
    rows: [
      row(
        ["Khẩn", "Thu công nợ Nam Sơn", money(late), overdue[0].rep],
        "Gọi kế toán trưởng xác nhận ngày thanh toán cho ĐH-1204.",
      ),
      ...closing.map((d) =>
        row(
          ["Cao", "Chốt " + d.quote + " · " + d.name, money(d.amount), d.rep],
          "Xác nhận tiến độ giao " +
            d.product.name +
            " trước ngày " +
            day(d.next) +
            ".",
        ),
      ),
    ],
  },
};
