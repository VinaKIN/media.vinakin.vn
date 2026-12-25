import assert from "node:assert/strict";
import test from "node:test";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import {
  empty,
  list,
  live,
  salesKey,
  type Changes,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import {
  execute,
  hasRoom,
  loadChanges,
  scope,
  writeChanges,
  type Command,
} from "../lib/crm/sales-store";
import {
  area,
  inventory,
  localDay,
  makeLine,
  plus,
  quantity,
  reprice,
  total,
  totals,
} from "../lib/crm/sales-calc";
import { findTwins, phoneKey } from "../shared/data/logic/twins";
import { binDays, whyKept } from "../shared/data/logic/bin";
import {
  defaultDocs,
  defaultScoring,
  formKinds,
  inForce,
  nextExtraKey,
  readExtra,
  scoreOf,
  shownGroups,
  type ExtraField,
} from "../modules/settings/public";

const base = seedAll(demoNow),
  today = localDay(demoNow);
function session(from: DB = base) {
  let delta: Changes = empty();
  return {
    db: (): DB => live({ ...from, ...delta.rows }),
    all: (): DB => ({ ...from, ...delta.rows }),
    delta: () => delta,
    go(role: Role, command: Command, now = demoNow) {
      delta = execute(from, delta, role, command, now);
      return delta;
    },
  };
}
const customer = (id: string, data: Partial<Row> = {}): Command => ({
  id,
  action: "save",
  data: { kind: "customer", name: "Khách " + id, rep: "Hoàng Anh", ...data },
});
const settings = (data: Partial<Row>, date?: string): Command => ({
  id: "settings",
  action: "save",
  data,
  date,
});
const quote = (
  id: string,
  client: string,
  data: Partial<Row> = {},
): Command => ({
  id,
  action: "save",
  data: {
    kind: "quote",
    name: "x",
    customer: client,
    lines: [makeLine(base["SP-05"], 2, today)],
    discount: 0,
    until: today,
    ...data,
  },
});

test("N4: ba cách viết một số điện thoại là một, số 0 đầu còn nguyên", () => {
  const forms = ["0900000123", "0900 000 123", "+84 900 000 123"];
  assert.deepEqual(new Set(forms.map((x) => phoneKey(x))), new Set([forms[0]]));
  const s = session();
  s.go("director", customer("KH-901", { phone: "0900 000 123" }));
  assert.equal(s.db()["KH-901"].phone, "0900 000 123");
  for (const phone of forms)
    assert.deepEqual(
      findTwins(s.db(), "customer", { phone }, ["phone"]).map((x) => x.row.id),
      ["KH-901"],
    );
  assert.deepEqual(
    findTwins(s.db(), "customer", { phone: forms[0] }, ["phone"], "KH-901"),
    [],
  );
});
test("Chống trùng: mặc định chỉ cảnh báo; đặt là chặn thì lệnh từ chối, Sale không thấy tên", () => {
  const s = session();
  s.go("director", customer("KH-901", { phone: "0900000123", rep: "Đức Huy" }));
  s.go("sale", customer("KH-902", { phone: "+84900000123" }));
  s.go("director", settings({ dupes: { fields: ["phone"], block: true } }));
  assert.throws(
    () => s.go("sale", customer("KH-903", { phone: "0900.000.123" })),
    (e: Error) =>
      /hỏi QLKD|KH-902/.test(e.message) && !/KH-901/.test(e.message),
  );
  assert.throws(
    () => s.go("director", customer("KH-903", { phone: "0900.000.123" })),
    /KH-90[12]/,
  );
  // A record that was already a twin can still be edited elsewhere.
  s.go("sale", { id: "KH-902", action: "save", data: { note: "Gọi lại" } });
  assert.equal(s.db()["KH-902"].note, "Gọi lại");
});
test("N9: cửa tính m², thanh tính mét", () => {
  assert.equal(area(1200, 2400, 5).billed / 100, 14.4);
  const door = {
    ...makeLine(base["SP-05"], 5, today),
    width: 1200,
    height: 2400,
  };
  assert.equal(quantity(door), 14.4);
  const bar = makeLine({ ...base["SP-05"], unit: "mét", bar: 6000 }, 10, today);
  assert.equal(quantity(bar), 60);
  assert.equal(totals([bar]).net, 60 * bar.price);
});
test("Hàng tặng: đơn giá 0 cho khách, vẫn trừ tồn và vẫn tính vào ngưỡng duyệt", () => {
  const client = list(base, "customer")[0].id,
    [paid, gift] = reprice(
      base,
      [
        makeLine(base["SP-05"], 9, today),
        { ...makeLine(base["SP-05"], 1, today), gift: true },
      ],
      client,
      today,
    );
  assert.equal(totals([gift]).amount, 0);
  assert.equal(gift.sku, "SP-05");
  assert.ok(totals([paid, gift]).rate > 9.9);
});
test("N11: luật mới không đụng báo giá đã gửi; luật hẹn ngày chỉ chạy từ ngày đó", () => {
  const client = list(base, "customer").find((c) => c.rep === "Hoàng Anh")!.id,
    s = session();
  s.go("sale", quote("BG-901", client, { until: plus(today, 10) }));
  s.go("sale", { id: "BG-901", action: "submit" });
  const before = structuredClone(s.db()["BG-901"]);
  s.go("director", settings({ limits: { manager: 1, director: 2 } }));
  s.go(
    "director",
    settings({ docs: { ...defaultDocs, quoteDays: 5 } }, plus(today, 3)),
  );
  assert.deepEqual(s.db()["BG-901"], before);
  // Until its day the longer validity still holds.
  s.go("sale", quote("BG-902", client, { until: plus(today, 10) }));
  s.go("sale", { id: "BG-902", action: "submit" });
  assert.deepEqual(s.db()["BG-902"].limits, { manager: 1, director: 2 });
  const later = demoNow.replace(today, plus(today, 3));
  assert.throws(
    () =>
      s.go("sale", quote("BG-903", client, { until: plus(today, 13) }), later),
    /tối đa 5 ngày/,
  );
  s.go("sale", { id: "BG-901", action: "send" }, later);
  assert.equal(s.db()["BG-901"].until, before.until);
  assert.equal(inForce(s.db().settings, plus(today, 3)).docs!.quoteDays, 5);
  assert.equal(inForce(s.db().settings, today).docs, undefined);
  assert.deepEqual(s.db().settings.stamps!.limits, {
    by: "director",
    at: demoNow,
  });
});
test("Luật hẹn ngày: chỉ cho tiền và duyệt, chỉ Giám đốc, hủy được", () => {
  const s = session();
  assert.throws(() => s.go("director", settings({ idle: 30 }, plus(today, 1))));
  assert.throws(() =>
    s.go("manager", settings({ docs: defaultDocs }, plus(today, 1))),
  );
  s.go("director", settings({ docs: defaultDocs }, plus(today, 1)));
  const [rule] = s.db().settings.later!;
  assert.throws(() =>
    s.go("director", settings({ later: [{ ...rule, from: today }] })),
  );
  s.go("director", settings({ later: [] }));
  assert.deepEqual(s.db().settings.later, []);
});
test("N12: chấm điểm 20 + 30 + 15 − 10 = 55, đủ bốn dòng giải thích", () => {
  const lead = {
      phone: "0900000123",
      building: "Nhà phố",
      source: "giới thiệu",
      city: "",
    },
    s = scoreOf(lead, defaultScoring);
  assert.equal(s.points, 55);
  assert.deepEqual(
    s.lines.map((x) => x.points),
    [20, 30, 15, -10],
  );
  assert.equal(s.level, "Nóng");
  assert.equal(scoreOf({}, defaultScoring).points, -10);
});
test("N13: khách có đơn bị chặn ở lệnh; khách trống vào Thùng rác và về đúng", () => {
  const s = session(),
    order = list(base, "order")[0];
  assert.throws(
    () => s.go("director", { id: order.customer!, action: "trash" }),
    /Đang gắn với .*đơn hàng/,
  );
  s.go("sale", customer("KH-901", { phone: "0900000123" }));
  s.go("sale", {
    id: "LH-901",
    action: "save",
    data: { kind: "contact", name: "Người liên hệ", customer: "KH-901" },
  });
  const before = structuredClone(s.db());
  s.go("sale", { id: "KH-901", action: "trash" });
  assert.equal(s.db()["KH-901"], undefined);
  assert.equal(s.db()["LH-901"], undefined);
  assert.equal(list(s.all(), "customer").length, list(base, "customer").length);
  assert.deepEqual(
    findTwins(s.db(), "customer", { phone: "0900000123" }, ["phone"]),
    [],
  );
  // The code is taken even while its record is in the bin.
  assert.throws(() => s.go("sale", customer("KH-901")), /Thùng rác/);
  s.go("sale", { id: "KH-901", action: "restore" });
  assert.deepEqual(s.db(), before);
});
test("Thùng rác: quá hạn không khôi phục; xóa vĩnh viễn chỉ Giám đốc và xóa cả nhật ký", () => {
  const s = session();
  s.go("sale", customer("KH-901", { phone: "0900000123", note: "Bí mật" }));
  s.go("sale", { id: "KH-901", action: "trash" });
  const late = demoNow.replace(today, plus(today, binDays + 1));
  assert.throws(
    () => s.go("sale", { id: "KH-901", action: "restore" }, late),
    /quá 30 ngày/,
  );
  for (const role of ["sale", "manager"] as const)
    assert.throws(
      () => s.go(role, { id: "KH-901", action: "purge" }),
      /Giám đốc/,
    );
  s.go("director", { id: "KH-901", action: "purge" });
  assert.ok(s.all()["KH-901"].gone);
  assert.ok(!JSON.stringify(s.delta()).includes("Bí mật"));
  assert.ok(!JSON.stringify(s.delta()).includes("0900000123"));
  assert.throws(() => s.go("director", { id: "KH-901", action: "restore" }));
});
test("Thùng rác: chỉ bản Nháp, hàng chưa giao dịch; loại khác bị từ chối", () => {
  const db = base,
    sent = list(db, "quote").find((q) => q.status === "Đã gửi")!,
    deal = list(db, "deal")[0];
  assert.match(whyKept(db, sent), /Nháp/);
  assert.match(whyKept(db, deal), /không đưa vào/);
  assert.match(whyKept(db, db["SP-05"]), /Đang gắn/);
  const s = session();
  assert.throws(() => s.go("sale", { id: "SP-05", action: "trash" }), /quyền/);
});
test("N14: gọi thẳng lệnh, Sale không đổi được thiết lập và không động khách người khác", () => {
  const s = session(),
    other = list(base, "customer").find((c) => c.rep !== "Hoàng Anh")!;
  for (const data of [
    { lists: { source: [{ name: "Lạ" }] } },
    { docs: defaultDocs },
    { scoring: defaultScoring },
    { dupes: { fields: [], block: false } },
    { idle: 10 },
  ])
    assert.throws(() => s.go("sale", settings(data)));
  for (const action of ["trash", "restore", "purge"] as const)
    assert.throws(() => s.go("sale", { id: other.id, action }));
  s.go("manager", settings({ scoring: defaultScoring }));
  assert.throws(() => s.go("manager", settings({ docs: defaultDocs })));
  assert.throws(() => s.go("dealer", settings({ scoring: defaultScoring })));
  assert.equal(scope(base, "sale")[other.id], undefined);
});
test("Trường tự thêm: giữ dữ liệu khi ngừng dùng, tối đa 10, không đổi kiểu", () => {
  const field = (key: string, name: string): ExtraField => ({
      key,
      name,
      type: "text",
    }),
    s = session(),
    save = (extras: ExtraField[]) =>
      s.go("director", settings({ extras: { customer: extras } }));
  assert.throws(() =>
    save(Array.from({ length: 11 }, (_, i) => field("x" + (i + 1), "T" + i))),
  );
  save([field("x1", "Mã vùng")]);
  s.go("sale", customer("KH-901", { extra: { x1: "MB" } }));
  assert.throws(
    () => s.go("sale", customer("KH-902", { extra: { x9: "?" } })),
    /không còn dùng/,
  );
  assert.throws(() => save([{ ...field("x1", "Mã vùng"), type: "number" }]));
  assert.throws(() => save([]), /ngừng dùng/);
  save([{ ...field("x1", "Mã vùng"), off: true }]);
  s.go("sale", { id: "KH-901", action: "save", data: { note: "x" } });
  assert.deepEqual(s.db()["KH-901"].extra, { x1: "MB" });
  assert.equal(nextExtraKey(s.db().settings.extras!.customer!), "x2");
  assert.ok(readExtra({ ...field("x1", "Số"), type: "number" }, "abc").error);
});
test("Trường hiển thị: trường khóa không ẩn được, trường bắt buộc mở sẵn nhóm", () => {
  const s = session(),
    view = { hide: [], need: [], order: [], set: {} };
  assert.throws(
    () =>
      s.go(
        "director",
        settings({ forms: { customer: { ...view, hide: ["name"] } } }),
      ),
    /Không ẩn được/,
  );
  s.go(
    "director",
    settings({
      forms: { customer: { ...view, hide: ["zalo"], need: ["founded"] } },
    }),
  );
  const groups = shownGroups(s.db().settings, "customer");
  assert.ok(!groups.some((g) => g.fields.some((f) => f.key === "zalo")));
  assert.equal(groups.find((g) => g.name === "Khác")!.fold, false);
  for (const kind of formKinds)
    for (const g of shownGroups(undefined, kind)) assert.ok(g.fields.length);
});
test("Địa chỉ giao: đúng một địa chỉ mặc định, dòng cũ đọc theo nó", () => {
  const s = session();
  s.go(
    "sale",
    customer("KH-901", {
      places: [
        { name: "A", phone: "", address: "1 Phố Mẫu", ward: "", city: "Huế" },
        {
          name: "B",
          phone: "",
          address: "2 Phố Mẫu",
          ward: "Phường Mẫu",
          city: "Hà Nội",
          main: true,
        },
      ],
    }),
  );
  const c = s.db()["KH-901"];
  assert.equal(c.shipping, "2 Phố Mẫu, Phường Mẫu, Hà Nội");
  assert.deepEqual(
    c.places!.map((x) => x.main),
    [false, true],
  );
  s.go("sale", quote("BG-901", "KH-901"));
  assert.ok(total(s.db()["BG-901"]) > 0);
});
test("N16, N17: bộ nhớ đầy hoặc thẻ khác vừa ghi thì báo rõ và không mất gì", () => {
  const s = session(),
    first = JSON.stringify(s.go("director", settings({ idle: 30 }))),
    second = s.go("director", settings({ idle: 40 }));
  let saved: string | null = first;
  const storage = (limit: number) => ({
    getItem: () => saved,
    setItem: (key: string, v: string) => {
      if (v.length > limit) throw new Error("QuotaExceededError");
      if (key === salesKey) saved = v;
    },
    removeItem: (key: string) => {
      if (key === salesKey) saved = null;
    },
  });
  assert.throws(
    () => writeChanges(storage(10), first, second),
    /Không đủ dung lượng/,
  );
  assert.equal(saved, first);
  assert.equal(hasRoom(storage(10), 11), false);
  assert.equal(hasRoom(storage(10), 9), true);
  assert.equal(saved, first);
  writeChanges(storage(1e7), first, second);
  assert.throws(
    () =>
      writeChanges(
        storage(1e7),
        first,
        s.go("director", settings({ idle: 50 })),
      ),
    /Thẻ khác/,
  );
  assert.equal(loadChanges(saved)!.rows.settings.idle, 40);
});
test("Tồn và doanh số không đổi khi xóa bản Nháp", () => {
  const s = session(),
    client = list(base, "customer").find((c) => c.rep === "Hoàng Anh")!.id;
  s.go("sale", quote("BG-901", client));
  s.go("sale", { id: "BG-901", action: "trash" });
  assert.equal(
    inventory(s.db())("SP-05", "Hà Nội").actual,
    inventory(base)("SP-05", "Hà Nội").actual,
  );
  assert.equal(s.db()["BG-901"], undefined);
});
