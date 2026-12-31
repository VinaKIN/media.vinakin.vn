import test from "node:test";
import assert from "node:assert/strict";
import { tags } from "../config/crm-tags.config";
import { seedAll } from "../lib/crm/sales-seed-web";
import { demoNow } from "../lib/group/demo";
import { empty, type DB } from "../lib/crm/sales-model";
import { inventory, localDay } from "../lib/crm/sales-calc";
import { execute } from "../lib/crm/sales-store";
import { crmRelationsIndex } from "../lib/crm/relations";
import { transition } from "../modules/visits/logic/routes";
import {
  allow,
  columns,
  example,
  guess,
  kinds,
  names,
  prepare,
  sheetKind,
  targets,
  type Source,
} from "../modules/excel/logic/catalog";
import { plan, checkWorkbook, dateValue, type Batch } from "../modules/excel/logic/plan";
import { dayFromSerial, parseText, readSheets, writeXlsx } from "../shared/data/logic/sheet";

const now = demoNow,
  day = localDay(now);
const ctx = {
  db: seedAll(now),
  role: "manager" as const,
  now,
  actor: { id: "QLKD", leader: true },
  routes: [],
  mode: "upsert" as const,
};
const file = (k: Source, rows: string[][]) => prepare({ name: names[k], rows }, k);
const sample = (k: Source) => prepare(example(k, day), k);
const workbook = () =>
  kinds
    .filter((k) => k !== "route")
    .map(sample)
    .reverse();
function apply(batch: Batch, base: DB = ctx.db) {
  assert.deepEqual(
    batch.review.filter((x) => x.error),
    [],
  );
  const delta = batch.commands.reduce((prev, c) => execute(base, prev, ctx.role, c, now), empty());
  return { ...base, ...delta.rows };
}
test("Giám đốc không nhập chứng từ qua tệp", () => {
  for (const kind of ["quote", "order", "movement"] as const)
    assert.throws(() => plan([sample(kind)], { ...ctx, role: "director" }), /quyền/);
});
const linked = apply(plan(workbook(), ctx));
const known = { ...ctx, db: linked };

test("34 thẻ có nguồn nhập hợp lệ, từng mẫu đọc lại đúng cột", async () => {
  assert.equal(tags.length, 34);
  assert.deepEqual(Object.keys(targets).sort(), tags.map((t) => t.slug).sort());
  for (const t of tags) assert.ok(kinds.includes(targets[t.slug]));
  const sheets = kinds.map((k) => example(k, day));
  const contents = await readSheets("kiem-tra.xlsx", writeXlsx(sheets).buffer);
  // Excel omits trailing empty cells. Compare each field by its header position.
  assert.deepEqual(
    contents.map((s) => ({ ...s, rows: s.rows.map((row) => s.rows[0].map((_, i) => row[i] ?? "")) })),
    sheets,
  );
  for (const sheet of contents) {
    const k = sheetKind(sheet.name)!;
    assert.deepEqual(guess(k, sheet.rows[0]), columns[k]);
  }
  assert.deepEqual(guess("customer", ["Mã KH", "Tên khách hàng", "SĐT", "MST", "Khác"]), [
    "id",
    "name",
    "phone",
    "taxId",
    "",
  ]);
  assert.deepEqual(parseText('Mã;Tên;SĐT\n001;"Hàng; thử";0900000000')[1], ["001", "Hàng; thử", "0900000000"]);
  assert.equal(dayFromSerial(1462, false), dayFromSerial(0, true));
  assert.equal(dateValue("2/1/2026"), "2026-01-02");
  assert.throws(() => dateValue("31/02/2026"));
  await assert.rejects(readSheets("cu.xls", new ArrayBuffer(0)), /xlsx/);
});

test("Đọc ngược thứ tự trang tính, các thẻ dùng chung hồ sơ và chỉ ghi nháp", async () => {
  const batch = await checkWorkbook(workbook(), ctx);
  assert.equal(batch.review.length, 11);
  const db = apply(batch);
  const id = batch.review.find((x) => x.kind === "order")!.id;
  assert.equal(db[id].status, "Nháp");
  assert.equal(db[id].name, "Đơn hàng mẫu");
  assert.equal(db["TEST-quote"].status, "Nháp");
  assert.equal(db["TEST-activity"].contact, "TEST-contact");
  assert.equal(db["TEST-product"].parent, "TEST-category");
  assert.equal(db["TEST-policy"].sku, "TEST-product");
  assert.equal(inventory(db)("TEST-product", "Hà Nội").available, 20);
  const index = crmRelationsIndex(db, day);
  assert.ok(index.get("TEST-deal")?.linked_order_ids.includes(id));
  for (const key of [id, "TEST-deal", "TEST-quote", "TEST-contact", "TEST-activity"])
    assert.ok(index.get("TEST-customer")?.ids.includes(key));
  const repeat = plan(workbook(), { ...ctx, db });
  assert.equal(repeat.commands.length, 0);
  assert.ok(repeat.review.every((x) => x.status === "Giữ nguyên"));
  assert.equal(ctx.db["TEST-customer"], undefined);
});
test("Mã đơn do CRM cấp vẫn nối được từ mã Excel trên trang công việc", () => {
  const records = workbook();
  const activity = records.find((x) => x.kind === "activity")!;
  activity.sheet.rows[1][activity.map.indexOf("order")] = "TEST-ORDER";
  const batch = plan(records, ctx);
  assert.equal(apply(batch)["TEST-activity"].order, batch.review.find((x) => x.kind === "order")!.id);
});
test("Cập nhật theo mã, ô trống giữ nguyên, không tự chuyển khách hay chuyển phụ trách", () => {
  const header = ["Mã", "Tên", "SĐT"];
  const update = file("customer", [header, ["test-customer", "Tên mới", ""]]);
  const db = apply(plan([update], { ...known, mode: "update" }), linked);
  assert.equal(db["TEST-customer"].name, "Tên mới");
  assert.equal(db["TEST-customer"].phone, linked["TEST-customer"].phone);
  assert.ok(plan([update], { ...known, mode: "create" }).review[0].error);
  assert.ok(plan([update], { ...ctx, mode: "update" }).review[0].error);
  const h = ["Mã", "Tên", "Mã khách hàng", "Mã liên hệ", "Ngày"];
  const second = file("customer", [header, ["SECOND-C", "Khách khác", ""]]);
  const wrong = file("activity", [h, ["ACT-2", "Gặp", "SECOND-C", "TEST-contact", day]]);
  const batch = plan([second, wrong], known);
  assert.match(batch.review[1].error!, /khách hàng khác/);
  assert.equal(batch.commands.length, 0);
  assert.equal(linked["SECOND-C"], undefined);
});
test("Chặn mã trùng, điện thoại trùng, đổi phiếu, đổi đơn đã duyệt và vượt giới hạn", () => {
  const header = ["Mã", "Tên", "SĐT"];
  const dup = file("customer", [header, ["NEW", "Khách mới", ""], ["new", "Trùng", ""]]);
  assert.match(plan([dup], known).review[0].error!, /Trùng mã/);
  const collision = file("customer", [header, ["XX", "Khách mới", "+84900000038"]]);
  assert.match(plan([collision], known).review[0].error!, /trùng/);
  const movement = sample("movement");
  movement.sheet.rows[1][movement.map.indexOf("qty")] = "99";
  assert.match(plan([movement], known).review[0].error!, /phiếu kho/);
  const order = Object.values(linked).find((r) => r.kind === "order" && r.deal === "TEST-deal")!;
  const locked = { ...linked, [order.id]: { ...order, status: "Đã xác nhận" } };
  assert.match(plan([sample("order")], { ...known, db: locked }).review[0].error!, /Nháp/);
  assert.throws(
    () => plan([file("customer", [header, ...Array.from({ length: 2001 }, (_, i) => [String(i), "Mẫu"])])], ctx),
    /2.000/,
  );
});
test("Một chứng từ nhiều mã hàng, cùng mã hàng hoặc khác thông tin chung thì chặn", () => {
  const product = sample("product");
  product.sheet.rows[1][0] = "SP-02";
  const header = ["Mã", "Tên", "Mã khách hàng", "Mã hàng", "Số lượng"];
  const lines = [
    header,
    ["BG-TEST", "Giá thử", "TEST-customer", "TEST-product", "1"],
    ["BG-TEST", "", "", "SP-02", "3"],
  ];
  const rows = file("quote", lines);
  assert.equal(apply(plan([rows, product], known), linked)["BG-TEST"].lines?.length, 2);
  lines[2][3] = "TEST-product";
  assert.match(plan([rows], known).review[0].error!, /trùng mã hàng/);
  lines[2][1] = "Tên khác";
  assert.match(plan([rows], known).review[0].error!, /khác Tên/);
});
test("Không ghi kho hay nhập chứng từ với vai trò Sale hoặc Đại lý", () => {
  for (const k of kinds) assert.equal(allow("dealer", k), false);
  assert.throws(() => plan([sample("order")], { ...known, role: "sale" }), /quyền/);
  assert.throws(() => plan([sample("movement")], { ...known, role: "sale" }), /quyền/);
  const record = file("customer", [
    ["Mã", "Tên", "Phụ trách"],
    ["CUS001", "Khách", "Không hợp lệ"],
  ]);
  assert.match(plan([record], { ...known, role: "sale" }).review[0].error!, /phạm vi/);
  assert.equal(
    plan([sample("customer"), sample("contact"), sample("lead")], { ...ctx, role: "sale" }).commands.length,
    3,
  );
});
test("Tuyến nhập riêng, nối mã khách, giữ người lập, không tự duyệt hoặc tạo bằng chứng", () => {
  const route = sample("route");
  assert.throws(() => plan([route, sample("customer")], known), /nhập riêng/);
  assert.ok(plan([route], ctx).review[0].error);
  const { input, code } = plan([route], known).plans[0];
  const trip = transition(undefined, input, ctx.actor, now, false);
  assert.equal(trip.owner, ctx.actor.id);
  assert.equal(trip.status, "Nháp");
  assert.equal(trip.stops[0].customer, "TEST-customer");
  assert.deepEqual(trip.stops[0].events, []);
  trip.sheetCode = code;
  const edit = plan([route], { ...known, routes: [trip], mode: "update" });
  assert.equal(edit.plans[0].input.route, trip.id);
  assert.equal(edit.plans[0].input.version, trip.version);
  assert.equal(plan([route], { ...known, routes: [{ ...trip, status: "Đã duyệt" }] }).plans.length, 0);
  assert.equal(
    plan([route], { ...known, routes: [trip], actor: { id: "Sale", leader: false }, mode: "update" }).plans.length,
    0,
  );
});
