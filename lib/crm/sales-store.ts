import { repFor, teamSale, teamScope, withoutTeams, type TeamViewer } from "./team-preview";
import { missingToMove } from "./deal";
import {
  type Changes,
  type Row,
  type DB,
  type Role,
  type OrderActor,
  roles,
  empty,
  entity,
  idFor,
  isOpenTask,
  list,
  live,
  reasons,
  salesKey,
  stockRooms,
  warehouses,
} from "./sales-model";
import {
  approvals,
  confirmed,
  days,
  components,
  debt,
  ensure,
  inventory,
  localDay,
  paid,
  plus,
  quantity,
  reprice,
  total,
  totals,
  availableToPlan,
  returned,
  resolveCustomer,
} from "./sales-calc";
import { after, afterKinds, attached, handoffTargets } from "./sales-after";
import { checkTiers, web, webActions, webKinds } from "./sales-web";
import { closingFor } from "./dealers";
import { checkIntake } from "./web-view";
import { reps } from "./presentation";
import {
  accountant, canSell, cancelPending, cancelTurn, receiptTotal,
  askingRelease,
  recheckRelease,
  released,
  activeOrder,
  claimed,
  creditReviewer,
  creditStatus,
  historicalOrder,
  customerWork,
  pendingProductOrders,
  stoppedSku,
} from "./sales-links";
import type { Directory } from "./customer-demo";
import {
  carries,
  checkExtras,
  checkForm,
  docsOf,
  dupesOf,
  extrasOf,
  formKinds,
  inForce,
  isDated,
  listFields,
  listKeys,
  listOf,
  lockedWords,
  wordsOf,
} from "../../modules/settings/public";
import { holdEnd } from "../../modules/settings/logic/watch";
import {
  binDays,
  followers,
  refsOf,
  whyKept,
} from "../../shared/data/logic/bin";
import {
  findTwins,
  hiddenTwin,
  twinLabels,
} from "../../shared/data/logic/twins";
import {
  relationalChanges as changes,
  relationalEntity,
  type RelatedRow,
  type Conversion,
  readConversion,
  auditView,
  isDirect,
  related,
  lockedSku,
  prepareLines,
  brandsOf,
  quickSource,
  segments,
  priceGroup,
} from "./relations-model";
export function loadChanges(raw: string | null | undefined) {
  if (raw === null) return empty();
  try {
    if (raw) {
      const v = changes.parse(JSON.parse(raw));
      if (
        Object.entries(v.rows).every(
          ([id, r]) => r.id === id && !Object.hasOwn(Object.prototype, id),
        )
      )
        return v;
    }
  } catch {}
  return undefined;
}
export function writeChanges(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  raw: string | null | undefined,
  next: Changes | null,
) {
  ensure(loadChanges(raw), "Dữ liệu lỗi. Đã khóa ghi để bảo vệ dữ liệu.");
  ensure(
    storage.getItem(salesKey) === raw,
    "Thẻ khác đã sửa dữ liệu. Tải lại trước khi lưu.",
  );
  const data = next ? JSON.stringify(changes.parse(next)) : null;
  try {
    if (data) storage.setItem(salesKey, data);
    else storage.removeItem(salesKey);
  } catch {
    throw Error(
      "Không đủ dung lượng hoặc trình duyệt chặn ghi. Dữ liệu cũ vẫn được giữ.",
    );
  }
}
// Whether this many more characters still fit, tried on a key of its own so
// that the saved data is never at stake.
export function hasRoom(
  storage: Pick<Storage, "setItem" | "removeItem">,
  extra: number,
) {
  const key = salesKey + ".room";
  try {
    storage.setItem(key, "0".repeat(Math.max(0, Math.ceil(extra))));
    return true;
  } catch {
    return false;
  } finally {
    try {
      storage.removeItem(key);
    } catch {}
  }
}
export function mergeDirectory(
  base: DB,
  data: Directory | undefined,
  day: string,
): DB {
  const db = { ...base };
  for (const c of data?.rows ?? []) {
    db[c.code] = entity.parse({
      kind: "customer",
      id: c.code,
      name: c.name,
      date: day,
      rep: c.rep,
      group: c.type,
      city: c.city,
      address: c.address,
      phone: c.phone,
      email: c.email,
      source: c.source,
      taxId: c.taxId,
      note: c.notes,
      contact: c.contact,
    });
    if (c.contact || c.phone || c.email) {
      const id = "LH-" + c.code;
      db[id] = entity.parse({
        kind: "contact",
        id,
        customer: c.code,
        name: c.contact || c.name,
        main: true,
        rep: c.rep,
        job: c.role,
        phone: c.phone,
        email: c.email,
        date: day,
      });
    }
  }
  return db;
}
// Browser presentation scopes only. Never use these roles to authorize server data.
const shared = ["product", "category", "policy", "config", "lot", "closing"];
export function visible(row: Row, role: Role, db?: DB): boolean {
  // Historical orders retain their credited rep. Access follows the customer.
  // Open deals and tasks also reach the person doing them, and the shared pool.
  if (role === "sale" && db) {
    const working =
      (row.kind === "deal" && row.status === "Đang mở" && !row.rep) ||
      (["deal", "activity"].includes(row.kind) &&
        !["Thắng", "Thua", "Hoàn thành", "Đã hủy"].includes(row.status) &&
        row.rep === reps[0]);
    // A note follows the record it is written on.
    if (row.kind === "note" && db[row.target!])
      return visible(db[row.target!], role, db);
    if (row.customer && !working && db[resolveCustomer(db, row.customer)])
      return db[resolveCustomer(db, row.customer)].rep === reps[0];
  }
  return (
    role !== "dealer" &&
    (role !== "sale" ||
      shared.includes(row.kind) ||
      row.rep === reps[0] ||
      (row.kind === "deal" && !row.rep))
  );
}
export function scope(db: DB, role: Role, viewer?: TeamViewer): DB {
  if (role === "manager") return teamScope(db, viewer);
  if (role === "dealer") return {};
  if (role !== "sale") return db;
  if (viewer) return teamScope(db, { ...viewer, sale: true });
  db = withoutTeams(db);
  return Object.fromEntries(
    Object.entries(db)
      .filter(([, r]) => visible(r, role, db))
      .map(([id, r]) => [
        id,
        r.kind === "deal" && !r.rep
          ? {
              kind: r.kind,
              id,
              date: r.date,
              status: r.status,
              active: true,
              name: "Cơ hội chưa giao",
              rep: "",
            }
          : r.kind === "closing"
            ? closingFor(r, role, (id) => !!db[id] && visible(db[id], role, db))
            : r.kind === "config"
              ? // Other people's targets and imports stay with the managers.
                {
                  ...r,
                  ...(r.repGoals && {
                    repGoals: { [reps[0]]: r.repGoals[reps[0]] },
                  }),
                  ...(r.imports && {
                    imports: r.imports.filter((x) => x.by === role),
                  }),
                }
              : r,
      ]),
  );
}
export function latest(db: DB, q: Row) {
  return !list(db, "quote").some(
    (x) =>
      x.series === q.series && x.sent && (x.version ?? 1) > (q.version ?? 1),
  );
}
export function nextCode(db: DB, kind: Row["kind"]) {
  const [prefix, start] = (
    {
      deal: ["CH-", 253],
      product: ["SP-", 37],
      customer: ["KH-", 113],
      contact: ["LH-", 61],
      quote: ["BG-", 126],
      order: ["ĐH-", 1211],
      activity: ["HD-", 121],
      category: ["LHM-", 1],
      policy: ["CS-", 4],
      movement: ["K-", 1],
      config: ["CFG-", 1],
      return: ["TH-", 1],
      refund: ["HT-", 1],
      // HD- and CS- already belong to activities and price policies.
      invoice: ["HDN-", 1],
      warranty: ["BH-", 1],
      care: ["CSKH-", 1],
      stockout: ["XK-", 1],
      purchase: ["YM-", 1],
      lead: ["TN-", 1],
      note: ["GC-", 1],
      site: ["CT-", 1],
      dossier: ["HSW-", 1],
      request: ["DK-", 1],
      event: ["SK-", 1],
      lot: ["LO-", 1],
      // Periods and notices are named after their month instead.
      closing: ["KC-", 1],
      notice: ["TB-", 1],
    } as const
  )[kind];
  let n: number = start;
  for (const key of Object.keys(db))
    if (key.startsWith(prefix) && /^\d+$/.test(key.slice(prefix.length)))
      n = Math.max(n, Number(key.slice(prefix.length)) + 1);
  return idFor(prefix, n, kind === "product" ? 2 : 3);
}
export type Action =
  | "fromDeal"
  | "save"
  | "toggle"
  | "submit"
  | "approve"
  | "reject"
  | "send"
  | "agree"
  | "decline"
  | "version"
  | "confirm"
  | "approveCredit"
  | "dispatch"
  | "ship"
  | "askRelease"
  | "release"
  | "holdRelease"
  | "receive"
  | "clearReceipt"
  | "returnReceipt"
  | "void"
  | "approveCancel"
  | "rejectCancel"
  | "cancel"
  | "request"
  | "record"
  | "return"
  | "move"
  | "lose"
  | "reopen"
  | "assign"
  | "finish"
  | "reschedule"
  | "plan"
  | "accept"
  | "number"
  | "restock"
  | "prepare"
  | "issue"
  | "advance"
  | "merge"
  | "convert"
  | "pin"
  | "handoff"
  | "mark"
  | "placePin"
  | "removePin"
  | "link"
  | "consent"
  | "followup"
  | "enroll"
  | "keep"
  | "erase"
  | "forget"
  | "replay"
  | "extend"
  | "settle"
  | "import"
  | "unimport"
  | "relabel"
  | "trash"
  | "restore"
  | "purge";
export type Command = {
  marketingIntake?: boolean;
  marketingTicket?: Pick<import("../../shared/shell/marketing-data").Handoff, "id" | "stage" | "owner">;
  proofTotal?: number;
  reviewedVersion?: number;
  bankRequest?: { proposedBy: "finance"; fromVersion: number; target: string; id: number };
  conversion?: Conversion;
  quickSegment?: string;
  action: Action;
  id: string;
  data?: Partial<Row>;
  reason?: string;
  index?: number;
  qty?: number;
  date?: string;
  step?: number;
  rep?: string;
  include?: string[];
  confirmStop?: boolean;
};
const keys: Record<Row["kind"], string> = {
  customer:
    "name rep group city address phone email taxId source note credit days contact shortName industry legal scale shipping terms parent phone2 zalo website billing invoiceEmail external ward showroom founded brands places tags extra",
  contact:
    "name customer phone phone2 zalo email main job org channel birthday noCall noEmail note salute position extra",
  deal: "name customer rep note lines next verification proposal stockCheck eta feedback amount rival due contact source campaign place interest extra",
  product:
    "name parent unit brand origin color spec nature convert ratio length width height radius weight density mode minimum prices tax minStock warranty terms keywords description warehouse parts note bar image extra",
  category: "name parent note code tax unit rankOrder",
  activity:
    "name customer contact deal order target rep date time group priority repeat points note status duration location end attendees progress allDay outcome extra",
  policy:
    "name parent sku group rank minQty threshold priority from until discount",
  movement: "name sku warehouse to qty note slip paper date",
  quote:
    "name customer deal lines discount until note contact address terms delivery freight inside freightFee leadTime place issued extra",
  order:
    "name customer quote lines discount due eta note warehouse address receiver contact phone terms delivery freight billing inside freightFee place issued deadline plan taxId invoiceEmail extra",
  config:
    "odds deadlines goals repGoals limits creditTier service intake tiers lists company docs holds scoring dupes idle forms extras prints",
  // After-sales kinds keep their own field lists in sales-after.
  return: "",
  refund: "",
  invoice: "",
  warranty: "",
  care: "",
  stockout: "",
  purchase: "",
  lead: "",
  note: "",
  // Web, site, lot and rank records are handled in sales-web.
  site: "",
  dossier: "",
  request: "",
  event: "",
  lot: "",
  closing: "",
  notice: "",
};
// The one delivery rule, shared by the delivery note and the warehouse request.
function shipLine(
  db: DB,
  r: Row,
  index: number,
  qty: number | undefined,
  day: string,
) {
  ensure(!cancelPending(r), "Đơn đang chờ duyệt hủy.");
  ensure(!recheckRelease(db, r, day), "Cần kiểm tra hạn mức và duyệt xuất lại trước khi giao.");
  const line = r.lines?.[index];
  ensure(
    !confirmed(r) || released(r),
    "Cần Kế toán duyệt xuất kho trước khi giao.",
  );
  ensure(
    confirmed(r) &&
      line &&
      qty &&
      qty > 0 &&
      line.delivered + qty <= quantity(line),
    "Số giao vượt phần còn lại.",
  );
  const stock = inventory(db);
  for (const part of components(line))
    if (db[part.sku].nature === "Hàng hóa")
      ensure(
        (stock(part.sku, r.warehouse).orders[r.id] ?? 0) >= qty * part.qty,
        "Thiếu tồn thực.",
      );
  line.delivered += qty;
  r.shipments = [
    ...(r.shipments ?? []),
    {
      date: day,
      index,
      qty,
      code: "PG-" + r.id + "-" + ((r.shipments?.length ?? 0) + 1),
      months: db[line.sku]?.warranty ?? 0,
    },
  ];
  r.status = r.lines!.every((l) => l.delivered === quantity(l))
    ? "Đã giao"
    : "Giao một phần";
}
// Settings a sales manager looks after; everything else is the director's.
export const managerKeys = ["intake", "lists", "scoring", "service"];
// The merged books behind the last result. Saving a file of 2,000 rows runs
// 2,000 commands in a row, and each one would otherwise copy them all again.
// The next command takes the view, so a command that fails half-way drops it.
type View = { base: DB; all: DB; db: DB; codes: Set<string> };
const views = new WeakMap<Changes, View>();
function viewOf(base: DB, delta: Changes): View {
  const known = views.get(delta);
  views.delete(delta);
  if (known?.base === base) return known;
  const all = { ...base, ...delta.rows };
  return {
    base,
    all,
    db: { ...live(all) },
    codes: new Set(Object.keys(all).map((id) => id.toUpperCase())),
  };
}
// Settings may say that a phone, tax code or email on file twice is refused.
export function refuseTwin(db: DB, role: Role, row: Row, before?: Row) {
  const rules = dupesOf(db.settings);
  if (!rules.block) return;
  const [found] = findTwins(
    db,
    row.kind,
    row,
    rules.fields.filter((f) => row[f] !== before?.[f]),
    row.id,
  );
  if (found)
    throw Error(
      visible(found.row, role, db)
        ? twinLabels[found.field] +
            " trùng với " +
            found.row.id +
            " · " +
            found.row.name +
            "."
        : hiddenTwin,
    );
}
export function execute(
  base: DB,
  delta: Changes,
  actor: OrderActor,
  c: Command,
  now: string,
  viewer?: TeamViewer,
) {
  return applyCommand(base, delta, actor, c, now, false, viewer);
}

// Chỉ phiên nhập sở hữu bản sao này. Không sao chép toàn bộ nhật ký và
// hàng nghìn dòng đã kiểm tra mỗi khi thử thêm một khách.
export function startImportCheck(base: DB, initial: Changes, role: Role, now: string) {
  let current: Changes = { ...initial, rows: { ...initial.rows }, log: [...initial.log] };
  let finished = false;
  return {
    apply(command: Command) {
      ensure(!finished, "Đã kết thúc kiểm tra tệp.");
      const stage = command.action === "save" && command.data?.kind === "customer";
      current = applyCommand(base, current, role, command, now, stage);
    },
    finish() {
      finished = true;
      return current;
    },
  };
}

function applyCommand(
  base: DB,
  delta: Changes,
  actor: OrderActor,
  c: Command,
  now: string,
  stage: boolean,
  viewer?: TeamViewer,
) {
  // The two back-office desks can only process existing documents. They
  // share the unfiltered document reader, never a general command role.
  const specialist = actor === accountant || actor === "warehouse";
  ensure(specialist || roles.safeParse(actor).success, "Vai trò không hợp lệ.");
  const role: Role = specialist ? "manager" : actor;
  ensure(role !== "dealer", "Đại lý chỉ sử dụng Cổng đại lý.");
  const view = viewOf(base, delta),
    { all, db, codes } = view,
    day = localDay(now);
  if (all.settings) db.settings = inForce(all.settings, day);
  const before = c.id === "settings" ? db.settings : all[c.id],
    reason = c.reason?.trim() ?? "",
    a = c.action,
    data = { ...c.data };
  const printVersion = db.settings?.companyVersion ?? 1;
  if ((a === "send" || a === "confirm") && printVersion > 1 && before?.companyVersion !== printVersion)
    ensure(c.reviewedVersion === printVersion, "Hãy xem lại thông tin công ty trước khi phát hành.");
  ensure(
    !Object.hasOwn(Object.prototype, c.id) &&
      /^[\p{L}\d_~-]{1,60}$/u.test(c.id),
    "Mã không hợp lệ.",
  );
  const kind = before?.kind ?? data.kind;
  ensure(
    kind && (before || a === "save") && (!data.kind || kind === data.kind),
    "Không tìm thấy hồ sơ.",
  );
  if (specialist) {
    ensure(before && !c.data && !c.conversion && !c.quickSegment &&
      (actor === accountant
        ? kind === "order" && ["clearReceipt", "returnReceipt", "release", "holdRelease", "void"].includes(a)
        : (kind === "order" && ["ship", "dispatch"].includes(a)) ||
          (kind === "stockout" && ["issue", "prepare"].includes(a))),
      "Thao tác ngoài nhiệm vụ được giao.");
  }
  if (role === "director") {
    ensure(a !== "fromDeal" && !(["quote", "order", "stockout", "movement"].includes(kind) &&
      ["save", "version", "confirm", "submit", "send", "agree", "decline", "askRelease", "receive", "plan", "cancel", "request"].includes(a)),
      "Giám đốc chỉ xem và duyệt chứng từ kinh doanh.");
  }
  if (kind === "stockout" && (a === "issue" || a === "prepare"))
    ensure(actor === "warehouse", "Chỉ Kho được chuẩn bị và xuất hàng.");
  if (before && cancelPending(before))
    ensure(a === "approveCancel" || a === "rejectCancel", "Đơn đang chờ duyệt hủy.");
  const seller = role === "sale" && viewer ? teamSale(viewer, viewer.id) : undefined;
  const allowed = role === "sale" && viewer ? scope(all, role, viewer) : undefined;
  const canUse = (row: Row) => allowed ? Object.hasOwn(allowed, row.id) : visible(row, role, db);
  ensure(!before || (allowed ? canUse(before) : visible(before, role, all)), "Ngoài phạm vi phụ trách.");
  ensure(
    !before?.deleted || a === "restore" || a === "purge",
    "Hồ sơ đang ở Thùng rác. Hãy khôi phục trước.",
  );
  ensure(
    !before ||
      !historicalOrder(before, role) ||
      (confirmed(before) && (a === "plan" || a === "receive")),
    "Đơn đã bàn giao chỉ cho phép xem, lập lịch thu và ghi khoản thu.",
  );
  const leader = role !== "sale";
  // Anyone may record or take back an import of their own; what the import
  // writes already passed the checks of each single command.
  const batch = (a === "import" || a === "unimport") && c.id === "settings";
  ensure(
    batch || leader || (!shared.includes(kind) && kind !== "movement"),
    "Bạn chỉ có quyền xem.",
  );
  if (kind === "config")
    ensure(
      batch ||
        role === "director" ||
        // How leads are shared out and judged, and how soon a care request is
        // answered, is the sales manager's own work. One setting at a time.
        (role === "manager" &&
          (a === "save" || a === "relabel") &&
          managerKeys.includes(Object.keys(c.data ?? {}).join())),
      "Chỉ Giám đốc được đổi cấu hình.",
    );
  if (before?.kind === "deal" && before.rep && !leader && a === "assign")
    throw Error("Chỉ quản lý được giao lại.");
  if (before?.kind === "deal" && !before.rep)
    ensure(a === "assign", "Hãy nhận cơ hội trước.");
  const output: Changes = {
    rows: stage ? {} : { ...delta.rows },
    log: stage ? [] : [...delta.log],
    revision: delta.revision + 1,
  };
  const erased: string[] = [];
  function audit(id: string, action: string, old: Row | undefined, value: Row) {
    output.log.push({
      id,
      action,
      at: now,
      role: actor,
      reason: "",
      before: auditView(old),
      after: auditView(value),
    });
  }
  function put(row: RelatedRow) {
    const old = row.id === "settings" ? db.settings : all[row.id],
      value = relationalEntity.parse(row);
    if (
      a === "fromDeal" ||
      c.quickSegment ||
      value.source_deal_id ||
      value.previousDeal ||
      (value.kind === "deal" && a === "confirm")
    ) {
      audit(
        value.id,
        a === "fromDeal" && value.kind === "order"
          ? "ORDER_CONVERTED_FROM_DEAL"
          : c.quickSegment
            ? "CUSTOMER_QUICK_CREATED"
            : a,
        old,
        value,
      );
    } else
      output.log.push({
        at: now,
        role: actor,
        action: a,
        id: value.id,
        reason: reason || data.note || "",
        before: JSON.stringify(old ?? null),
        after: JSON.stringify(value),
      });
    if (value.kind === "deal" && old && old.step !== value.step)
      audit(value.id, "DEAL_STAGE_SYNCED", old, value);
    if (
      a === "fromDeal" ||
      c.quickSegment ||
      (["customer", "deal", "order", "quote", "contact", "activity"].includes(
        value.kind,
      ) &&
        (old?.status !== value.status ||
          old?.customer !== value.customer ||
          old?.deal !== value.deal ||
          old?.group !== value.group ||
          old?.source !== value.source ||
          old?.order !== value.order ||
          old?.quote !== value.quote ||
          old?.recognition !== value.recognition ||
          old?.contact !== value.contact ||
          JSON.stringify(old?.tags) !== JSON.stringify(value.tags) ||
          JSON.stringify(old?.lines?.map((l) => l.sku)) !==
            JSON.stringify(value.lines?.map((l) => l.sku))))
    ) {
      audit(value.id, "TAG_LINK_UPDATED", old, value);
    }
    all[row.id] = output.rows[row.id] = value;
    if (value.deleted) delete db[row.id];
    else db[row.id] = value;
    codes.add(row.id.toUpperCase());
  }
  // Own fields: only those Settings still lists, added to what is on file.
  if (data.extra && formKinds.some((k) => k === kind)) {
    const known = extrasOf(db.settings, kind).map((x) => x.key);
    ensure(
      Object.keys(data.extra).every((k) => known.includes(k)),
      "Trường tự thêm không còn dùng.",
    );
    data.extra = { ...before?.extra, ...data.extra };
    c = { ...c, data };
  }
  const r: RelatedRow = before
    ? structuredClone(before)
    : {
        kind,
        id: c.id,
        name: data.name || c.id,
        status: "",
        date: day,
        rep: "",
        active: true,
        creator: role,
      };
  const must = (...k: Row["kind"][]) =>
    ensure(k.includes(kind), "Thao tác không hợp lệ.");
  const requireReason = () => ensure(reason, "Cần nhập lý do.");
  const own = (id: string | undefined, k: Row["kind"]) => {
    const row = id ? db[id] : undefined;
    ensure(
      row?.kind === k && canUse(row),
      "Liên kết không hợp lệ hoặc ngoài phạm vi.",
    );
    return row;
  };
  const validRep = (rep: string) => kind === "customer" && viewer?.sales
    ? viewer.sales.some((s) => s.team === viewer.team && repFor(s) === rep)
    : reps.includes(rep);
  const handover = (rep: string) => {
    ensure(
      leader && validRep(rep),
      "Chỉ quản lý được bàn giao cho nhân viên hợp lệ.",
    );
    const { deals, tasks, quotes, drafts } = customerWork(db, r.id);
    // Contacts and the dealer's web records always follow the customer.
    for (const x of [
      ...attached(db, r.id),
      ...deals,
      ...tasks,
      ...quotes,
      ...drafts,
    ]) {
      if (x.rep !== rep) put({ ...x, rep, creditApproval: undefined });
    }
    r.rep = rep;
  };
  const availableLines = () => {
    ensure(!lockedSku(db, r.lines), "MEDIA_LOCK_OLD · Hàng hóa bị khóa.");
    const stopped = stoppedSku(db, r.lines);
    ensure(
      !stopped,
      "Mã " + stopped + " đã ngừng bán. Kiểm tra lại dòng hàng.",
    );
  };
  if (
    kind === "quote" &&
    before?.deal &&
    ["version", "agree", "submit", "send", "approve"].includes(a)
  ) {
    if (a === "version") {
      const existing = activeOrder(db, before);
      ensure(!existing, "Báo giá đã có đơn " + existing?.id + ".");
    }
    ensure(own(before.deal, "deal").status === "Đang mở", "Cơ hội đã đóng.");
  }
  if (a === "fromDeal") {
    must("deal");
    const form = readConversion(c.conversion),
      client = own(r.customer, "customer");
    ensure(stockRooms.includes(form.warehouse), "Chọn kho giao hàng hợp lệ.");
    const existing = list(db, "order").find(
      (o) => related(o).conversionKey === form.key,
    );
    if (existing) {
      ensure(
        visible(existing, role, db) &&
          (existing.deal === r.id || related(existing).previousDeal === r.id),
        "Mã yêu cầu đã được sử dụng.",
      );
      return delta;
    }
    ensure(
      client.active && !client.mergedInto && r.active && r.rep,
      "Kiểm tra khách hàng và người phụ trách.",
    );
    ensure(
      leader || (client.rep === reps[0] && r.rep === reps[0]),
      "Ngoài phạm vi phụ trách.",
    );
    const won = r.status === "Thắng";
    ensure(won || r.status === "Đang mở", "Cơ hội đã đóng.");
    const prior = list(db, "order").find(
      (o) => o.deal === r.id && o.status !== "Đã hủy",
    );
    ensure(
      !(prior || won) || form.additional,
      "Cơ hội đã có đơn. Cần chọn Tạo đơn bổ sung.",
    );
    ensure(
      !form.additional || !!prior || won,
      "Không có đơn gốc còn hiệu lực.",
    );
    const q = form.quote ? own(form.quote, "quote") : undefined;
    ensure(!(q && won), "Không sử dụng lại báo giá của cơ hội đã thắng.");
    const { lines, discount, bound } = prepareLines(db, r, day, q, form.lines);
    const deal: RelatedRow = won
      ? {
          id: nextCode(all, "deal"),
          kind: "deal",
          name: r.name + " · Bổ sung",
          customer: client.id,
          rep: client.rep,
          status: "Đang mở",
          active: true,
          step: 1,
          date: day,
          entered: day,
          previousDeal: r.id,
          creator: role,
          lines,
          amount: totals(lines, discount).amount,
        }
      : r;
    if (won) put(deal);
    const id = nextCode(all, "order");
    const order: RelatedRow = {
      kind: "order",
      id,
      name: client.name,
      rep: client.rep,
      customer: client.id,
      active: true,
      date: day,
      status: "Nháp",
      recognition: "Chưa đề nghị",
      creator: role,
      deal: deal.id,
      source_deal_id: deal.id,
      previousDeal: won ? r.id : undefined,
      supplementary: form.additional,
      conversionKey: form.key,
      brandSnapshot: brandsOf(db, lines),
      quote: bound ? q?.id : undefined,
      referenceQuote: bound ? undefined : q?.id,
      lines,
      discount,
      warehouse: form.warehouse,
      receiver: form.receiver,
      address: form.address,
      due: form.due,
      eta: form.eta,
      note: form.note,
      payments: [],
    };
    put(order);
    audit(deal.id, "ORDER_CONVERTED_FROM_DEAL", undefined, order);
    if (won) audit(r.id, "TAG_LINK_UPDATED", undefined, deal);
    let next = output;
    if (form.intent !== "draft" && !bound)
      next = execute(base, next, role, { id, action: "submit" }, now);
    if (form.advance) {
      ensure(
        deal.step === 6 || deal.step === 8,
        "Chỉ chuyển sang Chốt sale từ bước 6 hoặc Đơn đặt hàng từ bước 8.",
      );
      next = execute(
        base,
        next,
        role,
        { id: deal.id, action: "move", step: deal.step + 1 },
        now,
      );
    }
    if (form.intent === "confirm")
      next = execute(base, next, role, { id, action: "confirm" }, now);
    return next;
  }
  if (a === "import") {
    const run = data.imports?.[0];
    ensure(
      batch && run && data.imports!.length === 1,
      "Thao tác không hợp lệ.",
    );
    ensure(
      leader || ["customer", "contact", "lead"].includes(run.what),
      "Sale chỉ nhập khách, liên hệ, tiềm năng của mình.",
    );
    ensure(
      [...run.created, ...run.updated].every(
        (id) => db[id] && visible(db[id], role, db),
      ),
      "Lần nhập có hồ sơ không hợp lệ.",
    );
    r.imports = [{ ...run, by: role, at: now }, ...(r.imports ?? [])].slice(
      0,
      30,
    );
  } else if (a === "unimport") {
    ensure(batch, "Thao tác không hợp lệ.");
    const run = r.imports?.find((x) => x.id === c.rep);
    ensure(run && !run.undone, "Không tìm thấy lần nhập hoặc đã hoàn tác.");
    ensure(leader || run.by === role, "Chỉ hoàn tác lần nhập của mình.");
    ensure(
      Date.parse(now) - Date.parse(run.at) <= 7 * 864e5,
      "Chỉ hoàn tác trong 7 ngày.",
    );
    // The entry this run left behind splits its own changes from later ones.
    const end = delta.log.findLastIndex(
      (e) =>
        e.id === "settings" && e.action === "import" && e.reason === run.id,
    );
    ensure(end >= 0, "Thiếu nhật ký của lần nhập này.");
    const later = new Set(delta.log.slice(end + 1).map((e) => e.id)),
      own = new Set(run.created),
      used = new Set<string>();
    for (const x of Object.values(db))
      if (!own.has(x.id) && x.id !== "settings")
        for (const id of refsOf(x)) used.add(id);
    const kept: string[] = [];
    for (const id of run.created) {
      const x = db[id];
      if (!x) continue;
      if (run.what === "stock") {
        // A slip is never removed: its opposite is written instead.
        if (
          inventory(db)(x.sku!, x.warehouse).available - x.qty! >= 0 &&
          db[x.sku!]
        )
          put({
            ...x,
            id: nextCode(all, "movement"),
            name: "Phiếu đảo",
            qty: -x.qty!,
            date: day,
            creator: role,
            note: "Đảo phiếu " + id + " của lần nhập " + run.id,
          });
        else kept.push(id);
      } else if (later.has(id) || used.has(id)) kept.push(id);
      else put({ ...x, deleted: { at: day, by: role } });
    }
    for (const id of run.updated) {
      const old = later.has(id)
        ? undefined
        : // Audit lines after a save only carry codes, never the whole record.
          delta.log
            .slice(0, end)
            .findLast((e) => e.id === id && e.action === "save")?.before;
      if (old) put(relationalEntity.parse(JSON.parse(old)));
      else kept.push(id);
    }
    r.imports = r.imports!.map((x) =>
      x === run ? { ...x, undone: day, kept } : x,
    );
  } else if (a === "relabel") {
    // One word of a list becomes another on every record, closed ones too, so
    // that a report never shows the two side by side. Nothing else changes.
    const [key, from, to] = c.include ?? [],
      list = listKeys.find((k) => k === key);
    ensure(
      kind === "config" && list && from && to && from !== to && data.lists,
      "Thao tác không hợp lệ.",
    );
    ensure(
      !lockedWords[list]?.includes(from),
      '"' + from + '" được dùng trong tính toán nên không đổi tên.',
    );
    r.lists = data.lists;
    const { field } = listFields[list];
    for (const x of Object.values(all)) {
      if (x.gone || !carries(list, x) || !wordsOf(list, x).includes(from))
        continue;
      const old = Reflect.get(x, field) as string | string[],
        word = Array.isArray(old)
          ? [...new Set(old.map((v) => (v === from ? to : v)))]
          : to,
        value = relationalEntity.parse({ ...x, [field]: word });
      // Only the word is logged: the whole record twice for each of some
      // thousand customers would not fit in the browser.
      output.log.push({
        at: now,
        role: actor,
        action: a,
        id: x.id,
        reason: "",
        before: JSON.stringify({ [field]: old }),
        after: JSON.stringify({ [field]: word }),
      });
      all[x.id] = output.rows[x.id] = value;
      if (!value.deleted) db[x.id] = value;
    }
    const swap = (v: string) => (v === from ? to : v);
    if (r.scoring)
      r.scoring = {
        ...r.scoring,
        rules: r.scoring.rules.map((x) =>
          x.field === field && x.test === "is" && x.value === from
            ? { ...x, value: to }
            : x,
        ),
      };
    if (list === "city" && r.intake)
      r.intake = {
        ...r.intake,
        areas: Object.fromEntries(
          Object.entries(r.intake.areas).map(([who, where]) => [
            who,
            [...new Set(where.map(swap))],
          ]),
        ),
      };
    for (const k of formKinds) {
      const view = r.forms?.[k];
      if (
        view &&
        listFields[list].kinds.includes(k) &&
        view.set[field] === from
      )
        r.forms = {
          ...r.forms,
          [k]: { ...view, set: { ...view.set, [field]: to } },
        };
    }
    r.stamps = { ...r.stamps, lists: { by: role, at: now } };
  } else if (a === "trash") {
    const why = whyKept(db, r);
    ensure(!why, why);
    for (const x of followers(db, r))
      put({ ...x, deleted: { at: day, by: role, with: r.id } });
    r.deleted = { at: day, by: role };
  } else if (a === "restore") {
    ensure(r.deleted && !r.gone, "Hồ sơ không ở trong Thùng rác.");
    ensure(
      days(r.deleted.at, day) <= binDays,
      "Đã quá " + binDays + " ngày, không khôi phục được.",
    );
    const missing = refsOf(r).find((id) => !db[id]);
    ensure(!missing, "Hãy khôi phục " + missing + " trước.");
    const back = Object.values(all).filter(
      (x) => x.deleted?.with === r.id && !x.gone,
    );
    delete r.deleted;
    if (
      kind === "contact" &&
      list(db, "contact").some((x) => x.customer === r.customer && x.main)
    )
      r.main = false;
    put(r);
    for (const x of back) {
      const row = { ...x };
      delete row.deleted;
      put(row);
    }
    return output;
  } else if (a === "purge") {
    ensure(role === "director", "Chỉ Giám đốc được xóa vĩnh viễn.");
    ensure(r.deleted && !r.gone, "Hồ sơ không ở trong Thùng rác.");
    // Only the code stays, so that no other record is ever given it.
    const wipe = (x: Row): Row => ({
      kind: x.kind,
      id: x.id,
      name: "Đã xóa vĩnh viễn",
      date: x.date,
      rep: "",
      status: "",
      active: false,
      deleted: x.deleted,
      gone: true,
    });
    for (const x of Object.values(all))
      if (x.deleted?.with === r.id && !x.gone) {
        put(wipe(x));
        erased.push(x.id);
      }
    const bare = wipe(r);
    for (const key of Object.keys(r)) Reflect.deleteProperty(r, key);
    Object.assign(r, bare);
    erased.push(r.id);
  } else if (a === "placePin" || a === "removePin") {
    must("customer");
    ensure(!r.mergedInto, "Hãy mở hồ sơ khách hàng sau khi gộp.");
    if (a === "placePin") {
      ensure(data.customerPin && !r.customerPin, "Chọn điểm ghim cho hồ sơ chưa có vị trí.");
      r.customerPin = data.customerPin;
    } else {
      ensure(r.customerPin, "Khách hàng chưa có điểm ghim.");
      delete r.customerPin;
    }
  } else if (a === "mark") {
    r.tags = data.tags ?? r.tags;
    r.followers = data.followers ?? r.followers;
  } else if (a === "handoff") {
    must("customer", "deal");
    ensure(leader, "Chỉ quản lý được bàn giao.");
    requireReason();
    const rep = c.rep;
    ensure(rep && validRep(rep) && (rep !== r.rep || (kind === "customer" && viewer && !teamSale(viewer, r.assignedSaleId))), "Chọn người nhận khác.");
    if (kind === "customer") handover(rep);
    else {
      for (const x of handoffTargets(db, r, c.include ?? []))
        put({ ...x, rep });
      r.rep = rep;
    }
    r.reason = reason;
  } else if (webKinds.includes(kind) || webActions.includes(a)) {
    if (a === "save" && !before)
      ensure(!codes.has(c.id.toUpperCase()), "Mã đã tồn tại.");
    if (a === "save" && data.name) r.name = data.name;
    web({
      db,
      role,
      day,
      now,
      command: c,
      created: !before,
      row: r,
      put,
      own,
      next: (k) => nextCode(all, k),
      scrub: (ids) => erased.push(...ids),
    });
  } else if (afterKinds.includes(kind) || a === "merge" || a === "convert") {
    if (a === "save" && !before)
      ensure(!codes.has(c.id.toUpperCase()), "Mã đã tồn tại.");
    if (a === "convert" && before?.kind === "lead" && before.id.startsWith("MKT-V10-")) {
      const ticket = c.marketingTicket;
      ensure(ticket && "MKT-V10-" + ticket.id === before.id &&
        before.external === before.id && ticket.owner === before.rep &&
        (ticket.stage === 5 || ticket.stage === 6),
        "Chờ bổ sung hoặc nhận lại phiếu Marketing đúng người trước khi chuyển.");
    }
    if (c.marketingIntake)
      ensure(!before && a === "save" && kind === "lead" && c.id === data.external && /^MKT-V10-(TN|NK)-\d+$/.test(c.id), "Phiếu đã được tiếp nhận hoặc không hợp lệ.");
    if (a === "save" && kind === "lead" && !before && data.external?.startsWith("MKT-V10-")) {
      ensure(!before && data.external === c.id && role === "sale" && !viewer, "Phiếu đã được tiếp nhận hoặc không thuộc phạm vi.");
      const matches = findTwins(db,"customer",data,["phone","email"]);
      ensure(matches.length < 2 && matches.every(x => x.row.active && canUse(x.row) && !x.row.team && !x.row.assignedSaleId),
        "Cần quản lý đối chiếu thông tin liên hệ trước khi tiếp nhận.");
    }
    if (a === "save" && before?.kind === "lead" && before.id.startsWith("MKT-V10-")) {
      ensure(!data.external || data.external === before.external, "Không thể đổi mã bàn giao.");
      data.external = before.external;
      c = { ...c, data };
    }
    if (a === "save" && kind === "lead")
      refuseTwin(db, role, { ...r, ...data }, before);
    after({
      db,
      role,
      day,
      now,
      command: c,
      created: !before,
      row: r,
      put,
      own,
      ship: (order, index, qty) => shipLine(db, order, index, qty, day),
      next: (k) => nextCode(all, k),
    });
  } else if (a === "save") {
    ensure(!before || before.active, "Hãy mở lại theo dõi.");
    if (!before) ensure(!codes.has(c.id.toUpperCase()), "Mã đã tồn tại.");
    // Rules on money or approval may be set now to start on a later day.
    const dated = kind === "config" && !!c.date && c.date > day;
    if (dated) {
      const set = Object.keys(data);
      ensure(
        set.length && set.every(isDated),
        "Thiết lập này có hiệu lực ngay, không đặt ngày.",
      );
      relationalEntity.parse({ ...r, ...data });
      r.later = [
        ...(r.later ?? []).filter(
          (x) => x.from !== c.date || !set.some((k) => k in x.data),
        ),
        { from: c.date!, by: role, data },
      ];
    } else
      for (const key of keys[kind].split(" "))
        if (Object.hasOwn(data, key))
          Object.assign(r, { [key]: Reflect.get(data, key) });
    if (c.quickSegment) {
      ensure(
        kind === "customer" &&
          r.source === quickSource &&
          !delta.rows[c.id] &&
          segments.some((s) => s === c.quickSegment) &&
          r.group === priceGroup(c.quickSegment),
        "Kiểm tra phân khúc khách hàng.",
      );
      r.segment = c.quickSegment;
    } else if (kind === "customer" && before && r.group !== before.group)
      delete r.segment;
    if (kind === "order" && before && related(before).source_deal_id) {
      ensure(
        before.customer === r.customer && before.quote === r.quote,
        "Không thể đổi hồ sơ nguồn.",
      );
      r.approval = undefined;
      r.approved = undefined;
      r.sender = undefined;
      r.limits = undefined;
    }
    if (kind === "deal" && before && before.customer !== r.customer) {
      ensure(
        !list(db, "order").some((o) => o.deal === r.id) &&
          !list(db, "quote").some((q) => q.deal === r.id),
        "Cơ hội đã gắn chứng từ. Không thể đổi khách hàng.",
      );
    }
    if (kind === "config") {
      if (data.company && JSON.stringify(data.company) !== JSON.stringify(before?.company)) {
        if (data.company.bank !== (before?.company?.bank ?? "")) {
          const request = c.bankRequest;
          ensure(role === "director" && request?.proposedBy === "finance" &&
            request.fromVersion === printVersion && request.target === data.company.bank &&
            Number.isInteger(request.id) && request.id > 0 && /^Tài khoản mẫu [ABC]$/.test(request.target),
            "Cần phiếu tài khoản mẫu do Kế toán trình và Giám đốc duyệt.");
        }
        if (r.originalCompany === undefined) r.originalCompany = before?.company ?? null;
        r.companyVersion = printVersion + 1;
      }
      const t = r.limits!;
      ensure(
        t.director === null || t.director >= (t.manager ?? 0),
        "Ngưỡng Giám đốc phải từ mức QLKD trở lên.",
      );
      if (data.tiers) checkTiers(db, before, r);
      if (data.intake) checkIntake(r.intake!);
      const next = data.limits;
      ensure(
        !next || next.director === null || next.director >= (next.manager ?? 0),
        "Ngưỡng Giám đốc phải từ mức QLKD trở lên.",
      );
      if (data.later && !dated) {
        // From here a rule that has not started yet can only be called off.
        const known = (before?.later ?? []).map((x) => JSON.stringify(x));
        ensure(
          data.later.every((x) => known.includes(JSON.stringify(x))),
          "Chỉ hủy được luật chưa đến ngày.",
        );
        r.later = data.later;
      }
      for (const k of formKinds) {
        const view = data.forms?.[k],
          fields = data.extras?.[k];
        const wrong =
          (view && checkForm(k, view)) ??
          (data.extras && checkExtras(before?.extras?.[k] ?? [], fields ?? []));
        ensure(!wrong, wrong ?? "");
      }
      r.stamps = { ...r.stamps };
      for (const key of Object.keys(data))
        r.stamps[key] = { by: role, at: now };
      const staff = r.repGoals;
      if (staff)
        ensure(
          Object.keys(staff).length === reps.length &&
            reps.every((n) => staff[n]) &&
            r.goals?.every(
              (goal, i) =>
                goal === reps.reduce((all, n) => all + staff[n][i], 0),
            ),
          "Tổng mục tiêu nhân viên phải bằng mục tiêu công ty ở từng tháng.",
        );
    }
    if (kind === "customer" || kind === "contact")
      refuseTwin(db, role, r, before);
    if (kind === "customer" && r.places?.length) {
      const main = r.places.find((x) => x.main) ?? r.places[0];
      r.places = r.places.map((x) => ({ ...x, main: x === main }));
      // Orders, printouts and old copies read this one line.
      r.shipping = [main.address, main.ward, main.city]
        .filter(Boolean)
        .join(", ");
    }
    if (kind === "customer" && before && before.rep !== r.rep) {
      if (!viewer || r.rep || teamSale(viewer, before.assignedSaleId)) handover(r.rep);
    }
    if (kind === "customer" && r.parent && r.parent !== before?.parent) {
      own(r.parent, "customer");
      for (let id: string | undefined = r.parent, n = 0; id; n++) {
        ensure(id !== r.id && n < 10, "Công ty mẹ không được tạo vòng lặp.");
        id = db[id]?.parent;
      }
    }
    if (r.customer) {
      const client = own(r.customer, "customer");
      ensure(client.active, "Khách hàng đã ngừng theo dõi.");
      if (kind !== "deal" && kind !== "activity") r.rep = client.rep;
    }
    // Work on a lead comes before there is a customer.
    const lead =
      kind === "activity" && r.target ? own(r.target, "lead") : undefined;
    if (["quote", "order", "contact", "activity", "deal"].includes(kind))
      ensure(r.customer || lead, "Chọn khách hàng.");
    if (lead && !r.rep) r.rep = lead.rep;
    if (!leader && !shared.includes(kind))
      ensure(r.rep === (seller ? repFor(seller) : reps[0]), "Chỉ được thao tác cho chính mình.");
    if (r.deal)
      ensure(
        own(r.deal, "deal").customer === r.customer,
        "Sai khách hàng của cơ hội.",
      );
    if (["quote", "order", "deal"].includes(kind) && r.contact)
      ensure(
        own(r.contact, "contact").customer === r.customer,
        "Người liên hệ không thuộc khách này.",
      );
    if (kind === "quote" && r.deal)
      ensure(db[r.deal].status === "Đang mở", "Cơ hội đã đóng.");
    if (r.order)
      ensure(
        own(r.order, "order").customer === r.customer,
        "Sai khách hàng của đơn.",
      );
    if (kind === "activity") {
      if (!r.rep) r.rep = db[r.customer!].rep;
      r.status ||= "Cần làm";
      ensure(
        (!before || isOpenTask(before)) &&
          ["Cần làm", "Đang làm"].includes(r.status),
        "Việc đã hoàn thành hoặc đã hủy.",
      );
    }
    if (kind === "deal") {
      r.status ||= "Đang mở";
      ensure(r.status === "Đang mở", "Cơ hội đã đóng.");
      r.step ??= 1;
      r.entered ??= day;
    }
    if (kind === "contact") {
      if (r.birthday) {
        const match = /^(\d{1,2})\/(\d{1,2})$/.exec(r.birthday);
        ensure(
          match &&
            Number(match[2]) >= 1 &&
            Number(match[2]) <= 12 &&
            Number(match[1]) >= 1 &&
            Number(match[1]) <=
              new Date(Date.UTC(2024, Number(match[2]), 0)).getUTCDate(),
          "Sinh nhật cần ngày/tháng hợp lệ.",
        );
      }
      ensure(
        !before || before.customer === r.customer,
        "Không đổi đơn vị liên hệ.",
      );
      const others = list(db, "contact").filter(
        (v) => v.customer === r.customer && v.id !== r.id && v.active,
      );
      if (!others.length) r.main = true;
      if (r.main) {
        for (const x of others.filter((v) => v.main))
          put({ ...x, main: false });
      } else
        ensure(
          others.some((v) => v.main),
          "Phải có một liên hệ chính.",
        );
    }
    if (kind === "category") {
      const tree = { ...db, [r.id]: r };
      for (const item of list(tree, "category")) {
        let p = item;
        let depth = 1;
        while (p.parent) {
          ensure(
            tree[p.parent]?.kind === "category" && ++depth <= 3,
            "Cây tối đa 3 cấp, không tạo vòng lặp.",
          );
          p = tree[p.parent];
        }
      }
    }
    if (kind === "product") {
      ensure(
        r.nature && r.prices?.some((v) => v.from <= day),
        "Cần giá đang áp dụng. Đặt lịch sau khi đã có giá hiện tại.",
      );
      ensure(
        r.parent &&
          db[r.parent]?.kind === "category" &&
          r.unit &&
          r.prices?.length,
        "Thiếu loại, đơn vị hoặc giá.",
      );
      if (before)
        ensure(
          before.nature === r.nature,
          "Không đổi tính chất của mã đã tạo.",
        );
      if (r.nature === "Combo")
        ensure(
          r.parts?.length &&
            r.parts.every(
              (x) => db[x.sku]?.nature === "Hàng hóa" && db[x.sku].active,
            ) &&
            new Set(r.parts.map((x) => x.sku)).size === r.parts.length,
          "Chọn thành phần hàng hóa khác nhau.",
        );
      else r.parts = [];
    }
    if (kind === "policy") {
      ensure(
        r.from && r.until && r.from <= r.until,
        "Kiểm tra thời hạn áp dụng.",
      );
      if (r.parent) own(r.parent, "category");
      if (r.sku) own(r.sku, "product");
    }
    if (kind === "movement") {
      ensure(
        !before &&
          r.qty &&
          r.note &&
          // Stock still written at the showroom can only be moved out.
          (stockRooms.includes(r.warehouse ?? "") ||
            (!!r.to && warehouses.includes(r.warehouse ?? ""))) &&
          own(r.sku, "product").nature === "Hàng hóa",
        "Phiếu cần mã hàng, kho, số lượng và lý do.",
      );
      if (r.to)
        ensure(
          r.qty < 0 && stockRooms.includes(r.to) && r.to !== r.warehouse,
          "Kiểm tra kho chuyển.",
        );
      ensure(
        inventory(db)(r.sku!, r.warehouse).available + r.qty >= 0,
        "Tồn khả dụng không đủ.",
      );
    }
    if (kind === "order" && !r.quote && !isDirect(r))
      ensure(
        list(db, "order").some(
          (o) => o.customer === r.customer && confirmed(o),
        ),
        "Đơn trực tiếp chỉ dành cho khách mua lại.",
      );
    if (kind === "deal" && r.lines)
      for (const l of r.lines)
        ensure(
          db[l.sku]?.kind === "product" && db[l.sku].active,
          "Kiểm tra hàng trong cơ hội.",
        );
    if (kind === "order" && r.quote) {
      const q = own(r.quote, "quote");
      if (q.deal && before?.deal !== q.deal)
        ensure(
          !list(db, "order").some(
            (o) => o.deal === q.deal && o.status !== "Đã hủy",
          ),
          "Cơ hội đã có đơn. Mở cơ hội và chọn Tạo đơn bổ sung.",
        );
      if (q.deal && !related(r).supplementary)
        ensure(own(q.deal, "deal").status === "Đang mở", "Cơ hội đã đóng.");
      ensure(
        q.status === "Đồng ý" &&
          q.customer === r.customer &&
          latest(db, q) &&
          (!q.until || q.until >= day),
        "Cần đúng bản báo giá đã đồng ý, còn hiệu lực.",
      );
      const existing = activeOrder(db, q);
      ensure(
        !existing || existing.id === r.id,
        "Báo giá đã có đơn " + existing?.id + ".",
      );
      Object.assign(r, { lines: q.lines, discount: q.discount, deal: q.deal });
    }
    if (kind === "quote" || kind === "order") {
      ensure(
        !before || ["Nháp", "Trả lại"].includes(before.status),
        "Hồ sơ đã khóa. Hãy lập phiên bản mới.",
      );
      ensure(r.lines?.length, "Cần ít nhất một dòng hàng.");
      if (kind === "order") delete r.creditApproval;
      r.status = "Nháp";
      r.creator = before?.creator ?? role;
      if (kind === "quote") {
        r.series ??= r.id;
        r.version ??= 1;
        ensure(r.until && r.until >= day, "Báo giá đã hết hiệu lực.");
        const { quoteDays } = docsOf(db.settings);
        ensure(
          r.until <= plus(day, quoteDays) || r.until === before?.until,
          "Báo giá có hiệu lực tối đa " + quoteDays + " ngày.",
        );
      }
      if (!r.quote) {
        for (const l of r.lines)
          ensure(
            db[l.sku]?.kind === "product" &&
              !l.delivered &&
              ((!l.width && !l.height) ||
                (l.width > 0 && l.height > 0 && Number.isInteger(l.qty))),
            "Kiểm tra dòng hàng và kích thước.",
          );
        r.lines = reprice(db, r.lines, r.customer!, day);
      }
      availableLines();
      if (r.source_deal_id) r.brandSnapshot = brandsOf(db, r.lines);
      ensure(total(r) > 0, "Giá trị phải lớn hơn 0.");
    }
  } else if (a === "toggle") {
    must("customer", "product", "policy", "category", "contact");
    ensure(!r.mergedInto, "Hồ sơ đã gộp.");
    if (r.active) {
      requireReason();
      if (kind === "contact") ensure(!r.main, "Chọn người chính khác trước.");
      if (kind === "customer") {
        const work = customerWork(db, r.id);
        ensure(
          !work.debt && !work.pending.length,
          "Khách còn nợ hoặc có đơn chưa xong.",
        );
      }
      if (kind === "product" && pendingProductOrders(db, r.id).length) {
        ensure(
          leader && c.confirmStop,
          "Còn đơn chưa giao. Quản lý cần xác nhận ngừng bán mới.",
        );
      }
      if (kind === "category")
        ensure(
          !Object.values(db).some((x) => x.parent === r.id && x.active),
          "Nhóm còn dữ liệu.",
        );
    }
    r.active = !r.active;
    r.reason = reason;
  } else if (a === "assign") {
    must("deal", "customer");
    ensure(
      leader || (!r.rep && kind === "deal" && c.rep === reps[0]),
      "Không được giao lại.",
    );
    ensure(c.rep && validRep(c.rep), "Chọn nhân viên.");
    if (kind === "customer") handover(c.rep);
    else r.rep = c.rep;
  } else if (a === "submit") {
    must("quote", "order");
    ensure(r.status === "Nháp" && !r.quote, "Chỉ trình bản nháp.");
    if (isDirect(r)) availableLines();
    ensure(!r.until || r.until >= day, "Hết hiệu lực.");
    r.limits = db.settings.limits!;
    r.approval = approvals(totals(r.lines!, r.discount).rate, r.limits);
    r.approved = [];
    r.sender = role;
    r.status = r.approval.length ? "Chờ duyệt" : "Đã duyệt";
  } else if (a === "approve" || a === "reject") {
    must("quote", "order");
    ensure(
      r.status === "Chờ duyệt" &&
        r.approval?.[r.approved?.length ?? 0] === role,
      "Chưa đến lượt duyệt.",
    );
    ensure(
      role !== r.creator && role !== r.sender && !r.approved?.includes(role),
      "Không được tự duyệt. Cần người khác lập.",
    );
    if (a === "reject") {
      requireReason();
      r.status = "Trả lại";
      r.reason = reason;
    } else {
      r.approved = [...(r.approved ?? []), role];
      if (r.approved.length === r.approval.length) r.status = "Đã duyệt";
    }
  } else if (a === "version") {
    must("quote");
    if (!r.deal) {
      const linked = activeOrder(db, r);
      ensure(!linked, "Báo giá đã có đơn " + linked?.id + ".");
    }
    ensure(
      !list(db, "quote").some(
        (q) =>
          q.series === r.series &&
          (q.version ?? 1) > (r.version ?? 1) &&
          q.status !== "Từ chối",
      ),
      "Đã có phiên bản mới hơn.",
    );
    ensure(
      ["Đã duyệt", "Đã gửi", "Đồng ý", "Từ chối"].includes(r.status),
      "Chưa thể tạo phiên bản.",
    );
    const version =
      Math.max(
        ...list(db, "quote")
          .filter((q) => q.series === r.series)
          .map((q) => q.version ?? 1),
      ) + 1;
    Object.assign(r, {
      id: r.series + "~" + version,
      version,
      status: "Nháp",
      approved: [],
      approval: [],
      sender: undefined,
      creator: role,
      sent: undefined,
        company: undefined,
        companyVersion: undefined,
      response: undefined,
      reason: undefined,
      date: day,
      until: plus(day, docsOf(db.settings).quoteDays),
    });
  } else if (a === "send" || a === "agree" || a === "decline") {
    must("quote");
    ensure(
      (!r.until || r.until >= day) && latest(db, r),
      "Bản cũ hoặc hết hiệu lực.",
    );
    if (a === "send") {
      ensure(r.status === "Đã duyệt", "Cần duyệt trước khi gửi.");
      r.sent = day;
      r.status = "Đã gửi";
    } else {
      ensure(r.status === "Đã gửi", "Chưa gửi báo giá.");
      r.response = day;
      r.status = a === "agree" ? "Đồng ý" : "Từ chối";
    }
  } else if (a === "approveCredit") {
    must("order");
    ensure(
      ["Nháp", "Đã duyệt", "Chờ duyệt"].includes(r.status) || askingRelease(r) || recheckRelease(db, r, day),
      "Đơn đã đóng hoặc chưa sẵn sàng.",
    );
    ensure(
      role === creditReviewer(db, r, day) && role !== r.creator,
      "Không được tự duyệt hoặc duyệt sai cấp.",
    );
    requireReason();
    const { current, projected, limit, overdue, pending } = creditStatus(
      db,
      r,
      day,
    );
    ensure(limit !== undefined, "Cần Kế toán đặt hạn mức trước.");
    ensure(pending, "Không cần duyệt ngoại lệ hoặc đã duyệt.");
    if (recheckRelease(db, r, day))
      r.release = { state: "Chờ duyệt xuất", date: day, by: role };
    r.creditApproval = {
      orderTotal: total(r),
      by: role,
      at: now,
      reason,
      current,
      projected,
      limit,
      overdue,
    };
  } else if (a === "confirm") {
    must("order");
    availableLines();
    if (isDirect(r))
      ensure(
        r.status === "Đã duyệt" &&
          r.sender &&
          r.approval &&
          r.approved?.length === r.approval.length,
        "Đơn trực tiếp cần trình và hoàn tất duyệt riêng.",
      );
    ensure(
      r.status === "Đã duyệt" ||
        (r.status === "Nháp" &&
          (r.quote ||
            !approvals(totals(r.lines!, r.discount).rate, db.settings.limits!)
              .length)),
      "Cần duyệt chiết khấu trước.",
    );
    ensure(
      r.receiver &&
        r.address &&
        r.due &&
        stockRooms.includes(r.warehouse ?? ""),
      "Nhập người nhận, địa chỉ, hạn thu và kho.",
    );
    if (r.quote) {
      const q = own(r.quote, "quote");
      ensure(
        latest(db, q) &&
          q.status === "Đồng ý" &&
          (!q.until || q.until >= day) &&
          q.customer === r.customer &&
          q.deal === r.deal,
        "Báo giá không còn hiệu lực.",
      );
    }
    const credit = creditStatus(db, r, day);
    ensure(!credit.missingLimit, "Chưa có hạn mức bán chịu. Lưu nháp và đề nghị Kế toán đặt hạn mức.");
    r.status = "Đã xác nhận";
    r.reservation = output.revision;
    r.recognition = "Chưa đề nghị";
    r.date = day;
    r.holdUntil = holdEnd(db, r, day, day);
    const check = inventory({ ...db, [r.id]: r });
    const needed = new Set(r.lines!.flatMap(components).map((p) => p.sku));
    if ([...needed].some((s) => (check(s, r.warehouse).shortage ?? 0) > 0))
      ensure(r.eta && r.eta >= day, "Thiếu hàng. Nhập ngày dự kiến.");
    ensure(
      !credit.pending,
      "Vượt hạn mức hoặc nợ quá hạn. Cần duyệt ngoại lệ trước khi xác nhận.",
    );
    if (r.deal) {
      const d = own(r.deal, "deal");
      ensure(
        own(r.customer, "customer").active && d.customer === r.customer,
        "Kiểm tra khách hàng nguồn.",
      );
      if (isDirect(r))
        ensure(d.feedback?.trim(), "Cần ghi phản hồi của khách trên cơ hội.");
      // Both drafts predate closing. The first confirmation is the only win.
      if (
        d.status === "Thắng" &&
        d.step === 10 &&
        list(db, "order").some(
          (other) =>
            other.id !== r.id &&
            other.deal === d.id &&
            other.customer === r.customer &&
            confirmed(other) &&
            (r.supplementary || related(other).supplementary),
        )
      ) {
        put(r);
        return output;
      }
      if (
        c.step === 9 &&
        d.step === 8 &&
        d.status === "Đang mở" &&
        d.customer === r.customer
      ) {
        put({ ...d, step: 9, entered: day });
      }
      ensure(
        db[d.id].step === 9 &&
          d.status === "Đang mở" &&
          d.customer === r.customer,
        "Chuyển cơ hội sang bước 9 trước khi xác nhận.",
      );
      put({ ...d, step: 10, status: "Thắng", entered: day });
    }
  } else if (a === "cancel" && kind === "activity") {
    // A cancelled activity stays on record; a repeating one stops here.
    requireReason();
    ensure(isOpenTask(r), "Việc đã hoàn thành hoặc đã hủy.");
    r.status = "Đã hủy";
    r.reason = reason;
    r.handled = day;
  } else if (a === "cancel" || a === "approveCancel" || a === "rejectCancel") {
    must("order");
    if (a !== "approveCancel") requireReason();
    ensure(
      r.status !== "Đã hủy" &&
        !r.recorded &&
        !paid(r) &&
        !r.lines?.some((l) => l.delivered),
      "Đơn đã giao, đã thu, đã ghi hoặc đã hủy.",
    );
    ensure(!claimed(r), "Đơn có khoản thu đang chờ Kế toán.");
    ensure(!list(db, "stockout").some(x => x.order === r.id && ["Chờ xử lý", "Đã chuẩn bị"].includes(x.status)), "Cần thu hồi yêu cầu xuất kho trước khi hủy.");
    if (a === "cancel" && confirmed(r)) {
      ensure(role === "sale" || role === "manager", "Chỉ Kinh doanh được đề nghị hủy.");
      ensure(r.status === "Đã xác nhận", "Đã chuyển Kho. Kiểm tra giao hàng hoặc lập phiếu trả.");
      r.cancelRequest = { version: (r.cancelRequest?.version ?? 0) + 1,
        at: now, by: role, state: "Chờ duyệt", reason };
    } else {
      if (a !== "cancel") {
        ensure(r.cancelRequest && cancelTurn(r, role) &&
          (role === "manager" || role === "director"), "Không có yêu cầu hủy thuộc quyền duyệt.");
        r.cancelRequest = { ...r.cancelRequest, reviewedAt: now, reviewer: role,
          state: a === "approveCancel" ? "Đã duyệt" : "Trả lại", response: reason };
      }
      if (a !== "rejectCancel") {
        r.status = "Đã hủy";
        r.reason = r.cancelRequest?.reason ?? reason;
        r.release = undefined;
        if (
          r.deal &&
          confirmed(before!) &&
          !list(db, "order").some(
            (o) => o.id !== r.id && o.deal === r.deal && confirmed(o),
          )
        ) {
          const d = own(r.deal, "deal");
          if (d.status === "Thắng" && d.customer === r.customer)
            put({ ...d, status: "Đang mở", step: 8, entered: day, reason: r.reason });
        }
      }
    }
  } else if (a === "dispatch") {
    must("order");
    ensure(r.status === "Đã xác nhận", "Đơn chưa sẵn sàng bàn giao.");
    ensure(!recheckRelease(db, r, day), "Cần kiểm tra hạn mức và duyệt xuất lại.");
    ensure(released(r), "Cần Kế toán duyệt xuất kho trước khi giao.");
    ensure(actor === "warehouse", "Chỉ Kho được bàn giao.");
    r.status = "Đang giao";
  } else if (a === "askRelease") {
    must("order");
    ensure(
      confirmed(r) && r.status !== "Đã giao" && !askingRelease(r) && !released(r),
      "Đơn chưa xác nhận, đang chờ hoặc đã được duyệt xuất.",
    );
    ensure(canSell(role), "Kinh doanh đề nghị, Kế toán duyệt xuất kho.");
    r.release = { state: "Chờ duyệt xuất", by: role, date: day };
  } else if (a === "release" || a === "holdRelease") {
    must("order");
    ensure(actor === accountant, "Cần Kế toán duyệt xuất kho.");
    ensure(askingRelease(r), "Đơn không chờ duyệt xuất.");
    if (a === "holdRelease") {
      requireReason();
      r.release = { state: "Trả lại", by: actor, date: day, reason };
    } else {
      const credit = creditStatus(db, r, day);
      ensure(!credit.missingLimit, "Chưa có hạn mức bán chịu.");
      ensure(
        !credit.pending,
        "Vượt hạn mức hoặc nợ quá hạn. Cần duyệt ngoại lệ trước khi xuất kho.",
      );
      r.release = { state: "Đã duyệt xuất", by: actor, date: day };
    }
  } else if (a === "ship") {
    must("order");
    ensure(actor === "warehouse", "Chỉ Kho được giao sau khi Kế toán duyệt xuất.");
    shipLine(db, r, c.index ?? -1, c.qty, day);
  } else if (a === "plan") {
    must("order");
    ensure(
      confirmed(r) &&
        c.qty &&
        c.qty > 0 &&
        c.date &&
        Number.isSafeInteger(c.qty) && c.qty <= availableToPlan(r),
      "Số tiền lập lịch thu vượt phần còn nợ chưa có lịch.",
    );
    r.scheduleOffsets = [...(r.scheduleOffsets ?? []), {
      index: r.schedule?.length ?? 0, paidBefore: paid(r), returnedBefore: returned(r),
    }];
    r.schedule = [...(r.schedule ?? []), { date: c.date, amount: c.qty }];
  } else if (a === "receive") {
    must("order");
    ensure(confirmed(r) && canSell(role), "Kinh doanh chỉ báo thu trên đơn đã xác nhận.");
    ensure(
      c.qty && c.qty > 0 && c.qty <= debt(r) - claimed(r),
      "Số thu vượt số còn lại, tính cả khoản đang chờ Kế toán.",
    );
    ensure(
      !c.date || (c.date <= day && c.date >= r.date),
      "Ngày thu không hợp lệ.",
    );
    const date = c.date || day;
    ensure(reason, "Nhập chứng từ, ví dụ mã giao dịch hoặc số phiếu thu.");
    const proofTotal = receiptTotal(all, r, reason, c.qty, c.proofTotal);
    r.claims = [
        ...(r.claims ?? []),
        { date, amount: c.qty, by: role, proof: reason, proofTotal, state: "Chờ Kế toán" },
    ];
  } else if (a === "clearReceipt" || a === "returnReceipt") {
    must("order");
    const claim = r.claims?.[c.index ?? -1];
    ensure(actor === accountant, "Cần Kế toán xác nhận khoản thu.");
    ensure(claim?.state === "Chờ Kế toán", "Khoản thu đã được xử lý.");
    if (a === "returnReceipt") {
      requireReason();
      claim.state = "Trả lại";
      claim.reason = reason;
    } else {
      ensure(claim.amount <= debt(r), "Số thu vượt số còn lại.");
      ensure(confirmed(r), "Đơn chưa xác nhận.");
      const proofTotal = receiptTotal(all, r, claim.proof, claim.amount, claim.proofTotal ?? claim.amount, c.index);
      claim.state = "Đã xác nhận";
      r.payments = [
        ...(r.payments ?? []),
        { date: claim.date, amount: claim.amount, proof: claim.proof, proofTotal },
      ];
    }
  } else if (a === "void") {
    must("order");
    requireReason();
    const p = r.payments?.[c.index ?? -1];
    ensure(actor === accountant && p && !p.void, "Không được hủy khoản thu.");
    ensure(paid(r) >= p.amount, "Khoản thu này đã được hoàn cho khách.");
    p.void = reason;
  } else if (a === "request" || a === "record" || a === "return") {
    must("order");
    ensure(confirmed(r) && !r.recorded, "Đơn chưa xác nhận hoặc đã ghi.");
    ensure(
      a === "return" || r.status === "Đã giao",
      "Chỉ ghi doanh số khi đơn đã giao đủ.",
    );
    if (a === "request") {
      ensure(r.recognition !== "Đề nghị ghi", "Đang chờ.");
      r.requested = role;
      r.recognition = "Đề nghị ghi";
    } else {
      ensure(
        leader &&
          r.requested !== role &&
          r.creator !== role &&
          r.recognition === "Đề nghị ghi",
        "Cần quản lý khác người lập và đề nghị.",
      );
      if (a === "return") {
        requireReason();
        r.reason = reason;
        r.recognition = "Trả lại";
      } else {
        r.recognition = "Đã ghi";
        r.recorded = day;
      }
    }
  } else if (a === "move") {
    must("deal");
    const s = r.step!,
      next = c.step!;
    ensure(
      r.status === "Đang mở" && next !== s && next >= 1 && next <= 9,
      "Không chuyển được bước này.",
    );
    if (next < s) requireReason();
    else {
      if (next !== s + 1) {
        ensure(s === 7 && next === 9, "Không được nhảy bước.");
        requireReason();
      }
      const missing = missingToMove(db, r, (q) => latest(db, q));
      ensure(
        !missing.length,
        "Thiếu điều kiện chuyển bước: " + missing.join(", ") + ".",
      );
      if (next === 9)
        ensure(
          list(db, "order").some(
            (o) => o.deal === r.id && o.status !== "Đã hủy",
          ),
          "Cần tạo đơn trước.",
        );
    }
    r.step = next;
    r.entered = day;
    r.reason = reason;
  } else if (a === "lose" || a === "reopen") {
    must("deal");
    requireReason();
    ensure(
      a === "lose"
        ? r.status === "Đang mở" &&
            (reasons.includes(reason) ||
              listOf(db.settings?.lists, "lose").some((x) => x.name === reason))
        : r.status === "Thua",
      "Không thể đổi trạng thái.",
    );
    if (a === "lose") {
      ensure(
        !list(db, "order").some(
          (o) => o.deal === r.id && o.status !== "Đã hủy",
        ),
        "Hủy đơn còn hiệu lực trước khi đóng thua.",
      );
      for (const q of list(db, "quote").filter(
        (q) => q.deal === r.id && q.status !== "Từ chối",
      )) {
        put({
          ...q,
          status: "Từ chối",
          reason: "Cơ hội đã đóng",
          response: day,
        });
      }
    }
    r.status = a === "lose" ? "Thua" : "Đang mở";
    r.reason = reason;
    r.entered = day;
  } else if (a === "finish" || a === "reschedule") {
    must("activity");
    requireReason();
    ensure(isOpenTask(r), "Việc đã hoàn thành hoặc đã hủy.");
    if (a === "finish") {
      r.result = reason;
      r.status = "Hoàn thành";
      r.handled = day;
      if (r.repeat === "Tuần" || r.repeat === "Tháng") {
        const d = new Date(r.date);
        if (r.repeat === "Tuần") d.setUTCDate(d.getUTCDate() + 7);
        else {
          const n = d.getUTCDate();
          d.setUTCMonth(d.getUTCMonth() + 1, 1);
          const end = new Date(d);
          end.setUTCMonth(end.getUTCMonth() + 1, 0);
          d.setUTCDate(Math.min(n, end.getUTCDate()));
        }
        put({
          ...r,
          id: nextCode(all, "activity"),
          date: d.toISOString().slice(0, 10),
          result: undefined,
          handled: undefined,
          status: "Cần làm",
        });
      }
    } else {
      ensure(c.date, "Chọn ngày.");
      r.date = c.date;
      r.reason = reason;
    }
  } else throw Error("Lệnh không hợp lệ.");
  if ((a === "send" && r.kind === "quote") || (a === "confirm" && r.kind === "order")) {
    r.company = db.settings.company;
    r.companyVersion = printVersion;
  }
  put(r);
  // Persist a hold in the same revision as the change in exposure. Also
  // recheck at dispatch/issue for older saves and newly overdue instalments.
  if (kind === "customer" || kind === "order" || kind === "refund" || kind === "return") {
    const customer = kind === "customer" ? r.id : r.customer;
    if (customer) for (const o of list(db, "order")) {
      if (o.release?.state !== "Đã duyệt xuất" || !o.customer ||
          resolveCustomer(db, o.customer) !== resolveCustomer(db, customer) ||
          !recheckRelease(db, o, day)) continue;
      put({ ...o, release: {
        state: "Chờ duyệt xuất", by: o.creator ?? "sale", date: day,
        reason: "Công nợ thay đổi. Kiểm tra lại trước khi xuất.",
      } });
    }
  }
  if (stage) {
    // Chỉ nhập phần thay đổi khi toàn bộ lệnh đã thành công. Nếu lệnh lỗi,
    // viewOf đã bỏ bản xem tạm nên lần kế tiếp dựng lại từ dòng hợp lệ.
    Object.assign(delta.rows, output.rows);
    for (const event of output.log) delta.log.push(event);
    delta.revision = output.revision;
    views.set(delta, view);
    return delta;
  }
  views.set(output, view);
  // Erasing a person also clears what the change log kept about them.
  if (erased.length)
    output.log = output.log.map((e) =>
      erased.includes(e.id)
        ? { ...e, reason: "Đã xóa dữ liệu", before: "null", after: "null" }
        : e,
    );
  return output;
}
