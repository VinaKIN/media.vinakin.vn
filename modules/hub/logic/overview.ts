import {
  list,
  isOpenTask,
  type DB,
  type Row,
} from "../../../lib/crm/sales-model";
import {
  confirmed,
  paid,
  stats,
  days,
  dues,
  pipeline,
  sum,
  needsActivity,
  localDay,
} from "../../../lib/crm/sales-calc";
import { demoNow } from "../../../lib/group/demo";
import { check, timeline, type View } from "../../../lib/group/model";
import { norm } from "../../../lib/crm/relations";
import { actionable } from "./alert-policy";

export const day = localDay(demoNow);
export const money = (n: number) => n.toLocaleString("vi-VN") + " đ";
export function compact(n: number) {
  const step = Math.abs(n) >= 1e9 ? 1e9 : Math.abs(n) >= 1e6 ? 1e6 : 1;
  return (
    (n / step).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) +
    (step === 1e9 ? " tỷ" : step === 1e6 ? " tr" : " đ")
  );
}
const routes: Partial<Record<Row["kind"], string>> = {
  customer: "customers",
  lead: "customers",
  deal: "deals",
  activity: "activities",
  quote: "quotes",
  order: "orders",
  product: "products",
  contact: "contacts",
};
export function href(
  portable: boolean,
  slug: string,
  id?: string,
  lead = false,
) {
  const query = new URLSearchParams();
  if (id) {
    query.set("view", id);
    query.set("full", "1");
  }
  if (lead) query.set("tab", "Tiềm năng");
  return (
    (portable ? "business.html#crm-" : "/crm/") +
    slug +
    (query.size ? "?" + query : "")
  );
}
export function link(r: Row, portable: boolean) {
  return href(portable, routes[r.kind] ?? "workspace", r.id, r.kind === "lead");
}
export function recordAt(db: DB, address: string) {
  const url = new URL(address);
  const [path, query] = url.hash.startsWith("#crm-")
    ? url.hash.slice(5).split("?")
    : [url.pathname.replace(/^\/crm\//, ""), url.search];
  const params = new URLSearchParams(query);
  const row = db[params.get("view") ?? ""];
  return row && routes[row.kind] === path && row.kind !== "config"
    ? row
    : undefined;
}
export function report(db: DB) {
  const start = day.slice(0, 8) + "01";
  const orders = list(db, "order").filter(confirmed);
  const {
    placed,
    booked: month,
    sales,
    paid: collected,
    debt: balance,
    late: overdue,
  } = stats(orders, start, day, day);
  const payments = orders.filter((o) => paid(o, start, day) !== 0);
  const overdueOf = (r: Row) =>
    sum(
      dues(r).filter((d) => d.date < day),
      (d) => d.amount,
    );
  const late = placed.filter((r) => overdueOf(r) > 0);
  const lateAll = orders.filter((r) => r.date <= day && overdueOf(r) > 0);
  const deals = list(db, "deal").filter((r) => r.status === "Đang mở");
  const customers = list(db, "customer");
  const leads = list(db, "lead");
  const tasks = list(db, "activity").filter(isOpenTask);
  const quotes = list(db, "quote");
  const channels = [...new Set(leads.map((r) => r.source || "Khác"))];
  const alerts = [
    ...leads
      .filter((r) => r.status === "Mới")
      .map((row) => ({
        row,
        title: row.rep ? "Chờ phản hồi" : "Chưa phân công",
        kind: "Tiếp nhận",
        urgent: true,
      })),
    ...lateAll.map((row) => ({
      row,
      title: "Thu quá hạn · " + compact(overdueOf(row)),
      kind: "Công nợ",
      urgent: true,
    })),
    ...quotes
      .filter(
        (row) => row.status === "Đã gửi" && row.sent && days(row.sent, day) > 5,
      )
      .map((row) => ({
        row,
        title: "Chờ phản hồi hơn 5 ngày",
        kind: "Báo giá",
        urgent: false,
      })),
    ...tasks
      .filter((r) => r.date < day)
      .map((row) => ({
        row,
        title: "Việc quá hạn",
        kind: "Chăm sóc",
        urgent: true,
      })),
    ...deals
      .filter((r) => needsActivity(db, r, day))
      .map((row) => ({
        row,
        title: "Chưa có lịch tiếp theo",
        kind: "Cơ hội",
        urgent: false,
      })),
  ];
  return {
    orders,
    month,
    sales,
    collected,
    balance,
    late,
    overdue,
    lateAll,
    overdueAll: sum(lateAll, overdueOf),
    placed,
    payments,
    forecast: db.settings ? pipeline(deals, db.settings).forecast : 0,
    deals,
    customers,
    leads,
    tasks,
    quotes,
    channels,
    alerts: actionable(db, alerts),
  };
}
export function related(db: DB, row: Row) {
  const client = row.kind === "customer" ? row.id : row.customer;
  return Object.values(db).filter(
    (r) =>
      r.id !== row.id &&
      routes[r.kind] &&
      ((client && (r.id === client || r.customer === client)) ||
        r.order === row.id ||
        r.deal === row.id ||
        r.quote === row.id),
  );
}
export function searchRows(db: DB, query: string) {
  const term = norm(query.trim());
  return Object.values(db).filter(
    (r) =>
      routes[r.kind] &&
      norm([r.id, r.name, r.source, r.rep, r.status].join(" ")).includes(term),
  );
}
export function waiting(v: View) {
  return v.projects.flatMap((project) => {
    const detail = timeline(v, project);
    const command = {
      op: "append",
      project: project.id,
      revision: detail.revision,
      action: { op: "review", accept: true, reason: "" },
    } as const;
    return check(v, command) ? [] : [{ project, detail, command }];
  });
}
export type Report = ReturnType<typeof report>;
export function insight(query: string, x: Report, subject?: Row) {
  const text = norm(query).replaceAll("-", " ");
  if (/gia von|luong|cccd|mat khau|tai khoan ngan hang/.test(text))
    return { text: "Thông tin này nằm ngoài phạm vi trợ lý.", rows: [] };
  if (/cong no|thu tien|qua han|cham tra/.test(text))
    return {
      text:
        x.lateAll.length + " đơn quá hạn mọi kỳ, tổng " + money(x.overdueAll) +
        ". Riêng đơn tháng 12 có " + money(x.overdue) + " quá hạn.",
      rows: x.lateAll,
    };
  if (/lead|gertio|romadio|tiep nhan|nguon/.test(text)) {
    const rows = x.alerts.filter(a => a.kind === "Tiếp nhận").map(a => a.row).filter(
      (r) =>
        r.status === "Mới" &&
        (!/gertio|romadio/.test(text) ||
          text.includes(norm(r.web?.source ?? r.source ?? ""))),
    );
    return {
      text:
        rows.length +
        " khách mới chờ phản hồi. Kiểm tra người phụ trách trước khi giao.",
      rows,
    };
  }
  if (/co hoi|cham soc/.test(text)) {
    const rows = x.alerts.filter((a) => a.kind === "Cơ hội").map((a) => a.row);
    return { text: rows.length + " cơ hội cần lên lịch chăm sóc.", rows };
  }
  if (/doanh so|doanh thu|don hang/.test(text))
    return {
      text:
        "Doanh số tháng " +
        money(x.sales) +
        ". Đã thu " +
        money(x.collected) +
        " trong tháng.",
      rows: x.month,
    };
  if (subject && /ho so|hien tai/.test(text))
    return {
      text: [subject.id, subject.name, subject.status, subject.rep]
        .filter(Boolean)
        .join(" · "),
      rows: [subject],
    };
  if (!text || /hom nay|uu tien|can lam|rui ro/.test(text))
    return {
      text:
        x.alerts.length +
        " mục cần theo dõi, trong đó " +
        x.alerts.filter((a) => a.urgent).length +
        " mục ưu tiên. Kiểm tra khách mới và hạn thu tiền trước.",
      rows: x.alerts.map((a) => a.row),
    };
  return {
    text: "Chưa có phân tích cho câu hỏi này. Thử hỏi về doanh số, công nợ, khách mới từ Gertio hoặc cơ hội.",
    rows: [],
  };
}
