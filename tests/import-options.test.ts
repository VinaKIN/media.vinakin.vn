import assert from "node:assert/strict";
import test from "node:test";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import {
  empty,
  live,
  type Changes,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import { execute, type Command } from "../lib/crm/sales-store";
import { csv, localDay } from "../lib/crm/sales-calc";
import { intakeOf } from "../lib/crm/web-view";
import {
  columnsOf,
  guess,
  newWords,
  plan,
  recordRun,
  rehearse,
  rehearsing,
  tally,
  template,
  type ImportKind,
  type ImportOptions,
} from "../shared/data/logic/import-plan";
import { parseText, readSheets, writeXlsx } from "../shared/data/logic/sheet";

const base = seedAll(demoNow),
  today = localDay(demoNow);
function session() {
  let delta: Changes = empty();
  return {
    db: (): DB => live({ ...base, ...delta.rows }),
    delta: () => delta,
    go(role: Role, ...commands: Command[]) {
      for (const c of commands) delta = execute(base, delta, role, c, demoNow);
    },
  };
}
const settings = (data: Partial<Row>): Command => ({
  id: "settings",
  action: "save",
  data,
});
const usual: ImportOptions = {
  mode: "both",
  match: "phone",
  clear: false,
  loose: false,
  rep: "Hoàng Anh",
};
function read(
  db: DB,
  kind: ImportKind,
  head: string[],
  rows: string[][],
  options: Partial<ImportOptions> = {},
  role: Role = "director",
) {
  return plan({
    db,
    role,
    kind,
    rows,
    map: guess(kind, head, columnsOf(kind, db.settings)),
    options: { ...usual, ...options },
    today,
  });
}

test("Trường tự thêm: có trong tệp mẫu, đọc đúng kiểu, thiếu ô bắt buộc thì báo ở dòng thêm mới", () => {
  const s = session();
  s.go(
    "director",
    settings({
      extras: {
        customer: [
          {
            key: "x1",
            name: "Khu vực giao",
            type: "choice",
            options: ["Bắc", "Nam"],
            need: true,
          },
          { key: "x2", name: "Số thợ", type: "number" },
          { key: "x3", name: "Có kho riêng", type: "check" },
        ],
      },
    }),
  );
  const cols = columnsOf("customer", s.db().settings),
    head = template("customer", false, cols)[0].rows[0];
  for (const name of ["Khu vực giao *", "Số thợ", "Có kho riêng"])
    assert.ok(head.includes(name), name);
  const top = [
      "Tên khách hàng",
      "Điện thoại",
      "Khu vực giao",
      "Số thợ",
      "Có kho riêng",
    ],
    items = read(s.db(), "customer", top, [
      ["Khách A1", "0900 000 981", "bắc", "12", "có"],
      ["Khách A2", "0900 000 982", "", "1", ""],
      ["Khách A3", "0900 000 983", "Trung", "x", "1"],
    ]);
  assert.deepEqual(
    items.map((x) => x.status),
    ["new", "error", "error"],
  );
  assert.match(items[1].reason, /Thiếu khu vực giao/);
  assert.match(items[2].reason, /Trung.*không phải số/);
  s.go("director", items[0].command!);
  const row = s.db()[items[0].command!.id];
  assert.deepEqual(row.extra, { x1: "Bắc", x2: 12, x3: true });
  // An update that leaves the required cell out keeps what is on file.
  const [again] = read(s.db(), "customer", top.slice(0, 2).concat("Số thợ"), [
    ["Khách A1", "0900000981", "15"],
  ]);
  assert.equal(again.status, "update");
  assert.deepEqual(again.changes, ["Số thợ: 12 → 15"]);
  s.go("director", again.command!);
  assert.deepEqual(s.db()[row.id].extra, { x1: "Bắc", x2: 15, x3: true });
});

test("Trường ẩn rời tệp mẫu, trường bắt buộc có trong mẫu rút gọn", () => {
  const s = session();
  s.go(
    "director",
    settings({
      forms: {
        customer: { hide: ["email"], need: ["industry"], order: [], set: {} },
      },
    }),
  );
  const head = template(
    "customer",
    false,
    columnsOf("customer", s.db().settings),
  )[0].rows[0];
  assert.ok(!head.includes("Email"));
  assert.ok(head.includes("Ngành nghề *"));
});

test("Mọi cột của tệp mẫu đầy đủ đều tự ghép được, không trùng tên", () => {
  for (const kind of [
    "customer",
    "lead",
    "contact",
    "product",
    "deal",
    "quote",
    "order",
    "stock",
  ] as const) {
    const cols = columnsOf(kind, base.settings),
      head = template(kind, true, cols)[0].rows[0],
      map = guess(kind, head, cols);
    assert.equal(new Set(head).size, head.length, kind);
    assert.deepEqual(
      cols.map((c) => map[c.key]),
      cols.map((_, i) => i),
      kind,
    );
  }
});

test("Số dòng trong lý do là số dòng của tệp, dòng tiêu đề là dòng 1", () => {
  const items = read(
    live(base),
    "customer",
    ["Tên khách hàng", "Điện thoại"],
    [
      ["Khách F1", "0900 000 991"],
      ["Khách F2", "0900000991"],
    ],
  );
  assert.equal(items[1].reason, "Trùng dòng 2");
});

test("Nguồn và thẻ gán chung chỉ cho khách thêm mới, ô có chữ giữ nguyên", () => {
  const s = session(),
    head = ["Tên khách hàng", "Điện thoại", "Nguồn"],
    items = read(
      s.db(),
      "customer",
      head,
      [
        ["Khách B1", "0900 000 984", ""],
        ["Khách B2", "0900 000 985", "Zalo"],
      ],
      { source: "Showroom", tags: ["VIP"] },
    );
  s.go("director", ...items.map((x) => x.command!));
  const [a, b] = items.map((x) => s.db()[x.command!.id]);
  assert.deepEqual([a.source, a.tags], ["Showroom", ["VIP"]]);
  assert.deepEqual([b.source, b.tags], ["Zalo", ["VIP"]]);
});

test("Giá trị ngoài danh mục: báo lỗi, hoặc nhập và thêm vào danh mục một lần", () => {
  const s = session(),
    head = ["Tên khách hàng", "Điện thoại", "Nguồn"],
    rows = [
      ["Khách C1", "0900 000 986", "Hội chợ xuân"],
      ["Khách C2", "0900 000 987", "hội chợ xuân"],
      ["Khách C3", "0900 000 988", "Zalo"],
    ];
  assert.equal(tally(read(s.db(), "customer", head, rows)).error, 2);
  const items = read(s.db(), "customer", head, rows, { loose: true }),
    lists = newWords("customer", items, s.db().settings)!;
  assert.deepEqual(Object.keys(lists), ["source"]);
  assert.equal(lists.source!.filter((x) => /hội chợ/i.test(x.name)).length, 1);
  s.go("manager", settings({ lists }), ...items.map((x) => x.command!));
  assert.ok(
    s.db().settings.lists?.source?.some((x) => x.name === "Hội chợ xuân"),
  );
  assert.equal(newWords("customer", items, s.db().settings), undefined);
  // The list belongs to those in charge.
  assert.throws(() => s.go("sale", settings({ lists })));
});

test("Tiềm năng để trống người phụ trách thì chia theo Thiết lập khi đã bật", () => {
  const s = session();
  const head = ["Tên", "Điện thoại", "Tỉnh/thành"],
    rows = [["Khách D1", "0900 000 989", "Đà Nẵng"]];
  s.go("director", settings({ intake: { ...intakeOf(base), manual: true } }));
  const [item] = read(s.db(), "lead", head, rows, { rep: "" });
  assert.equal(item.command!.data!.rep, "");
  s.go("manager", item.command!);
  assert.ok(s.db()[item.command!.id].rep !== undefined);
  // Without the switch a new lead always has someone.
  const [plain] = read(live(base), "lead", head, rows, { rep: "" });
  assert.ok(plain.command!.data!.rep);
});

test("Báo giá nhập từ tệp nhận thông tin chung ở dòng đầu, vẫn là Nháp", () => {
  const s = session(),
    head = ["Số phiếu", "Khách hàng", "Mã hàng", "Số lượng", "Ghi chú nội bộ"],
    client = Object.values(base).find(
      (r) => r.kind === "customer" && r.active,
    )!.id,
    cols = columnsOf("quote", s.db().settings).map((c) => c.label);
  assert.ok(cols.includes("Ghi chú nội bộ"), cols.join());
  const [item] = read(s.db(), "quote", head, [
    ["1", client, "SP-05", "2", "Khách quen"],
    ["1", client, "SP-05", "3", ""],
  ]);
  assert.equal(item.status, "new", item.reason);
  s.go("director", item.command!);
  const row = s.db()[item.command!.id];
  assert.equal(row.status, "Nháp");
  assert.equal(row.inside, "Khách quen");
  assert.equal(row.lines!.length, 2);
});

test("N7: mã 00123, ngày và ô =1+1 đi trọn vòng, xuất CSV không chạy công thức", async () => {
  const file = writeXlsx([
      {
        name: "Khách",
        rows: [
          ["Mã hệ thống cũ", "Tên khách hàng", "Điện thoại", "Ghi chú"],
          ["00123", "Khách E1", "0900 000 990", "=1+1"],
        ],
      },
    ]),
    [sheet] = await readSheets("a.xlsx", file.buffer),
    s = session(),
    [item] = read(s.db(), "customer", sheet.rows[0], sheet.rows.slice(1));
  s.go("director", item.command!);
  const row = s.db()[item.command!.id];
  assert.equal(row.external, "00123");
  assert.equal(row.note, "=1+1");
  const text = csv([
    ["Mã cũ", "Ghi chú"],
    [row.external!, row.note!],
    ["+84", "-5"],
    ["@a", "\t=2"],
  ]);
  const cells = parseText(text.replace(/^\uFEFF/, "")).flat();
  assert.ok(cells.includes("00123"));
  for (const cell of cells) assert.doesNotMatch(cell, /^[=+@\t]|^-\d/, cell);
});

test("2.000 dòng khách kiểm theo lô để màn hình không đứng, thời gian không phình", () => {
  const head = ["Tên khách hàng", "Điện thoại", "Mã số thuế", "Tỉnh/thành"],
    rows = Array.from({ length: 2000 }, (_, i) => [
      "Khách đo " + i,
      "0901" + String(i).padStart(6, "0"),
      "01" + String(i).padStart(8, "0"),
      "Hà Nội",
    ]),
    start = performance.now(),
    items = read(live(base), "customer", head, rows),
    work = rehearsing(base, empty(), "director", items, demoNow);
  let pauses = 0;
  let step = work.next();
  while (!step.done) {
    pauses++;
    step = work.next();
  }
  const spent = performance.now() - start;
  console.log("2.000 dòng: " + Math.round(spent) + " ms, " + pauses + " lô");
  assert.equal(tally(step.value.items).new, 2000);
  assert.ok(pauses >= 19);
  // The three-second goal is measured in the browser (docs/CRM_PROGRESS_3.md).
  // Here other checks share the machine, so this only catches a blow-up.
  assert.ok(spent < 15000, spent + " ms");
  // One run writes everything at once and can be taken back.
  const run = recordRun(
    "NH-T1",
    "customer",
    "a.xlsx",
    rehearse(base, empty(), "director", items.slice(0, 5), demoNow),
    "director",
    demoNow,
  );
  assert.equal(run.data!.imports![0].created.length, 5);
});
