import assert from "node:assert/strict";
import test from "node:test";
import {
  dayFromSerial,
  parseText,
  readSheets,
  readXlsx,
  writeXlsx,
} from "../shared/data/logic/sheet";
import {
  columns,
  dateOf,
  guess,
  importKinds,
  numberOf,
  phoneKey,
  plan,
  recordRun,
  rehearse,
  tally,
  template,
  type ImportKind,
  type ImportOptions,
} from "../shared/data/logic/import-plan";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import { empty, list, type Changes, type Role } from "../lib/crm/sales-model";
import { execute } from "../lib/crm/sales-store";
import { debt, inventory, localDay, sum } from "../lib/crm/sales-calc";
const base = seedAll(demoNow),
  today = localDay(demoNow);
const options: ImportOptions = {
  mode: "both",
  match: "phone",
  clear: false,
  loose: false,
  rep: "Hoàng Anh",
};
function run(
  kind: ImportKind,
  head: string[],
  rows: string[][],
  o: Partial<ImportOptions> = {},
  role: Role = "director",
  delta: Changes = empty(),
) {
  const db = { ...base, ...delta.rows };
  const items = rehearse(
    base,
    delta,
    role,
    plan({
      db,
      role,
      kind,
      rows,
      map: guess(kind, head),
      options: { ...options, ...o },
      today,
    }),
    demoNow,
  );
  const save = () => {
    const done = items
      .flatMap((x) => x.command ?? [])
      .reduce((d, c) => execute(base, d, role, c, demoNow), delta);
    return execute(
      base,
      done,
      role,
      recordRun("NH-1", kind, "tep.xlsx", items, "director", demoNow),
      demoNow,
    );
  };
  return { items, save, count: tally(items) };
}
test("xlsx: ghi rồi đọc lại giữ số 0 đầu, dấu tiếng Việt và ký tự đặc biệt", async () => {
  const rows = [
    ["Mã", "Tên"],
    ["00123", 'Cửa <trượt> & "vách"'],
    ["", "=1+1"],
  ];
  const back = await readXlsx(writeXlsx([{ name: "Dữ liệu", rows }]).buffer);
  assert.equal(back[0].name, "Dữ liệu");
  assert.deepEqual(back[0].rows, rows);
});
test("ngày kiểu số của Excel, cả hệ 1900 và 1904", () => {
  assert.equal(dayFromSerial(46380, false), "2026-12-24");
  assert.equal(dayFromSerial(46380 - 1462, true), "2026-12-24");
  assert.equal(dayFromSerial(1, false), "1900-01-01");
  assert.equal(dayFromSerial(61, false), "1900-03-01");
});
test("csv: dấu phẩy, chấm phẩy, tab, ô nhiều dòng", () => {
  assert.deepEqual(parseText('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n'), [
    ["a", "b"],
    ['x, "y"', "1\n2"],
  ]);
  assert.deepEqual(parseText("a;b\n1,5;2"), [
    ["a", "b"],
    ["1,5", "2"],
  ]);
  assert.throws(() => parseText('a,"b'));
});
test("từ chối tệp .xls, tệp lạ và tệp hỏng", async () => {
  const data = new TextEncoder().encode("x").buffer;
  await assert.rejects(readSheets("a.xls", data), /xlsx/);
  await assert.rejects(readSheets("a.pdf", data), /Chỉ nhận/);
  await assert.rejects(readSheets("a.xlsx", data), /hỏng/);
});
test("số, ngày, điện thoại", () => {
  assert.equal(numberOf("1.200.000 đ"), 1200000);
  assert.equal(numberOf("1,200,000"), 1200000);
  assert.equal(numberOf("2,5"), 2.5);
  assert.equal(numberOf("1.234,5"), 1234.5);
  assert.ok(Number.isNaN(numberOf("mười")));
  assert.equal(dateOf("24/12/2026"), "2026-12-24");
  assert.equal(dateOf("31/02/2026"), undefined);
  assert.equal(
    new Set(["0900000123", "0900 000 123", "+84 900 000 123"].map(phoneKey))
      .size,
    1,
  );
});
test("tệp mẫu của mọi loại tự ghép đủ cột", () => {
  for (const kind of Object.keys(importKinds) as ImportKind[])
    for (const full of [false, true]) {
      const head = template(kind, full)[0].rows[0],
        map = guess(kind, head);
      assert.equal(Object.keys(map).length, head.length, kind);
      assert.equal(new Set(Object.values(map)).size, head.length, kind);
    }
  assert.ok(columns.customer.length > 15);
});
const head = ["Tên khách", "SĐT", "Tỉnh", "Nhóm", "Mã khách", "Ghi chú"];
const person = (n: number) => [
  "Khách nhập " + n,
  "0911 " + String(n).padStart(6, "0"),
  "ha noi",
  "đại lý",
  "",
  "",
];
test("N5, N6: 1.000 dòng, đếm khớp, nhập 980, hoàn tác giữ khách đã có báo giá", () => {
  const old = list(base, "customer")
    .filter((c) => c.active)
    .slice(0, 40);
  assert.equal(old.length, 40);
  const rows = [
    ...Array.from({ length: 940 }, (_, i) => person(i + 1)),
    ...old.map((c) => [c.name, "", "Huế", "", c.id, "Nhập thử"]),
    ...Array.from({ length: 5 }, (_, i) => person(i + 1)),
    ...Array.from({ length: 15 }, (_, i) => ["Lỗi " + i, "abc", "Hà Nội", ""]),
  ];
  const started = performance.now(),
    { count, save, items } = run("customer", head, rows);
  assert.deepEqual(count, { new: 940, update: 40, same: 0, dup: 5, error: 15 });
  const changed = save();
  assert.ok(performance.now() - started < 20000);
  const db = { ...base, ...changed.rows };
  const total = list(base, "customer").length;
  assert.equal(list(db, "customer").length, total + 940);
  assert.equal(db[items[0].command!.id].city, "Hà Nội");
  assert.equal(db[old[0].id].city, "Huế");
  // Three of the new customers get a quote before the import is taken back.
  const kept = items.slice(0, 3).map((x) => x.command!.id);
  const quoted = kept.reduce(
    (d, customer, i) =>
      execute(
        base,
        d,
        "manager",
        {
          action: "save",
          id: "BG-90" + i,
          data: {
            kind: "quote",
            name: "x",
            customer,
            lines: list(base, "quote").find((q) => q.status === "Đã gửi")!
              .lines,
            discount: 0,
            until: today,
          },
        },
        demoNow,
      ),
    changed,
  );
  const undone = execute(
      base,
      quoted,
      "director",
      { action: "unimport", id: "settings", rep: "NH-1" },
      demoNow,
    ),
    after = { ...base, ...undone.rows };
  assert.equal(list(after, "customer").length, total + 3);
  assert.deepEqual(after.settings.imports![0].kept, kept);
  assert.equal(after[old[0].id].city, old[0].city);
  const binned = Object.values(undone.rows).filter((r) => r.deleted);
  assert.equal(binned.length, 937);
  assert.ok(binned.every((r) => r.kind === "customer"));
  assert.equal(old.filter((c) => after[c.id].city === c.city).length, 40);
  assert.throws(
    () =>
      execute(
        base,
        undone,
        "director",
        { action: "unimport", id: "settings", rep: "NH-1" },
        demoNow,
      ),
    /đã hoàn tác/,
  );
});
test("trùng tên hoặc mã số thuế thì dừng dòng đó, không tạo đôi", () => {
  const c = list(base, "customer")[0];
  const { count, items } = run("customer", ["Tên"], [[c.name]]);
  assert.equal(count.error, 1);
  assert.match(items[0].reason, new RegExp(c.id));
});
test("N8: báo giá và đơn nhập vào là Nháp, giá theo chính sách, không đổi tồn và nợ", () => {
  const cols = ["Số phiếu", "Khách hàng", "Mã hàng", "SL", "Đơn giá"];
  const rows = [
    ["1", "KH-101", "SP-04", "2", "1"],
    ["1", "KH-101", "SP-05", "3", "1"],
    ["2", "KH-102", "SP-99", "1", "1"],
  ];
  for (const kind of ["quote", "order"] as const) {
    const { count, save, items } = run(kind, cols, rows, {}, "manager");
    assert.deepEqual([count.new, count.error], [2, 1]);
    const db = { ...base, ...save().rows },
      made = db[items[0].command!.id];
    assert.equal(made.status, "Nháp");
    assert.equal(made.lines!.length, 2);
    assert.ok(made.lines![0].price > 1000);
    assert.deepEqual(inventory(db)("SP-04"), inventory(base)("SP-04"));
    const owed = (d: typeof db) =>
      sum(
        list(d, "order").filter((o) => o.status !== "Nháp"),
        debt,
      );
    assert.equal(owed(db), owed(base));
  }
});
test("tồn kho thành phiếu điều chỉnh; hoàn tác bằng phiếu đảo; Sale không nhập được", () => {
  const cols = ["Mã hàng", "Kho", "Tồn"],
    now = inventory(base)("SP-05", "Hà Nội").actual;
  const { count, save } = run("stock", cols, [
    ["sp-05", "ha noi", String(now + 7)],
    ["SP-06", "Đà Nẵng", "3"],
  ], {}, "manager");
  assert.deepEqual([count.update, count.error], [1, 1]);
  const next = save(),
    db = { ...base, ...next.rows };
  assert.equal(inventory(db)("SP-05", "Hà Nội").actual, now + 7);
  const undone = execute(
      base,
      next,
      "director",
      { action: "unimport", id: "settings", rep: "NH-1" },
      demoNow,
    ),
    after = { ...base, ...undone.rows };
  // Both slips stay on file; together they change nothing.
  assert.equal(inventory(after)("SP-05", "Hà Nội").actual, now);
  assert.equal(
    list(after, "movement").length,
    list(base, "movement").length + 2,
  );
  assert.throws(
    () => run("stock", cols, [["SP-05", "Hà Nội", "1"]], {}, "sale"),
    /quyền/,
  );
});
test("hàng hóa: thêm mới và cập nhật theo mã, giữ giá cũ trong lịch sử", () => {
  const cols = ["Mã hàng", "Tên", "Loại", "ĐVT", "Giá", "VAT"];
  const { count, save } = run("product", cols, [
    ["SP-05", "Tay nắm Nova", "Phụ kiện", "bộ", "1.100.000", "8"],
    ["PK-0001", "Chốt mẫu", "Phụ kiện", "cái", "50.000", "10"],
    ["PK-0002", "Sai loại", "Không có", "cái", "50.000", "10"],
  ]);
  assert.deepEqual([count.new, count.update, count.error], [1, 1, 1]);
  const db = { ...base, ...save().rows };
  assert.equal(db["SP-05"].prices!.length, base["SP-05"].prices!.length + 1);
  assert.equal(db["PK-0001"].tax, 10);
});
test("Sale nhập khách chỉ cho mình; liên hệ và cơ hội theo khách", () => {
  const { items } = run(
    "customer",
    [...head, "Phụ trách"],
    [[...person(1), "Đức Huy"]],
    {},
    "sale",
  );
  assert.equal(items[0].command!.data!.rep, "Hoàng Anh");
  const contact = run(
    "contact",
    ["Khách hàng", "Họ tên", "SĐT"],
    [["KH-101", "Người mới", "0900000922"]],
  );
  assert.equal(contact.count.new, 1);
  const deal = run(
    "deal",
    ["Mã khách", "Tên cơ hội", "Số tiền"],
    [["KH-101", "Cửa tầng 9", "5.000.000"]],
  );
  assert.equal(deal.count.new, 1);
  deal.save();
});
test("giá trị ngoài danh mục: báo lỗi, hoặc nhận khi cho phép", () => {
  const row = [["Khách lạ", "0900000933", "Sao Hỏa", ""]];
  assert.equal(run("customer", head, row).count.error, 1);
  assert.equal(run("customer", head, row, { loose: true }).count.new, 1);
});

test("hoàn tác trả đủ thông tin khách, kể cả phân khúc tạo từ màn Cơ hội", () => {
  const client = list(base, "customer").find((c) => c.active)!;
  const { save } = run("customer", head, [
    [client.name, "0900 000 911", "Huế", "Nhà thầu", client.id, "Đổi nhóm"],
  ]);
  const undone = execute(
      base,
      save(),
      "director",
      { action: "unimport", id: "settings", rep: "NH-1" },
      demoNow,
    ),
    back = undone.rows[client.id];
  assert.equal(back.phone, client.phone);
  assert.equal(back.group, client.group);
  assert.equal(back.name, client.name);
  assert.deepEqual(undone.rows.settings.imports![0].kept, []);
});
