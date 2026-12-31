// What the after-sales and lead screens may show and offer. The commands in
// sales-after stay the authority; tests keep the two in step.
import { list, type DB, type Kind, type Role, type Row } from "./sales-model";
import {
  components,
  confirmed,
  debt,
  deliveries,
  inventory,
  overpaid,
  quantity,
  sum,
} from "./sales-calc";
import { approvedReturns, invoiceable, leadStates } from "./sales-after";
import {
  accountant, cancelTurn, cancelPending,
  askingRelease,
  recheckRelease,
  released,
  creditReviewer,
  creditStatus,
  waitingClaims,
} from "./sales-links";
import { parseCustomer } from "./customer-demo";
import type { Action } from "./sales-store";

export const docKinds = [
  "return",
  "refund",
  "invoice",
  "warranty",
  "care",
  "stockout",
  "purchase",
] as const;
export type DocKind = (typeof docKinds)[number];
export const isDoc = (kind?: string): kind is DocKind =>
  docKinds.includes(kind as DocKind);
export const docLabels: Record<DocKind, string> = {
  return: "Trả hàng",
  refund: "Hoàn tiền",
  invoice: "Đề nghị hóa đơn",
  warranty: "Bảo hành",
  care: "Chăm sóc",
  stockout: "Yêu cầu xuất kho",
  purchase: "Yêu cầu mua",
};
export const orderTab = "Đơn hàng";
export const docTabs: [string, DocKind[]][] = [
  ["Trả hàng", ["return", "refund"]],
  ["Đề nghị hóa đơn", ["invoice"]],
  ["Bảo hành & chăm sóc", ["warranty", "care"]],
  ["Yêu cầu kho & mua", ["stockout", "purchase"]],
];
export const tabOf = (kind: DocKind) =>
  docTabs.find(([, kinds]) => kinds.includes(kind))![0];
export const leadTab = "Tiềm năng";

export type Step = {
  action: Action;
  label: string;
  status?: string;
  ask?: "reason" | "number" | "result";
  primary?: boolean;
};
const reject: Step = { action: "reject", label: "Từ chối", ask: "reason" };
export const canCreate = (kind: DocKind, role: Role) =>
  role !== "dealer" &&
  !(role === "director" && ["return", "refund", "stockout"].includes(kind));
export const canEdit = (r: Row, role: Role) =>
  isDoc(r.kind) &&
  canCreate(r.kind, role) &&
  ["Nháp", "Trả lại"].includes(r.status);

// The buttons one role gets on one document, in the order they are shown.
export function nextSteps(r: Row, role: Role): Step[] {
  if (role === "dealer") return [];
  const leader = role !== "sale",
    s = r.status,
    result: Step[] = [];
  const add = (when: boolean, ...items: Step[]) => {
    if (when) result.push(...items);
  };
  if (r.kind === "lead") {
    if (!r.active) return result;
    add(!["Đã chuyển", "Không phù hợp"].includes(s) && !!r.rep && !r.erase, {
      action: "convert",
      label: "Chuyển thành khách",
      primary: true,
    });
    add(
      s !== "Đã chuyển",
      ...leadStates
        .filter((x) => x !== s && x !== "Đã chuyển")
        .map((status) => ({
          action: "advance" as const,
          label: status,
          status,
          ...(status === "Không phù hợp" ? { ask: "reason" as const } : {}),
        })),
    );
    return result;
  }
  const approver =
    s === "Chờ duyệt" &&
    role !== r.creator &&
    role !== r.sender &&
    (r.kind === "refund" || r.creator === "manager"
      ? role === "director"
      : leader);
  const approve: Step = { action: "approve", label: "Duyệt", primary: true };
  let cancellable: string[] = [];
  if (r.kind === "return" || r.kind === "refund") {
    add(s === "Nháp", {
      action: "submit",
      label: "Trình duyệt",
      primary: true,
    });
    add(approver, approve, reject);
    add(r.kind === "return" && leader && s === "Đã duyệt", {
      action: "restock",
      label: "Đã nhận hàng",
      primary: true,
    });
    add(r.kind === "return" && leader && s === "Đã nhận hàng", {
      action: "finish",
      label: "Hoàn tất",
      primary: true,
    });
    cancellable = ["Nháp", "Chờ duyệt"];
  } else if (r.kind === "invoice") {
    const handler = leader && role !== r.creator;
    add(s === "Nháp", {
      action: "submit",
      label: "Gửi đề nghị",
      primary: true,
    });
    add(handler && s === "Chờ xử lý", {
      action: "accept",
      label: "Tiếp nhận",
      primary: true,
    });
    add(handler && s === "Đã tiếp nhận", {
      action: "number",
      label: "Ghi số hóa đơn",
      ask: "number",
      primary: true,
    });
    add(handler && ["Chờ xử lý", "Đã tiếp nhận"].includes(s), {
      ...reject,
      label: "Trả lại",
    });
    cancellable = ["Nháp", "Chờ xử lý", "Trả lại"];
  } else if (r.kind === "stockout") {
    add(leader && ["Chờ xử lý", "Đã chuẩn bị"].includes(s), reject);
    cancellable = role === "director" ? [] : ["Chờ xử lý"];
  } else if (r.kind === "purchase") {
    add(approver, approve, reject);
    add(leader && s === "Đã duyệt", {
      action: "advance",
      label: "Đã đặt",
      status: "Đã đặt",
      primary: true,
    });
    // With a lot on the way, the goods are received from the lot.
    add(leader && s === "Đã đặt" && !r.target, {
      action: "advance",
      label: "Đã nhận",
      status: "Đã nhận",
      primary: true,
    });
    cancellable = ["Chờ duyệt"];
  } else {
    add(["Mới", "Chờ khách"].includes(s), {
      action: "advance",
      label: s === "Mới" ? "Bắt đầu xử lý" : "Tiếp tục xử lý",
      status: "Đang xử lý",
      primary: true,
    });
    add(s === "Đang xử lý", {
      action: "advance",
      label: "Chờ khách",
      status: "Chờ khách",
    });
    add(["Đang xử lý", "Chờ khách"].includes(s), {
      action: "advance",
      label: "Hoàn thành",
      status: "Hoàn thành",
      ask: "result",
      primary: s === "Đang xử lý",
    });
  }
  add(cancellable.includes(s) && (leader || r.creator === role), {
    action: "cancel",
    label: "Hủy phiếu",
    ask: "reason",
  });
  return result;
}
// What a record waits for from exactly this role: an approval, or booking an
// order's sales. The writer and the sender never decide on their own record.
export function turnOf(r: Row, role: Role): "approve" | "record" | undefined {
  if (isDoc(r.kind))
    return nextSteps(r, role).some((s) => s.action === "approve")
      ? "approve"
      : undefined;
  if (cancelTurn(r, role)) return "approve";
  if (r.creator === role) return undefined;
  if (
    r.status === "Chờ duyệt" &&
    r.approval?.[r.approved?.length ?? 0] === role &&
    r.sender !== role &&
    !r.approved?.includes(role)
  )
    return "approve";
  return r.recognition === "Đề nghị ghi" &&
    r.status === "Đã giao" &&
    ["director", "manager"].includes(role) &&
    r.requested !== role
    ? "record"
    : undefined;
}
// Orders waiting for this role to accept debt over the limit or overdue.
export const creditTurn = (db: DB, r: Row, role: Role, today: string) =>
  r.kind === "order" &&
  (["Nháp", "Đã duyệt", "Chờ duyệt"].includes(r.status) || askingRelease(r) || recheckRelease(db, r, today)) &&
  !cancelPending(r) && db[r.customer!]?.credit !== undefined &&
  r.creator !== role &&
  creditReviewer(db, r, today) === role &&
  creditStatus(db, r, today).pending;
// Money reported by sellers that accounting still has to agree to.
export const claimTurn = (r: Row, role: Role | "finance") =>
  r.kind === "order" && role === accountant && waitingClaims(r).length > 0;
// Orders whose goods wait for accounting; debt that needs a decision goes first.
export const releaseTurn = (db: DB, r: Row, role: Role | "finance", today: string) =>
  r.kind === "order" &&
  role === accountant &&
  askingRelease(r) && !cancelPending(r) &&
  !creditStatus(db, r, today).missingLimit &&
  !creditStatus(db, r, today).pending;
// Everything waiting for this role; the bell and the workspace count the same.
export const myTurn = (db: DB, role: Role | "finance", today?: string) =>
  (["quote", "order", ...docKinds] as Kind[]).flatMap((kind) =>
    list(db, kind).filter(
      (r) =>
        (role !== accountant && turnOf(r, role)) ||
        claimTurn(r, role) ||
        (today &&
          ((role !== accountant && creditTurn(db, r, role, today)) || releaseTurn(db, r, role, today))),
    ),
  );
// Who the document is waiting for, in words.
export function waitingFor(r: Row) {
  if (r.status === "Chờ duyệt")
    return r.kind === "refund" || r.creator === "manager"
      ? "Chờ Giám đốc duyệt."
      : "Chờ QLKD hoặc Giám đốc duyệt.";
  if (
    (r.kind === "invoice" &&
      ["Chờ xử lý", "Đã tiếp nhận"].includes(r.status)) ||
    (r.kind === "stockout" &&
      ["Chờ xử lý", "Đã chuẩn bị"].includes(r.status)) ||
    (r.kind === "return" && ["Đã duyệt", "Đã nhận hàng"].includes(r.status)) ||
    (r.kind === "purchase" && ["Đã duyệt", "Đã đặt"].includes(r.status))
  )
    return "QLKD xử lý thay bộ phận " + (r.team ?? "nhận") + ".";
  return "";
}

const held = (db: DB, kind: Kind, order: string, states: string[], self = "") =>
  list(db, kind)
    .filter(
      (x) => x.order === order && x.id !== self && states.includes(x.status),
    )
    .flatMap((x) => x.items ?? []);
const onLine = (items: { index: number; qty: number }[], index: number) =>
  sum(
    items.filter((x) => x.index === index),
    (x) => x.qty,
  );
const tidy = (n: number) => Math.max(0, Math.round(n * 1e6) / 1e6);
type Left = { index: number; left: number };
const lines = (order: Row, f: (index: number) => number): Left[] =>
  (order.lines ?? []).flatMap((_, index) => {
    const left = tidy(f(index));
    return left > 0 ? [{ index, left }] : [];
  });
export const returnable = (db: DB, o: Row, self = ""): Left[] => {
  const taken = [
    ...approvedReturns(db, o.id),
    ...held(db, "return", o.id, ["Chờ duyệt"], self),
  ];
  return lines(o, (i) =>
    db[o.lines![i].sku]?.nature === "Dịch vụ"
      ? 0
      : o.lines![i].delivered - onLine(taken, i),
  );
};
export const issuable = (db: DB, o: Row, self = ""): Left[] => {
  const taken = held(db, "stockout", o.id, ["Chờ xử lý", "Đã chuẩn bị"], self);
  return lines(
    o,
    (i) => quantity(o.lines![i]) - o.lines![i].delivered - onLine(taken, i),
  );
};
// Deliveries that still have no live invoice request, with what is left on each.
export function uninvoiced(db: DB, o: Row, self = "") {
  const used = list(db, "invoice")
    .filter(
      (x) =>
        x.order === o.id &&
        x.id !== self &&
        !["Hủy", "Trả lại"].includes(x.status),
    )
    .map((x) => x.shipment);
  const sent = deliveries(o).filter((d) => !used.includes(d.code));
  return [...new Set(sent.map((d) => d.code))].flatMap((code) => {
    const items = lines(o, (i) => invoiceable(db, o, code, i, self));
    return items.length
      ? [{ code, date: sent.find((d) => d.code === code)!.date, items }]
      : [];
  });
}
export const covered = (db: DB, o: Row) => {
  const back = approvedReturns(db, o.id);
  return deliveries(o).flatMap((d) => {
    const left = tidy(
      Math.min(d.qty, o.lines![d.index].delivered - onLine(back, d.index)),
    );
    return left > 0 && db[o.lines![d.index].sku]?.nature !== "Dịch vụ"
      ? [{ ...d, left }]
      : [];
  });
};
// Goods an order still needs beyond the stock already kept for it.
export function shortages(db: DB, o: Row, stock: ReturnType<typeof inventory>) {
  const need = new Map<string, number>();
  for (const l of o.lines ?? [])
    for (const c of components(l))
      if (db[c.sku]?.nature === "Hàng hóa")
        need.set(
          c.sku,
          (need.get(c.sku) ?? 0) + (quantity(l) - l.delivered) * c.qty,
        );
  return [...need].flatMap(([sku, n]) => {
    const qty = tidy(n - (stock(sku, o.warehouse).orders[o.id] ?? 0));
    return qty > 0 ? [{ sku, qty }] : [];
  });
}
export const lowStock = (db: DB, stock: ReturnType<typeof inventory>) =>
  list(db, "product").flatMap((p) => {
    const qty = tidy((p.minStock ?? 0) - stock(p.id).available);
    return p.active && p.nature === "Hàng hóa" && qty > 0
      ? [{ sku: p.id, qty: Math.ceil(qty) }]
      : [];
  });

export type Stage = [string, "xong" | "một phần" | "chưa"];
// Five independent branches of one order.
export function orderStages(db: DB, o: Row): Stage[] {
  const back = approvedReturns(db, o.id),
    billed = held(db, "invoice", o.id, ["Đã ghi số hóa đơn"]),
    rows = o.lines ?? [];
  const given = rows.filter((l) => l.delivered > 0).length,
    active = confirmed(o);
  const full = rows.every(
    (l, i) => onLine(billed, i) >= l.delivered - onLine(back, i) - 1e-6,
  );
  const state = (done: boolean, part: boolean) =>
    done ? "xong" : part ? "một phần" : "chưa";
  return [
    ["Xác nhận", state(active, false)],
    ["Giao", state(o.status === "Đã giao", given > 0)],
    ["Hóa đơn", state(given > 0 && full, billed.length > 0)],
    [
      "Thu đủ",
      state(
        active && debt(o) === 0,
        active && !!o.payments?.some((p) => !p.void),
      ),
    ],
    ["Ghi doanh số", state(!!o.recorded, o.recognition === "Đề nghị ghi")],
  ];
}
export const documentsOf = (db: DB, order: string) =>
  Object.values(db).filter((r) => isDoc(r.kind) && r.order === order);
export const canRefund = (db: DB, o: Row, self = "") =>
  Math.max(
    0,
    overpaid(o) -
      sum(
        list(db, "refund").filter(
          (r) =>
            r.order === o.id &&
            r.id !== self &&
            ["Nháp", "Chờ duyệt"].includes(r.status),
        ),
        (r) => r.amount ?? 0,
      ),
  );
// Whether the order still has something this kind of document can be written for.
export const available = (db: DB, kind: DocKind, o: Row, self = "") =>
  kind === "care" ||
  (confirmed(o) &&
    (kind === "return"
      ? returnable(db, o, self).length > 0
      : kind === "refund"
        ? canRefund(db, o, self) > 0
        : kind === "invoice"
          ? uninvoiced(db, o, self).length > 0
          : kind === "warranty"
            ? covered(db, o).length > 0
            : kind === "stockout"
              ? released(o) && issuable(db, o, self).length > 0
              : true));
export const overdue = (r: Row, today: string) => {
  const due = r.kind === "warranty" ? r.eta : r.due;
  return r.status !== "Hoàn thành" && !!due && due < today;
};

export const leadColumns = [
  "Tên",
  "Điện thoại",
  "Zalo",
  "Email",
  "Tổ chức",
  "Chức danh",
  "Nguồn",
  "Nhu cầu",
  "Tỉnh/thành",
];
const leadKeys = "name phone zalo email org job source note city".split(" ");
export function parseLeads(text: string) {
  const entries: Partial<Row>[] = [],
    errors: string[] = [],
    seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const cells = raw.split("\t").map((v) => v.trim());
    if (!i && cells[0].toLowerCase() === "tên") return;
    const entry = Object.fromEntries(
      leadKeys.map((k, n) => [k, cells[n] ?? ""]),
    ) as Partial<Row> & Record<string, string>;
    const fail = (message: string) =>
      errors.push("Dòng " + (i + 1) + ": " + message);
    if (cells.length > leadKeys.length) return fail("thừa cột.");
    const ok = parseCustomer({
      name: entry.name,
      phone: entry.phone,
      email: entry.email,
    });
    if (!ok.success)
      return fail(ok.error.issues[0]?.message ?? "Kiểm tra thông tin.");
    const key = entry.phone!.replace(/\D/g, "") || entry.email!.toLowerCase();
    if (key && seen.has(key)) return fail("trùng với dòng phía trên.");
    seen.add(key);
    entries.push(entry);
  });
  if (entries.length > 200) errors.push("Mỗi lần dán tối đa 200 dòng.");
  return { entries, errors };
}
