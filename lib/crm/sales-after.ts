// After-sales, lead, note and merge commands. Only sales-store calls this.
import {
  type Row,
  type DB,
  type Role,
  type Item,
  type Kind,
  isOpenTask,
  list,
} from "./sales-model";
import {
  buyingCycle,
  components,
  confirmed,
  deliveries,
  ensure,
  overpaid,
  plus,
  quantity,
  returnValue,
  sum,
  warrantyEnd,
} from "./sales-calc";
import { released, recheckRelease } from "./sales-links";
import { reps } from "./presentation";
import type { Command } from "./sales-store";
import { hasConsent } from "../web/rules";
import {
  erasingText,
  followDays,
  openWork,
  shareLead,
  siteSteps,
} from "./web-view";

export const afterKinds: Kind[] = [
  "return",
  "refund",
  "invoice",
  "warranty",
  "care",
  "stockout",
  "purchase",
  "lead",
  "note",
];
export const careTypes = ["Tư vấn", "Khiếu nại", "Chăm sóc định kỳ"];
export function leadGroup(r: Row) {
  switch (r.web?.party) {
    case "homeowner": return "Chủ đầu tư";
    case "contractor": return "Nhà thầu";
    case "dealer": return "Đại lý";
    default: return r.job === "Chủ nhà" ? "Chủ đầu tư" : r.group;
  }
}
export const leadStates = [
  "Mới",
  "Đang liên hệ",
  "Đủ điều kiện",
  "Đã chuyển",
  "Không phù hợp",
];
export const serviceDays = { respond: 1, resolve: 3 };
export const receiving: Partial<Record<Kind, string>> = {
  return: "Kho",
  refund: "Kế toán",
  invoice: "Kế toán",
  warranty: "Kỹ thuật",
  care: "Kinh doanh",
  stockout: "Kho",
  purchase: "Mua hàng",
};
// Returns that have taken effect on money and on the quantity sold.
const approvedStates = ["Đã duyệt", "Đã nhận hàng", "Hoàn tất"];
export const approvedReturns = (db: DB, order: string): Item[] =>
  list(db, "return")
    .filter((x) => x.order === order && approvedStates.includes(x.status))
    .flatMap((x) => x.items ?? []);
const lineQty = (items: Item[], index: number) =>
  sum(
    items.filter((x) => x.index === index),
    (x) => x.qty,
  );

// Quantity of one order line that may still be put on an invoice request.
export function invoiceable(
  db: DB,
  order: Row,
  code: string,
  index: number,
  self = "",
) {
  const delivery = sum(
    deliveries(order).filter((d) => d.code === code && d.index === index),
    (d) => d.qty,
  );
  const requested = list(db, "invoice")
    .filter(
      (x) =>
        x.order === order.id &&
        x.id !== self &&
        !["Hủy", "Trả lại"].includes(x.status),
    )
    .flatMap((x) => x.items ?? []);
  const left =
    order.lines![index].delivered -
    lineQty(requested, index) -
    lineQty(approvedReturns(db, order.id), index);
  return Math.max(0, Math.min(delivery, left));
}
// Purchase rhythm of one customer, merged records included.
export const cycleOf = (db: DB, ids: string[]) =>
  buyingCycle(
    list(db, "order")
      .filter((o) => ids.includes(o.customer ?? "") && confirmed(o))
      .map((o) => o.date),
  );

// Always with whoever looks after the customer: contacts, and a dealer's web files.
export const attached = (db: DB, customer: string) =>
  [...list(db, "contact"), ...list(db, "dossier")].filter(
    (x) => x.customer === customer,
  );
// Records that move with a handoff. Orders are never re-assigned here.
export function handoffTargets(db: DB, row: Row, include: string[]) {
  const mine = (x: Row) =>
    row.kind === "customer" ? x.customer === row.id : x.deal === row.id;
  const pick = (key: string, kind: Kind, open: (x: Row) => boolean) =>
    include.includes(key)
      ? list(db, kind).filter((x) => mine(x) && open(x))
      : [];
  return [
    ...pick(
      "deals",
      "deal",
      (x) => row.kind === "customer" && x.status === "Đang mở",
    ),
    ...pick("activities", "activity", isOpenTask),
    ...pick("quotes", "quote", (x) => ["Nháp", "Trả lại"].includes(x.status)),
  ];
}
export type AfterContext = {
  db: DB;
  role: Exclude<Role, "dealer">;
  day: string;
  now: string;
  command: Command;
  created: boolean;
  row: Row;
  put: (row: Row) => void;
  own: (id: string | undefined, kind: Kind) => Row;
  ship: (order: Row, index: number, qty: number) => void;
  next: (kind: Kind) => string;
};

const fields: Partial<Record<Kind, string>> = {
  return: "order items reason note",
  refund: "order amount reason note",
  invoice: "order shipment items org taxId address email note",
  warranty: "order shipment items note eta receiver",
  care: "name customer order group priority note rep",
  stockout: "order items note",
  purchase: "order parts note",
  lead: "name phone zalo email org place ward interest job source note city rep external salute position taxId party campaign building system size budget timing extra",
  note: "target note pinned group docType docVersion link",
};

export function after(x: AfterContext) {
  const { db, role, day, now, command: c, row: r, put, own } = x;
  const a = c.action,
    data = c.data ?? {},
    reason = c.reason?.trim() ?? "",
    leader = role !== "sale",
    kind = r.kind;
  const requireReason = () => ensure(reason, "Cần nhập lý do.");
  // The first answer to someone who wrote through a website stops the clock.
  const answered = () => {
    if (r.web && !r.web.responded) r.web = { ...r.web, responded: now };
  };
  const lead = () => ensure(leader, "Chỉ quản lý được xử lý.");
  const other = () =>
    ensure(role !== r.creator, "Người lập không tự xử lý phiếu của mình.");
  const state = (...s: string[]) =>
    ensure(s.includes(r.status), "Trạng thái phiếu không cho thao tác này.");

  if (a === "merge") {
    lead();
    ensure(kind === "customer" && !r.mergedInto, "Hồ sơ đã gộp.");
    const target = own(data.customer, "customer");
    ensure(
      target.id !== r.id && target.active && !target.mergedInto,
      "Chọn một khách khác đang theo dõi.",
    );
    const chosen: Row = { ...target };
    for (const key of "name group city address phone email taxId source note credit days contact shortName industry legal scale shipping terms".split(
      " ",
    ))
      if (Object.hasOwn(data, key))
        Object.assign(chosen, { [key]: Reflect.get(data, key) });
    // Web accounts, their files and every answer on consent go with the person.
    if (r.dealer) {
      const profile = target.dealer ?? r.dealer;
      chosen.dealer = {
        ...profile,
        accounts: [...(target.dealer?.accounts ?? []), ...r.dealer.accounts],
      };
      r.dealer = { ...r.dealer, accounts: [] };
    }
    if (r.consents)
      chosen.consents = [...(target.consents ?? []), ...r.consents];
    put(chosen);
    for (const d of list(db, "dossier").filter((d) => d.customer === r.id))
      put({ ...d, customer: target.id, rep: target.rep });
    r.mergedInto = target.id;
    r.active = false;
    r.status = "Đã gộp";
    r.reason = reason;
    return;
  }

  // Order referenced by the document; its owner owns the document.
  const order = () => {
    const o = own(r.order, "order");
    ensure(confirmed(o), "Đơn chưa xác nhận.");
    return o;
  };
  const items = () => {
    const rows = r.items ?? [];
    ensure(
      rows.length && new Set(rows.map((i) => i.index)).size === rows.length,
      "Cần ít nhất một dòng, không lặp dòng.",
    );
    return rows;
  };
  const peers = (states: string[]) =>
    list(db, kind)
      .filter(
        (p) =>
          p.order === r.order && p.id !== r.id && states.includes(p.status),
      )
      .flatMap((p) => p.items ?? []);
  // Validate quantities, and price returns from the approved ones only.
  function checkReturn(o: Row, pending: string[]) {
    const done = approvedReturns(db, o.id),
      held = [...done, ...peers(pending)];
    r.items = items().map((i) => {
      const line = o.lines![i.index];
      ensure(
        line && db[line.sku]?.nature !== "Dịch vụ",
        "Dòng dịch vụ không trả số lượng.",
      );
      ensure(
        i.qty <= line.delivered - lineQty(held, i.index) + 1e-9,
        "Số trả vượt số đã giao.",
      );
      return { ...i, value: returnValue(o, done, i.index, i.qty) };
    });
    r.amount = sum(r.items, (i) => i.value);
  }
  const otherRefunds = () =>
    sum(
      list(db, "refund").filter(
        (p) =>
          p.order === r.order &&
          p.id !== r.id &&
          ["Nháp", "Chờ duyệt"].includes(p.status),
      ),
      (p) => p.amount ?? 0,
    );
  const checkRefund = () =>
    ensure(
      r.amount && r.amount <= overpaid(order()) - otherRefunds(),
      "Số hoàn vượt phần đã thu dư.",
    );
  function checkInvoice(o: Row) {
    ensure(
      deliveries(o).some((d) => d.code === r.shipment),
      "Chọn phiếu giao của đơn.",
    );
    ensure(
      !list(db, "invoice").some(
        (p) =>
          p.id !== r.id &&
          p.order === o.id &&
          p.shipment === r.shipment &&
          !["Hủy", "Trả lại"].includes(p.status),
      ),
      "Lần giao này đã có đề nghị hóa đơn.",
    );
    for (const i of items())
      ensure(
        i.qty <= invoiceable(db, o, r.shipment!, i.index, r.id) + 1e-9,
        "Số đề nghị vượt số còn được lập.",
      );
  }
  function checkStockout(o: Row) {
    ensure(o.cancelRequest?.state !== "Chờ duyệt", "Đơn đang chờ duyệt hủy.");
    ensure(!recheckRelease(db, o, day), "Cần kiểm tra hạn mức và duyệt xuất lại.");
    ensure(released(o), "Cần Kế toán duyệt xuất kho trước khi yêu cầu kho.");
    const held = peers(["Chờ xử lý", "Đã chuẩn bị"]);
    for (const i of items()) {
      const line = o.lines![i.index];
      ensure(
        line &&
          i.qty <=
            quantity(line) - line.delivered - lineQty(held, i.index) + 1e-9,
        "Số chờ xuất và đã giao vượt số đặt.",
      );
    }
  }
  const approver = () => {
    state("Chờ duyệt");
    ensure(
      role !== r.creator && role !== r.sender,
      "Không được tự duyệt. Cần người khác lập.",
    );
    ensure(
      kind === "refund" || r.creator === "manager"
        ? role === "director"
        : leader,
      "Phiếu này cần cấp duyệt khác.",
    );
  };

  if (a === "save") {
    if (kind === "note" && !x.created)
      ensure(leader || r.creator === role, "Chỉ người viết được sửa.");
    else if (kind !== "lead")
      ensure(
        x.created || ["Nháp", "Trả lại"].includes(r.status),
        "Phiếu đã khóa.",
      );
    if (kind === "return" || kind === "refund")
      ensure(role !== "director", "Giám đốc không lập phiếu này.");
    for (const key of fields[kind]!.split(" "))
      if (Object.hasOwn(data, key))
        Object.assign(r, { [key]: Reflect.get(data, key) });
    r.team = receiving[kind];
    if (r.order) {
      const o = order();
      r.customer = o.customer;
      r.rep = o.rep;
    }
    if (kind === "return" || kind === "refund") {
      ensure(r.reason, "Cần chọn lý do.");
      r.status = "Nháp";
      if (kind === "return") checkReturn(order(), ["Chờ duyệt"]);
      else checkRefund();
      r.name = (kind === "return" ? "Trả hàng " : "Hoàn tiền ") + r.order;
    }
    if (kind === "invoice") {
      const o = order();
      checkInvoice(o);
      r.org ||= db[r.customer!].name;
      r.status = "Nháp";
      r.name = "Đề nghị hóa đơn " + o.id;
    }
    if (kind === "stockout") {
      checkStockout(order());
      r.status = "Chờ xử lý";
      r.name = "Yêu cầu xuất kho " + r.order;
    }
    if (kind === "warranty") {
      const o = order(),
        [i] = items(),
        line = o.lines![i.index],
        sent = deliveries(o).find(
          (d) => d.code === r.shipment && d.index === i.index,
        );
      ensure(line && sent, "Chọn dòng đã giao.");
      ensure(
        db[line.sku]?.nature !== "Dịch vụ" &&
          i.qty <=
            Math.min(
              sent.qty,
              line.delivered - lineQty(approvedReturns(db, o.id), i.index),
            ),
        "Số bảo hành vượt số đã giao.",
      );
      ensure(r.note, "Mô tả lỗi.");
      const months = sent.months ?? db[line.sku]?.warranty ?? 0;
      r.from = sent.date;
      r.until = warrantyEnd(sent.date, months);
      r.status = "Mới";
      r.name = "Bảo hành " + line.sku + " · " + o.id;
    }
    if (kind === "care") {
      const client = own(r.customer, "customer");
      ensure(careTypes.includes(r.group ?? ""), "Chọn loại phiếu.");
      if (!r.order) r.rep = client.rep;
      const limit = db.settings.service ?? serviceDays;
      r.respond = plus(day, limit.respond);
      r.due = plus(day, limit.resolve);
      r.status = "Mới";
    }
    if (kind === "purchase") {
      ensure(
        r.parts?.length &&
          r.parts.every((p) => db[p.sku]?.nature === "Hàng hóa"),
        "Chọn mã hàng cần mua.",
      );
      if (!r.order) r.rep = role === "sale" ? reps[0] : r.rep;
      r.status = "Chờ duyệt";
      r.name =
        "Yêu cầu mua " + (r.order ?? r.parts.map((p) => p.sku).join(", "));
    }
    if (kind === "lead") {
      ensure(x.created || r.status !== "Đã chuyển", "Tiềm năng đã chuyển đổi.");
      r.status ||= "Mới";
      if (role === "sale") r.rep = reps[0];
      // Typed in or read from a file: shared out like web leads when switched on.
      else if (x.created && !r.rep && db.settings?.intake?.manual)
        r.rep = shareLead(db, r.city) ?? "";
      ensure(!r.rep || reps.includes(r.rep), "Chọn nhân viên.");
      const old = db[r.id];
      if (old && old.rep !== r.rep) {
        ensure(
          !r.web || !old.rep,
          "Khách từ web: dùng Chuyển người phụ trách và ghi lý do.",
        );
        for (const work of openWork(db, r)) put({ ...work, rep: r.rep });
      }
    }
    if (kind === "note") {
      const target = r.target ? db[r.target] : undefined;
      ensure(target && (leader || target.rep === reps[0]), "Chọn hồ sơ.");
      ensure(r.note, "Nhập nội dung ghi chú.");
      r.rep = target.rep;
      r.name = "Ghi chú " + target.id;
    }
    if (!leader && kind !== "note")
      ensure(r.rep === reps[0], "Chỉ được thao tác cho Hoàng Anh.");
    return;
  }

  if (a === "pin") {
    ensure(kind === "note", "Thao tác không hợp lệ.");
    r.pinned = !r.pinned;
  } else if (a === "submit") {
    ensure(["return", "refund", "invoice"].includes(kind), "Không cần trình.");
    state("Nháp");
    r.sender = role;
    if (kind === "return") checkReturn(order(), ["Chờ duyệt"]);
    if (kind === "refund") checkRefund();
    if (kind === "invoice") checkInvoice(order());
    r.status = kind === "invoice" ? "Chờ xử lý" : "Chờ duyệt";
  } else if (a === "approve") {
    ensure(["return", "refund", "purchase"].includes(kind), "Không cần duyệt.");
    approver();
    if (kind === "return") {
      const o = structuredClone(order());
      checkReturn(o, []);
      o.returns = [
        ...(o.returns ?? []),
        {
          id: r.id,
          date: day,
          amount: r.amount!,
          booked: !!o.recorded,
          items: r.items!.map((i) => ({ index: i.index, value: i.value })),
        },
      ];
      put(o);
      for (const bill of list(db, "invoice"))
        if (
          bill.order === o.id &&
          bill.invoiceNo &&
          bill.items?.some((i) => r.items!.some((j) => j.index === i.index))
        )
          put({ ...bill, adjust: true });
    }
    if (kind === "refund") {
      const o = structuredClone(order());
      ensure(r.amount! <= overpaid(o), "Số hoàn vượt phần đã thu dư.");
      o.refunds = [
        ...(o.refunds ?? []),
        { id: r.id, date: day, amount: r.amount! },
      ];
      put(o);
    }
    r.status = "Đã duyệt";
    r.approver = role;
    r.handled = day;
  } else if (a === "reject") {
    requireReason();
    if (kind === "invoice") {
      lead();
      other();
      state("Chờ xử lý", "Đã tiếp nhận");
      r.status = "Trả lại";
    } else if (kind === "stockout") {
      lead();
      state("Chờ xử lý", "Đã chuẩn bị");
      r.status = "Từ chối";
    } else {
      ensure(["return", "refund", "purchase"].includes(kind), "Không hợp lệ.");
      approver();
      r.status = "Từ chối";
    }
    r.reason = reason;
  } else if (a === "cancel") {
    requireReason();
    ensure(leader || r.creator === role, "Chỉ người lập được hủy.");
    if (kind === "return" || kind === "refund") state("Nháp", "Chờ duyệt");
    else if (kind === "invoice") state("Nháp", "Chờ xử lý", "Trả lại");
    else if (kind === "stockout") state("Chờ xử lý");
    else if (kind === "purchase") state("Chờ duyệt");
    else ensure(false, "Phiếu này không hủy.");
    r.status = "Hủy";
    r.reason = reason;
  } else if (a === "restock") {
    ensure(kind === "return", "Thao tác không hợp lệ.");
    lead();
    state("Đã duyệt");
    const o = structuredClone(order());
    o.restock = [
      ...(o.restock ?? []),
      ...r.items!.flatMap((i) =>
        components(o.lines![i.index])
          .filter((p) => db[p.sku]?.nature === "Hàng hóa")
          .map((p) => ({
            sku: p.sku,
            qty: i.qty * p.qty,
            defect: i.condition === "Hàng lỗi",
          })),
      ),
    ];
    put(o);
    r.status = "Đã nhận hàng";
  } else if (a === "finish") {
    ensure(kind === "return", "Thao tác không hợp lệ.");
    lead();
    state("Đã nhận hàng");
    r.status = "Hoàn tất";
  } else if (a === "accept") {
    ensure(kind === "invoice", "Thao tác không hợp lệ.");
    lead();
    other();
    state("Chờ xử lý");
    r.status = "Đã tiếp nhận";
  } else if (a === "number") {
    ensure(kind === "invoice", "Thao tác không hợp lệ.");
    lead();
    other();
    state("Đã tiếp nhận");
    ensure(data.invoiceNo && data.invoiceDate, "Nhập số và ngày hóa đơn.");
    checkInvoice(order());
    r.invoiceNo = data.invoiceNo;
    r.invoiceDate = data.invoiceDate;
    r.status = "Đã ghi số hóa đơn";
  } else if (a === "prepare" || a === "issue") {
    ensure(kind === "stockout", "Thao tác không hợp lệ.");
    lead();
    if (a === "prepare") {
      state("Chờ xử lý");
      const o = order();
      ensure(!o.cancelRequest || o.cancelRequest.state !== "Chờ duyệt", "Đơn đang chờ duyệt hủy.");
      ensure(released(o) && !recheckRelease(db, o, day), "Cần Kế toán duyệt xuất kho.");
      r.status = "Đã chuẩn bị";
    } else {
      state("Đã chuẩn bị");
      const o = structuredClone(order());
      for (const i of items()) x.ship(o, i.index, i.qty);
      put(o);
      r.status = "Đã xuất";
    }
  } else if (a === "advance") {
    const next = data.status ?? "";
    if (kind === "purchase") {
      lead();
      ensure(
        (r.status === "Đã duyệt" && next === "Đã đặt") ||
          (r.status === "Đã đặt" && next === "Đã nhận" && !r.target),
        r.target
          ? "Yêu cầu này theo lô " + r.target + ". Hãy nhập kho từ lô."
          : "Không chuyển được trạng thái.",
      );
    } else if (kind === "lead") {
      ensure(
        r.status !== "Đã chuyển" &&
          next !== "Đã chuyển" &&
          next !== r.status &&
          leadStates.includes(next),
        "Không chuyển được trạng thái.",
      );
      ensure(r.active, "Hồ sơ đã xóa dữ liệu.");
      if (next === "Không phù hợp") requireReason();
      if (next !== "Mới") answered();
      if (reason) r.reason = reason;
    } else {
      ensure(kind === "warranty" || kind === "care", "Thao tác không hợp lệ.");
      const flow: Record<string, string[]> = {
        Mới: ["Đang xử lý"],
        "Đang xử lý": ["Chờ khách", "Hoàn thành"],
        "Chờ khách": ["Đang xử lý", "Hoàn thành"],
      };
      ensure(flow[r.status]?.includes(next), "Không chuyển được trạng thái.");
      if (next === "Hoàn thành") {
        requireReason();
        r.result = reason;
        r.handled = day;
        if (kind === "care" && data.score) r.score = data.score;
      }
    }
    r.status = next;
  } else if (a === "assign") {
    ensure(kind === "lead", "Thao tác không hợp lệ.");
    lead();
    ensure(c.rep && reps.includes(c.rep), "Chọn nhân viên.");
    ensure(
      r.active && r.status !== "Đã chuyển",
      r.id + " đã chuyển thành khách hoặc đã xóa dữ liệu, không giao lại được.",
    );
    if (r.web && r.rep && r.rep !== c.rep) {
      requireReason();
      r.reason = reason;
    }
    r.rep = c.rep;
    for (const work of openWork(db, r)) put({ ...work, rep: r.rep });
  } else if (a === "convert") {
    ensure(kind === "lead" && r.active, "Thao tác không hợp lệ.");
    ensure(
      r.status !== "Đã chuyển" && r.status !== "Không phù hợp",
      "Tiềm năng này không chuyển đổi được.",
    );
    ensure(!r.erase, erasingText);
    ensure(r.rep, "Phân công người phụ trách trước.");
    let client: Row;
    const chosen = data.customer ?? r.customer;
    if (chosen) {
      client = own(chosen, "customer");
      ensure(client.active, "Khách hàng đã ngừng theo dõi.");
      // What this person refused holds for the customer too; a yes does not widen.
      const refused = (r.consents ?? []).filter(
        (c) => !c.granted && !hasConsent(r.consents!, c.purpose),
      );
      if (refused.length) {
        client = {
          ...client,
          consents: [...(client.consents ?? []), ...refused],
        };
        put(client);
      }
    } else {
      client = {
        kind: "customer",
        id: x.next("customer"),
        name: r.org || r.name,
        rep: r.rep,
        status: "",
        date: day,
        active: true,
        group: data.group || leadGroup(r),
        campaign: r.campaign || r.web?.campaign,
        interest: r.interest || r.web?.topic,
        ward: r.ward,
        city: r.city,
        phone: r.phone,
        email: r.email,
        source: r.source,
      };
      if (r.consents) client.consents = r.consents;
      put(client);
    }
    let site = data.site;
    if (site === "new") {
      ensure(r.web?.project && r.city, "Cần tên công trình và tỉnh, thành.");
      site = x.next("site");
      put({
        kind: "site",
        id: site,
        name: r.web.project,
        rep: client.rep,
        status: "Đang theo dõi",
        date: day,
        active: true,
        creator: role,
        city: r.city,
        customer: client.id,
        points: siteSteps[0],
        project: {
          investor: "",
          ownerPhone: "",
          architect: "",
          contractor: "",
          dealer: "",
          from: day,
          until: plus(day, followDays),
        },
      });
    } else if (site) own(site, "site");
    const contact = x.next("contact");
    put({
      kind: "contact",
      id: contact,
      name: r.name,
      customer: client.id,
      rep: client.rep,
      status: "",
      date: day,
      active: true,
      job: r.job,
      phone: r.phone,
      email: r.email,
      main: !list(db, "contact").some(
        (p) => p.customer === client.id && p.main && p.active,
      ),
    });
    const deal = x.next("deal");
    put({
      kind: "deal",
      id: deal,
      name: r.web?.project || r.place || client.name,
      customer: client.id,
      rep: client.rep,
      site,
      status: "Đang mở",
      date: day,
      entered: day,
      step: 1,
      active: true,
      creator: role,
      source: r.source,
      campaign: r.campaign || r.web?.campaign,
      place: site ? db[site]?.name : r.web?.project || r.place,
      interest: r.interest,
      ward: r.ward,
      note: r.note,
    });
    for (const work of list(db, "activity"))
      if (work.target === r.id)
        put({ ...work, customer: client.id, contact, deal });
    answered();
    Object.assign(r, {
      customer: client.id,
      contact,
      deal,
      status: "Đã chuyển",
      handled: day,
    });
  } else ensure(false, "Lệnh không hợp lệ.");
}
