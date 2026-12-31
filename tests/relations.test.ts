import assert from "node:assert/strict";
import test from "node:test";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import {
  empty,
  list,
  stockRooms,
  type DB,
  type Role,
  type Row,
} from "../lib/crm/sales-model";
import {
  localDay,
  plus,
  debt,
  paid,
  total,
  makeLine,
  inventory,
  saleEntries,
} from "../lib/crm/sales-calc";
import {
  scope,
  execute,
  loadChanges,
  type Command,
} from "../lib/crm/sales-store";
import { reps } from "../lib/crm/presentation";
import {
  crmRelationsIndex,
  findCode,
  matchCustomers,
  matchesTags,
} from "../lib/crm/relations";
import {
  quickSource,
  related,
  stripCostFields,
  type Conversion,
} from "../lib/crm/relations-model";
import { findAll } from "../lib/crm/quick-find";

const base = seed(demoNow),
  day = localDay(demoNow),
  rep = reps[0],
  sku = "SP-04";
const client: Row = {
  id: "KH-X",
  kind: "customer",
  name: "Khách mẫu",
  rep,
  status: "Mới",
  active: true,
  date: day,
  source: quickSource,
  group: "Nhà thầu",
  phone: "0900 000 994",
  credit: 500_000_000,
};
const line = { ...makeLine(base[sku], 1, day), price: 26_400_000, vat: 8 };
const deal: Row = {
  id: "CH-X",
  kind: "deal",
  customer: client.id,
  name: "Công trình mẫu",
  rep,
  status: "Đang mở",
  step: 5,
  active: true,
  date: day,
  feedback: "Đồng ý đặt",
  lines: [line],
};
const quote: Row = {
  ...deal,
  id: "BG-X",
  kind: "quote",
  status: "Đồng ý",
  series: "BG-X",
  version: 1,
  deal: deal.id,
  until: plus(day, 3),
};
const draft: Conversion = {
  key: "request-one",
  additional: false,
  lines: [{ sku, qty: 1, vat: 8 }],
  warehouse: stockRooms[0],
  receiver: "A",
  address: "HN",
  due: plus(day, 7),
  eta: plus(day, 3),
  note: "",
  intent: "draft",
  advance: false,
};

function scenario(changes: Partial<Row> = {}, extra: DB = {}) {
  const db: DB = {
    ...base,
    [client.id]: client,
    [deal.id]: { ...deal, ...changes },
    ...extra,
  };
  let delta = empty();
  function run(
    id: string,
    action: Command["action"],
    args: Partial<Command> = {},
    role: Role = "sale",
  ) {
    delta = execute(db, delta, role, { id, action, ...args }, demoNow);
    return delta;
  }
  const convert = (edits: Partial<Conversion> = {}, role: Role = "sale") =>
    run(deal.id, "fromDeal", { conversion: { ...draft, ...edits } }, role);
  return {
    run,
    convert,
    db: (): DB => ({ ...db, ...delta.rows }),
    delta: () => delta,
  };
}
test("Tạo khách nhanh, dò số +84, tên và mã, không ghi thông tin liên hệ vào sự kiện", () => {
  const s = scenario();
  const value = s.run(client.id, "save", {
    quickSegment: "Thầu nhôm kính",
    data: { kind: "customer" },
  });
  assert.ok(value.log.some((a) => a.action === "CUSTOMER_QUICK_CREATED"));
  assert.ok(value.log.some((a) => a.action === "TAG_LINK_UPDATED"));
  assert.ok(!JSON.stringify(value.log).includes(client.phone!));
  for (const text of ["KHX", "khach mau", "+84 900 000 994"])
    assert.equal(matchCustomers([client], text)[0].id, client.id);
  const info = crmRelationsIndex(s.db(), day).get(deal.id)!;
  assert.ok(
    info.tags.some(
      (t) =>
        t.label === "Thầu nhôm kính" &&
        t.readOnly &&
        t.inheritedFrom === client.id,
    ),
  );
  assert.throws(() => s.run(client.id, "save", { quickSegment: "Đại lý" }));
});
test("Nháp đủ VAT, không giữ hàng, ghi nợ hoặc ghi doanh số, bấm lặp không nhân đơn", () => {
  const s = scenario(),
    before = inventory(s.db())(sku),
    saved = s.convert(),
    o = related(saved.rows["ĐH-1211"]);
  assert.equal(o.status, "Nháp");
  assert.equal(o.recognition, "Chưa đề nghị");
  assert.equal(o.source_deal_id, deal.id);
  assert.equal(total(o), 28_512_000);
  assert.equal(paid(o), 0);
  assert.equal(debt(o), 0);
  assert.deepEqual(saleEntries(o), []);
  assert.deepEqual(inventory(s.db())(sku), before);
  assert.equal(s.convert(), saved);
  assert.throws(() => s.convert({ key: "request-two" }), /bổ sung/);
  assert.equal(s.delta(), saved);
  const stored = loadChanges(JSON.stringify(saved));
  assert.equal(related(stored!.rows[o.id]).source_deal_id, deal.id);
  assert.ok(
    saved.log.some(
      (a) => a.id === o.id && a.action === "ORDER_CONVERTED_FROM_DEAL",
    ),
  );
  assert.throws(() => s.run(o.id, "confirm"), /trình/);
});
test("Khách mới dùng đơn duyệt riêng qua bước 5 và 7, có phản hồi, bước 9 rồi mới Thắng", () => {
  const s = scenario({ feedback: "" }),
    o = "ĐH-1211";
  s.convert();
  assert.throws(() => s.run(deal.id, "move", { step: 6 }), /đơn đã duyệt/);
  s.run(o, "submit");
  assert.equal(s.db()[o].status, "Đã duyệt");
  s.run(deal.id, "move", { step: 6 });
  assert.throws(() => s.run(deal.id, "move", { step: 7 }), /phản hồi/);
  assert.throws(() => s.run(o, "confirm"), /phản hồi/);
  s.run(deal.id, "save", { data: { feedback: "Đặt hàng" } });
  for (const step of [7, 8]) s.run(deal.id, "move", { step });
  assert.throws(() => s.run(o, "confirm"), /bước 9/);
  s.run(deal.id, "move", { step: 9 });
  s.run(o, "confirm");
  assert.equal(s.db()[o].status, "Đã xác nhận");
  assert.equal(s.db()[deal.id].status, "Thắng");
  assert.equal(s.db()[deal.id].step, 10);
  assert.equal(
    s.delta().log.filter((l) => l.action === "DEAL_STAGE_SYNCED").length,
    5,
  );
  assert.equal(debt(s.db()[o]), 28_512_000);
  assert.deepEqual(saleEntries(s.db()[o]), []);
});
test("Chỉ trình qua ngưỡng cấu hình, không tự duyệt, lỗi bước cuối không lưu dở", () => {
  const cut = { ...line, price: 100_000 },
    s = scenario(
      { step: 8, lines: [cut] },
      { settings: { ...base.settings, limits: { manager: 1, director: 10 } } },
    );
  assert.throws(() => s.convert({ intent: "confirm", advance: true }), /duyệt/);
  assert.equal(s.delta().revision, 0);
  assert.deepEqual(s.delta().log, []);
  const id = "ĐH-1211";
  s.convert({ intent: "submit", advance: true });
  assert.equal(s.db()[deal.id].step, 9);
  assert.deepEqual(s.db()[id].approval, ["manager", "director"]);
  assert.throws(() => s.run(id, "approve", {}, "director"));
  s.run(id, "approve", {}, "manager");
  assert.throws(() => s.run(id, "confirm"));
  s.run(id, "approve", {}, "director");
  s.run(id, "confirm");
  const own = scenario({ lines: [cut] });
  own.convert({ intent: "submit" }, "manager");
  assert.throws(() => own.run(id, "approve", {}, "manager"), /tự duyệt/);
});
test("Báo giá đã đồng ý chỉ ràng buộc đúng số lượng và VAT, giữ tham chiếu khi sửa", () => {
  const s = scenario({ step: 9 }, { [quote.id]: quote });
  s.convert({ quote: quote.id });
  assert.equal(s.db()["ĐH-1211"].quote, quote.id);
  assert.throws(() =>
    s.convert({ key: "duplicate-quote", additional: true, quote: quote.id }),
  );
  s.run("ĐH-1211", "confirm");
  assert.equal(s.db()[deal.id].status, "Thắng");
  for (const edit of [{ qty: 2 }, { vat: 10 }]) {
    const other = scenario({ step: 9 }, { [quote.id]: quote });
    const o = related(
      other.convert({
        quote: quote.id,
        lines: [{ ...draft.lines[0], ...edit }],
      }).rows["ĐH-1211"],
    );
    assert.equal(o.referenceQuote, quote.id);
    assert.equal(o.quote, undefined);
    assert.throws(() => other.run(o.id, "confirm"), /trình/);
    assert.throws(
      () =>
        other.run("DH-Y", "save", {
          data: { kind: "order", customer: client.id, quote: quote.id },
        }),
      /bổ sung/,
    );
  }
});
test("Đơn bổ sung trên hồ sơ mở chỉ ghi thắng một lần, sau Thắng tạo cơ hội tiếp nối", () => {
  const s = scenario({ step: 9 });
  s.convert({ intent: "submit" });
  s.convert({ key: "request-two", additional: true, intent: "confirm" });
  const won = s.db()[deal.id];
  assert.equal(won.status, "Thắng");
  s.run("ĐH-1211", "confirm");
  assert.deepEqual(s.db()[deal.id], won);
  assert.throws(() => s.convert({ key: "request-three" }), /bổ sung/);
  const next = s.convert({ key: "request-three", additional: true });
  assert.deepEqual(next.rows[deal.id], won);
  const o = related(next.rows["ĐH-1213"]),
    child = related(next.rows[o.source_deal_id!]);
  assert.equal(child.previousDeal, deal.id);
  assert.equal(child.step, 1);
  assert.equal(child.status, "Đang mở");
  assert.ok(o.supplementary);
  const index = crmRelationsIndex(s.db(), day);
  assert.ok(index.get(deal.id)?.linked_order_ids.includes(o.id));
  assert.ok(index.get(child.id)?.ids.includes(deal.id));
  assert.ok(index.get(o.id)?.ids.includes(child.id));
  assert.ok(
    index
      .get(o.id)
      ?.tags.some((t) => t.group === "lineage" && t.label === "Đơn bổ sung"),
  );
});
test("Đảo chiều liên kết, lọc nhiều nhóm, tìm mã, cảnh báo nháp tự gỡ sau trình", () => {
  const s = scenario();
  s.convert();
  const o = "ĐH-1211",
    db = s.db(),
    index = crmRelationsIndex(db, plus(day, 4)),
    tags = index.get(o)!.tags;
  for (const ref of [client.id, deal.id]) {
    assert.ok(index.get(ref)?.linked_order_ids.includes(o));
    assert.ok(index.get(o)?.ids.includes(ref));
  }
  assert.equal(findCode(db, "DH-1211")?.id, o);
  assert.equal(
    findAll(db, "DH1211", day).find((g) => g.kind === "order")?.hits[0].id,
    o,
  );
  assert.ok(tags.some((t) => t.targetHash === "#crm-deals?view=CH-X"));
  const brand = tags.find((t) => t.group === "brand")!,
    seg = tags.find((t) => t.group === "segment")!;
  assert.ok(brand && seg);
  assert.ok(matchesTags(tags, [brand.id, seg.id, "sla.nhap-qua-3-ngay"]));
  assert.ok(!matchesTags(tags, ["brand.khac", seg.id]));
  assert.ok(
    tags
      .filter((t) => t.group === "sla")
      .every((t) => t.severity && t.action_hint),
  );
  assert.ok(index.get(deal.id)?.tags.some((t) => t.id === brand.id));
  s.run(o, "submit");
  assert.ok(
    !crmRelationsIndex(s.db(), plus(day, 4))
      .get(o)
      ?.tags.some((t) => t.id === "sla.nhap-qua-3-ngay"),
  );
  assert.equal(crmRelationsIndex(scope(db, "dealer"), day).size, 0);
  assert.equal(list(db, "order").length, list(base, "order").length + 1);
});
test("Hủy đơn xác nhận cuối cùng vẫn mở lại cơ hội khi còn nháp bổ sung", () => {
  const s = scenario({ step: 8 });
  s.convert({ intent: "submit", advance: true });
  s.convert({ key: "more-orders", additional: true });
  s.run("ĐH-1211", "confirm");
  s.run("ĐH-1211", "cancel", { reason: "Khách điều chỉnh đợt giao" });
  assert.equal(s.db()[deal.id].step, 10);
  s.run("ĐH-1211", "approveCancel", {}, "manager");
  assert.equal(s.db()[deal.id].step, 8);
  assert.equal(s.db()[deal.id].status, "Đang mở");
  assert.equal(s.db()["ĐH-1212"].status, "Nháp");
});
test("Đối chiếu tồn, công nợ, bước 9 và quyền xem trước khi ghi thay đổi", () => {
  const open = scenario({ step: 8 });
  assert.throws(() => open.convert({ warehouse: "Đà Nẵng" }), /kho/);
  assert.throws(
    () =>
      open.convert({
        intent: "confirm",
        advance: true,
        eta: undefined,
        lines: [{ sku, vat: 8, qty: 100000 }],
      }),
    /Thiếu hàng/,
  );
  const limited = scenario(
    { step: 8 },
    { [client.id]: { ...client, credit: 1 } },
  );
  assert.throws(
    () => limited.convert({ intent: "confirm", advance: true }),
    /hạn mức/,
  );
  assert.deepEqual(limited.delta(), empty());
  open.convert({ intent: "confirm", advance: true });
  assert.equal(open.db()[deal.id].step, 10);
  const hidden = scope(
    { ...open.db(), [client.id]: { ...client, rep: reps[1] } },
    "sale",
  );
  assert.equal(crmRelationsIndex(hidden, day).has("ĐH-1211"), false);
  assert.equal(
    findAll(hidden, "DH-1211", day)
      .flatMap((g) => g.hits)
      .find((x) => x.id === "ĐH-1211"),
    undefined,
  );
  const freeText = scenario(
    {},
    { [client.id]: { ...client, source: client.phone } },
  );
  assert.ok(
    !JSON.stringify([
      ...crmRelationsIndex(freeText.db(), day).values(),
    ]).includes("0900"),
  );
});
test("Chặn thiếu hàng hóa, khóa cả thành phần, hồ sơ đóng, sai quyền và trường ngoài danh sách", () => {
  assert.throws(() => scenario({ lines: [] }).convert(), /dòng hàng/);
  assert.throws(
    () =>
      scenario({
        lines: [{ ...line, parts: [{ sku: "MEDIA_LOCK_OLD", qty: 1 }] }],
      }).convert(),
    /MEDIA_LOCK_OLD/,
  );
  assert.throws(
    () => scenario({}, { [sku]: { ...base[sku], active: false } }).convert(),
    /ngừng bán/,
  );
  assert.throws(() => scenario({ status: "Thua" }).convert(), /đóng/);
  assert.throws(() => scenario({ rep: reps[1] }).convert());
  assert.throws(() => scenario().convert({}, "dealer"));
  const bad = { ...draft.lines[0], costPrice: 123 };
  assert.throws(() => scenario().convert({ lines: [bad] }));
  const contaminated = {
    ...line,
    costPrice: 123,
    parts: [{ sku, qty: 1, buyPrice: 321 }],
  };
  assert.doesNotMatch(
    JSON.stringify(stripCostFields(contaminated)),
    /costPrice|buyPrice/,
  );
  const s = scenario({ lines: [contaminated] });
  s.convert();
  assert.doesNotMatch(
    JSON.stringify([s.delta(), ...crmRelationsIndex(s.db(), day).values()]),
    /costPrice|buyPrice/,
  );
});
