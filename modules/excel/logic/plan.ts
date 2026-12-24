import { z } from "zod";
import {
  buyers,
  empty,
  list,
  stockRooms,
  tasks,
  type DB,
  type Row,
  type Role,
} from "../../../lib/crm/sales-model";
import { ensure, localDay, makeLine, plus, quoteDays, tariff, inventory } from "../../../lib/crm/sales-calc";
import { execute, nextCode, type Command } from "../../../lib/crm/sales-store";
import { related } from "../../../lib/crm/relations-model";
import { reps } from "../../../lib/crm/presentation";
import {
  command,
  monday,
  transition,
  type Actor,
  type Trip,
  type Command as RouteCommand,
} from "../../visits/logic/routes";
import { allow, kinds, names, headings, type Cells, type Field, type Source, type Input } from "./catalog";

export type Mode = "upsert" | "create" | "update";
type RecordLine = { kind: Source; origin: string; values: Cells; id: string };
type Unit = RecordLine & { parts: RecordLine[] };
type Review = {
  origin: string;
  kind: Source;
  id: string;
  title: string;
  detail: string;
  error?: string;
  status: "Thêm" | "Cập nhật" | "Giữ nguyên" | "Lỗi";
};
export type Batch = {
  review: Review[];
  commands: Command[];
  plans: { input: RouteCommand; code: string }[];
  count: number;
};
type Context = {
  db: DB;
  role: Role;
  now: string;
  actor: Actor;
  routes: Trip[];
  mode: Mode;
  activityType?: string;
};
const code = (s: string) => s.trim().toUpperCase();
export function dateValue(s: string) {
  const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  const day = match ? [match[3], match[2].padStart(2, "0"), match[1].padStart(2, "0")].join("-") : s;
  ensure(z.iso.date().safeParse(day).success, "Ngày không hợp lệ. Dùng ngày/tháng/năm.");
  return day;
}
function timeValue(s: string) {
  if (/^0\.\d+$/.test(s)) {
    const n = Math.round(Number(s) * 1440);
    s = Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  }
  s = s.padStart(5, "0");
  ensure(/^([01]\d|2[0-3]):[0-5]\d$/.test(s), "Giờ hẹn phải có dạng 09:30.");
  return s;
}
function number(s: string, label: string, integer = false) {
  const grouped = integer && /^-?\d{1,3}([. ,]\d{3})+$/.test(s);
  const clean = grouped ? s.replace(/[. ,]/g, "") : s.replace(",", ".");
  const n = Number(clean);
  ensure(
    /^-?\d+(\.\d+)?$/.test(clean) && Number.isFinite(n) && (!integer || Number.isSafeInteger(n)),
    label + " không hợp lệ.",
  );
  return n;
}
function units(inputs: Input[], role: Role) {
  const groups = new Map<string, Unit>();
  const selected = inputs.filter((i) => i.enabled);
  ensure(!!selected.length, "Chọn ít nhất một trang tính.");
  ensure(
    !selected.some((i) => i.kind === "route") || selected.every((i) => i.kind === "route"),
    "Nhập khách hàng trước, sau đó nhập riêng trang Đi tuyến. Kế hoạch có quy trình lưu và duyệt riêng.",
  );
  let count = 0;
  for (const { sheet, kind, map } of selected) {
    ensure(allow(role, kind), "Không có quyền nhập " + names[kind] + ".");
    ensure(map.includes("id"), sheet.name + " thiếu cột Mã.");
    ensure(new Set(map.filter(Boolean)).size === map.filter(Boolean).length, sheet.name + " có cột ghép trùng.");
    ensure(sheet.rows.length > 1, "Trang " + sheet.name + " không có dữ liệu.");
    for (const [i, row] of sheet.rows.entries()) {
      if (!i || !row.some((s) => s.trim())) continue;
      ensure(++count <= 2000, "Mỗi lần nhập tối đa 2.000 dòng.");
      const values: Cells = {};
      map.forEach((field, j) => {
        if (field && row[j]?.trim()) values[field] = row[j].trim();
      });
      const id = values.id ?? "",
        origin = sheet.name + " · " + (i + 1);
      const k = kind + "/" + (id ? code(id) : "#" + count);
      const line = { values, origin, kind, id };
      const unit = groups.get(k);
      if (unit) unit.parts.push(line);
      else groups.set(k, { ...line, parts: [line] });
    }
  }
  ensure(count > 0, "Không có dòng dữ liệu.");
  const items = Array.from(groups.values()).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  // Resolve parent records before their children, regardless of workbook order.
  const ordered: Unit[] = [],
    seen = new Set<Unit>();
  function visit(item: Unit) {
    if (seen.has(item)) return;
    seen.add(item);
    if ((item.kind === "customer" || item.kind === "category") && item.values.parent) {
      const above = groups.get(item.kind + "/" + code(item.values.parent));
      if (above) visit(above);
    }
    ordered.push(item);
  }
  items.forEach(visit);
  return { items: ordered, count };
}
function message(err: unknown) {
  return err instanceof Error && err.name !== "ZodError" ? err.message : "Giá trị hoặc định dạng không hợp lệ.";
}
export function plan(inputs: Input[], ctx: Context): Batch {
  const run = reviewRows(inputs, ctx);
  let step = run.next();
  while (!step.done) step = run.next();
  return step.value;
}
export async function checkWorkbook(inputs: Input[], ctx: Context): Promise<Batch> {
  const run = reviewRows(inputs, ctx);
  let step = run.next();
  while (!step.done) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    step = run.next();
  }
  return step.value;
}
function* reviewRows(inputs: Input[], ctx: Context): Generator<void, Batch> {
  const { items, count } = units(inputs, ctx.role);
  const result: Batch = { review: [], commands: [], plans: [], count };
  const day = localDay(ctx.now),
    db = { ...ctx.db },
    index = new Map(Object.values(db).map((r) => [code(r.id), r.id]));
  const ids = new Map<string, string>();
  const checks = ["taxId", "phone", "email"] as const;
  const fingerprint = (field: (typeof checks)[number], s: string) =>
    field + ":" + (field === "phone" ? s.replace(/\D/g, "").replace(/^84/, "0") : s.trim().toLowerCase());
  const owners = new Map<string, Set<string>>();
  function trackCustomer(c: Row, remove = false) {
    for (const field of checks)
      if (c[field]) {
        const key = fingerprint(field, c[field]);
        const found = owners.get(key) ?? new Set<string>();
        if (remove) found.delete(c.id);
        else found.add(c.id);
        owners.set(key, found);
      }
  }
  for (const customer of list(db, "customer")) trackCustomer(customer);
  const ref = (key: string | undefined, kind: Row["kind"]) => {
    const actual = key && (ids.get(code(key)) ?? index.get(code(key)));
    const row = actual ? db[actual] : undefined;
    ensure(
      row?.kind === kind && row.active && !row.mergedInto,
      "Không tìm thấy " +
        names[kind as Source] +
        " đang sử dụng trong phạm vi của bạn (" +
        (key || "thiếu mã") +
        ").",
    );
    return row;
  };
  let start = performance.now();
  for (const item of items) {
    if (performance.now() - start > 32) {
      yield;
      start = performance.now();
    }
    const { kind: k, id, values: v, parts, origin } = item;
    const report: Review = { origin, kind: k, id, title: v.name ?? id, detail: "", status: "Thêm" };
    result.review.push(report);
    try {
      ensure(
        /^[\p{L}\d_~-]{1,60}$/u.test(id) && !Object.hasOwn(Object.prototype, id),
        "Mã bắt buộc, tối đa 60 ký tự, không chứa dấu cách.",
      );
      ensure(Object.keys(v).length > 1, "Chưa có cột dữ liệu nào ngoài mã.");
      ensure(
        parts.length === 1 || ["route", "order", "deal", "quote"].includes(k),
        "Trùng mã trong tệp tại " + parts.map((p) => p.origin).join(", ") + ".",
      );
      for (const part of parts.slice(1)) {
        for (const [key, value] of Object.entries(part.values)) {
          if ((k === "route" ? ["customer", "date", "time", "site"] : ["sku", "qty"]).includes(key)) continue;
          ensure(value === v[key as Field], part.origin + " khác " + headings[key as Field] + " với dòng đầu.");
        }
      }
      const checkMode = (exists: boolean) => {
        ensure(!exists || ctx.mode !== "create", "Mã đã tồn tại. Chọn chế độ cập nhật.");
        ensure(exists || ctx.mode !== "update", "Chưa có hồ sơ để cập nhật.");
        if (exists) report.status = "Cập nhật";
      };
      if (k === "route") {
        const old = ctx.routes.find(
          (r) => r.owner === ctx.actor.id && (code(r.sheetCode ?? "") === code(id) || code(r.id) === code(id)),
        );
        checkMode(!!old);
        const points = parts.map(({ values: p, origin: at }, i) => {
          ensure(p.site && p.date && p.time, at + " thiếu ngày, giờ hoặc điểm ghé.");
          return {
            id: old?.stops[i]?.id ?? crypto.randomUUID(),
            site: p.site,
            customer: ref(p.customer, "customer").id,
            day: dateValue(p.date),
            time: timeValue(p.time),
          };
        });
        const input = command.parse({
          route: old?.id ?? crypto.randomUUID(),
          key: crypto.randomUUID(),
          version: old?.version ?? 0,
          op: { action: "plan", title: v.name ?? old?.title ?? id, week: monday(points[0].day), points },
        });
        const r = transition(old, input, ctx.actor, ctx.now, false);
        result.plans.push({ input, code: code(id) });
        report.id = r.id;
        report.title = r.title;
        report.detail =
          (old ? "Thay toàn bộ " + old.stops.length + " điểm bằng " : "") +
          points.length +
          " điểm · " +
          points.map((x) => x.customer + " " + x.day + " " + x.time + " " + x.site).join(", ") +
          " · Nháp";
        continue;
      }
      const conversionKey =
        "xlsx_" + code(id).replace(/[^A-Z0-9_-]/g, (s) => "_" + s.charCodeAt(0).toString(16) + "_");
      const converted =
        k === "order" ? list(db, "order").find((o) => related(o).conversionKey === conversionKey) : undefined;
      const actual = converted?.id ?? index.get(code(id)) ?? id;
      const old = db[actual];
      ensure(!old || old.kind === k, "Mã đang dùng cho loại hồ sơ khác.");
      ensure(!ids.has(code(id)), "Mã đã dùng trong trang khác.");
      checkMode(!!old);
      ensure(!old || (old.active && !old.mergedInto), "Hồ sơ đã ngừng theo dõi hoặc đã gộp.");
      if (old && ["quote", "order"].includes(k)) ensure(old.status === "Nháp", "Chỉ cập nhật chứng từ Nháp.");
      const data: Partial<Row> = { kind: k };
      if (v.name) data.name = v.name;
      if (!old && !v.name) ensure(["quote", "order", "movement"].includes(k), "Thiếu tên hồ sơ.");
      for (const field of [
        "phone",
        "email",
        "taxId",
        "source",
        "note",
        "address",
        "job",
        "org",
        "city",
        "unit",
        "brand",
        "receiver",
        "location",
      ] as const)
        if (v[field]) data[field] = v[field];
      for (const field of ["date", "due", "eta", "until", "from", "next"] as const)
        if (v[field]) data[field] = dateValue(v[field]);
      if (v.time) data.time = timeValue(v.time);
      for (const field of ["discount", "tax", "priority", "minQty", "amount"] as const)
        if (v[field]) data[field] = number(v[field], headings[field], field !== "discount" && field !== "tax");
      if (v.phone) ensure(/^\+?[\d ().-]{7,24}$/.test(v.phone), "Số điện thoại không hợp lệ.");
      if (v.group) {
        ensure(buyers.includes(v.group), "Chọn nhóm " + buyers.join(", ") + ".");
        data.group = v.group;
      }
      if (v.warehouse) {
        ensure(stockRooms.includes(v.warehouse), "Kho phải là " + stockRooms.join(" hoặc ") + ".");
        data.warehouse = v.warehouse;
      }
      if (v.parent) data.parent = ref(v.parent, "category").id;
      let customer: Row | undefined;
      if (["deal", "quote", "order", "contact", "activity"].includes(k)) {
        customer = ref(v.customer ?? old?.customer, "customer");
        data.customer = customer.id;
        ensure(!old || old.customer === customer.id, "Không được chuyển hồ sơ sang khách hàng khác bằng tệp.");
        for (const field of ["deal", "quote", "contact", "order"] as const) {
          const raw = v[field] ?? old?.[field];
          if (!raw) continue;
          const linked = ref(raw, field);
          ensure(linked.customer === customer.id, headings[field] + " thuộc khách hàng khác.");
          if (v[field]) {
            ensure(!old?.[field] || linked.id === old[field], "Không đổi liên kết nguồn bằng tệp.");
            data[field] = linked.id;
          }
        }
      }
      if (["customer", "lead", "deal", "activity"].includes(k)) {
        const rep = v.rep ?? old?.rep ?? customer?.rep ?? reps[0];
        ensure(
          reps.includes(rep) && (ctx.role !== "sale" || rep === reps[0]),
          "Người phụ trách không hợp lệ hoặc ngoài phạm vi.",
        );
        ensure(!old || old.rep === rep, "Dùng thao tác bàn giao để đổi người phụ trách.");
        data.rep = rep;
      }
      if (k === "customer") {
        if (!old) data.group ??= buyers[0];
        for (const field of checks)
          if (v[field]) {
            const matched = owners.get(fingerprint(field, v[field]));
            ensure(
              !matched || (matched.size === 1 && matched.has(actual)),
              headings[field] + " trùng khách hàng khác. Kiểm tra mã trước khi nhập.",
            );
          }
      }
      if (k === "lead")
        ensure(data.phone || old?.phone || data.email || old?.email, "Tiềm năng cần điện thoại hoặc email.");
      if (k === "product") {
        if (!old) {
          data.nature = "Hàng hóa";
          ensure(v.unit && v.parent && v.price, "Hàng mới cần loại hàng, đơn vị tính và giá bán.");
        }
        if (v.price) {
          const price = number(v.price, "Giá bán", true);
          ensure(price > 0, "Giá bán phải lớn hơn 0.");
          const current = old ? tariff(old, day) : undefined;
          if (current?.price !== price)
            data.prices = [...(old?.prices ?? []).filter((x) => x.from !== day), { ...current, from: day, price }];
        }
      }
      if (k === "policy") {
        if (v.sku) data.sku = ref(v.sku, "product").id;
        ensure(
          (v.sku || old?.sku || data.parent || old?.parent) && (v.discount || old?.discount !== undefined),
          "Cần mã hàng hoặc mã loại hàng và chiết khấu.",
        );
      }
      if (k === "movement") {
        data.sku = ref(v.sku, "product").id;
        data.qty = number(v.qty ?? "", "Số lượng", true);
        ensure(data.qty && data.note && data.warehouse, "Cần kho, số lượng tăng/giảm khác 0 và lý do.");
        if (old) {
          ensure(
            old.sku === data.sku &&
              old.warehouse === data.warehouse &&
              old.qty === data.qty &&
              old.note === data.note &&
              !old.to,
            "Không ghi đè phiếu kho. Dùng mã phiếu điều chỉnh mới.",
          );
          report.id = actual;
          report.status = "Giữ nguyên";
          report.detail = "Phiếu đã ghi nhận. Không cộng tồn lần nữa.";
          ids.set(code(id), actual);
          continue;
        }
        const prior = inventory(db)(data.sku, data.warehouse).available;
        report.detail = "Khả dụng " + prior + " → " + (prior + data.qty);
      }
      if (k === "activity") {
        const type = v.type ?? old?.group ?? ctx.activityType ?? "Nhiệm vụ";
        ensure(
          tasks.includes(type) && type !== "Đi tuyến",
          "Chọn Nhiệm vụ, Lịch hẹn hoặc Cuộc gọi. Kế hoạch đi tuyến có mẫu riêng.",
        );
        ensure(data.date || old?.date, "Thiếu ngày thực hiện.");
        data.group = type;
      }
      if (k === "quote" && !old) data.until ??= plus(day, quoteDays);
      if (["deal", "quote", "order"].includes(k) && parts.some((x) => x.values.sku || x.values.qty)) {
        ensure(!v.quote && !old?.quote, "Đơn từ báo giá dùng dòng hàng đã đồng ý. Bỏ cột mã hàng và số lượng.");
        const seen = new Set<string>();
        data.lines = parts.map(({ values: p, origin: at }) => {
          const product = ref(p.sku, "product");
          ensure(!seen.has(product.id), at + " trùng mã hàng trong cùng chứng từ.");
          seen.add(product.id);
          return makeLine(product, number(p.qty ?? "", "Số lượng"), day);
        });
      } else ensure(parts.length === 1, "Trùng mã chứng từ chưa có dòng hàng.");
      let cmd: Command = { action: "save", id: actual, data, reason: "Nhập Excel · " + id };
      if (k === "order" && data.deal && !data.quote && !old) {
        ensure(data.warehouse && data.lines?.length, "Đơn từ cơ hội cần kho và dòng hàng.");
        ensure(
          /^[a-zA-Z0-9_-]{3,60}$/.test(id),
          "Mã nhập đơn từ cơ hội cần 3–60 chữ Latin không dấu, số, gạch ngang hoặc gạch dưới.",
        );
        const generated = nextCode(db, "order");
        cmd = {
          action: "fromDeal",
          id: data.deal,
          conversion: {
            key: conversionKey,
            additional: false,
            advance: false,
            intent: "draft",
            lines: data.lines.map(({ sku, qty, vat }) => ({ sku, qty, vat })),
            address: data.address ?? "",
            receiver: data.receiver ?? "",
            warehouse: data.warehouse,
            due: data.due,
            eta: data.eta,
            note: data.note ?? "",
          },
        };
        report.id = generated;
      } else {
        report.id = actual;
        if (k === "order" && v.deal)
          ensure(
            old?.deal === data.deal || ref(data.quote ?? old?.quote, "quote").deal === data.deal,
            "Đối chiếu lại cơ hội gốc.",
          );
        if (k === "order" && v.quote && old) ensure(old.quote === data.quote, "Không thay nguồn của đơn nháp.");
      }
      const commands = [cmd];
      let next = execute(db, empty(), ctx.role, cmd, ctx.now);
      if (cmd.action === "fromDeal" && data.name && next.rows[report.id]?.name !== data.name) {
        const rename: Command = {
          action: "save",
          id: report.id,
          data: { kind: "order", name: data.name },
          reason: "Nhập tên đơn từ Excel",
        };
        next = execute(db, next, ctx.role, rename, ctx.now);
        commands.push(rename);
      }
      const value = next.rows[report.id];
      ensure(value?.kind === k, "Không thể xác nhận hồ sơ đích.");
      report.title = value.name;
      const changes = Object.keys(data).filter(
        (f) => f !== "kind" && JSON.stringify(old?.[f as keyof Row]) !== JSON.stringify(value[f as keyof Row]),
      );
      const summary = (row: Row, field: string) => {
        const raw =
          field === "prices"
            ? tariff(row, day)?.price
            : field === "lines"
              ? row.lines?.map((l) => l.sku + " × " + l.qty).join(", ")
              : row[field as keyof Row];
        if (typeof raw === "number" && (field === "amount" || field === "prices"))
          return raw.toLocaleString("vi-VN") + " đ";
        if (typeof raw === "string" && /^\d{4}-\d\d-\d\d$/.test(raw)) return raw.split("-").reverse().join("/");
        return String(raw ?? "");
      };
      if (old && !changes.length) {
        report.status = "Giữ nguyên";
        report.detail = "Không có dữ liệu mới.";
      } else {
        report.detail ||= changes
          .map(
            (f) =>
              (f === "lines"
                ? "Hàng"
                : f === "nature"
                  ? "Tính chất"
                  : f === "prices"
                    ? "Giá bán"
                    : (headings[f as Field] ?? f)) +
              " " +
              (old ? (summary(old, f) || "—") + " → " : "") +
              (summary(value, f) || "—"),
          )
          .join(" · ");
        if (k === "quote" || k === "order") report.detail += " · Nháp";
        result.commands.push(...commands);
        if (k === "customer") {
          if (old) trackCustomer(old, true);
          trackCustomer(value);
        }
        Object.assign(db, next.rows);
        for (const key of Object.keys(next.rows)) index.set(code(key), key);
      }
      ids.set(code(id), report.id);
    } catch (err) {
      report.status = "Lỗi";
      report.error = message(err);
    }
  }
  if (result.review.some((row) => row.error)) {
    result.commands = [];
    result.plans = [];
  }
  return result;
}
