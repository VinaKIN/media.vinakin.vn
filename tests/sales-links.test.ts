import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SalesProvider } from "../components/crm/useSales";
import { Orders } from "../components/crm/Orders";
import { Quotes } from "../components/crm/Quotes";
import Catalog from "../components/crm/Catalog";
import { demoNow } from "../lib/group/demo";
import {
  debt,
  inventory,
  localDay,
  makeLine,
  plus,
  signals,
  stats,
  sum,
  total,
} from "../lib/crm/sales-calc";
import {
  empty,
  list,
  type DB,
  type Row,
} from "../lib/crm/sales-model";
import { seed } from "../lib/crm/sales-seed";
import {
  execute,
  writeChanges,
  scope,
  loadChanges,
  type Command,
} from "../lib/crm/sales-store";

const base = seed(demoNow),
  today = localDay(demoNow);

test("02e Đổi người không chuyển quyền chỉnh sửa lịch sử đã ghi doanh số", () => {
  const s = session();
  s.go("KH-108", "assign", "manager", { rep: "Hoàng Anh" });
  assert.throws(() => s.go("ĐH-1208", "dispatch", "sale"));
  assert.throws(() => s.go("ĐH-1208", "ship", "sale", { qty: 1, index: 0 }));
});
test("Bản lưu cũ không cần các trường mới, thẻ khác không ghi đè, bấm lặp không nhân đơn", () => {
  const old = JSON.stringify({
    revision: 1,
    rows: { "KH-104": base["KH-104"] },
    log: [],
  });
  const first = loadChanges(old),
    second = loadChanges(old);
  assert.ok(first && second);
  let raw = old;
  const store = {
    getItem: () => raw,
    setItem: (k: string, v: string) => {
      raw = v;
    },
    removeItem: () => {
      throw Error("Không xóa");
    },
  };
  const cmd: Command = { action: "assign", id: "KH-104", rep: "Hoàng Anh" };
  writeChanges(store, old, execute(base, first, "manager", cmd, demoNow));
  assert.throws(
    () =>
      writeChanges(
        store,
        old,
        execute(base, second, "manager", { ...cmd, rep: "Bảo Trâm" }, demoNow),
      ),
    /Thẻ khác/,
  );
  assert.equal(loadChanges(raw)?.rows["KH-104"].rep, "Hoàng Anh");
  const s = pipeline();
  assert.throws(() =>
    s.go("DH-Y", "save", "sale", { data: { ...fields, quote } }),
  );
  assert.equal(
    list(s.read(), "order").filter((x) => x.quote === quote).length,
    1,
  );
});
test("T4 bổ sung: đơn thiếu tồn vẫn giữ đúng tồn thực sau khi duyệt ngoại lệ", () => {
  const s = session();
  const qty = 500;
  s.go(order, "save", "sale", {
    data: { ...fields, lines: [makeLine(base["SP-04"], qty, today)] },
  });
  assert.equal(total(s.read()[order]), 1_080_000_000);
  assert.throws(() => s.go(order, "confirm", "sale"), /Thiếu hàng/);
  s.go(order, "save", "sale", { data: { eta: plus(today, 3) } });
  assert.throws(() => s.go(order, "confirm", "sale"), /ngoại lệ/);
  // Q61: this far over the limit is the director's decision.
  s.go(order, "approveCredit", "director", {
    reason: "Duyệt theo kế hoạch thu tiền",
  });
  s.go(order, "confirm", "sale");
  // Q60: asked for by sales, agreed by accounting.
  s.go(order, "askRelease", "sale");
  s.go(order, "release", "finance");
  const stock = inventory(s.read())("SP-04", "Hà Nội");
  assert.equal(stock.held, stock.actual);
  assert.equal(stock.available, 0);
  assert.equal(stock.shortage, qty - stock.orders[order]);
  assert.throws(
    () =>
      s.go(order, "ship", "warehouse", { qty: stock.orders[order] + 1, index: 0 }),
    /Thiếu tồn/,
  );
});
test("03e đổi hạn mức hoặc có khoản quá hạn mới làm mất hiệu lực duyệt cũ", () => {
  const s = session({ ...base, [customer]: { ...base[customer], credit: 1 } });
  s.go(order, "save", "sale", { data: fields });
  // Q61: this far over the limit is the director's decision.
  s.go(order, "approveCredit", "director", { reason });
  s.go(customer, "save", "manager", { data: { credit: 2 } });
  assert.throws(() => s.go(order, "confirm", "sale"), /ngoại lệ/);
  const x = session({
    ...s.read(),
    [customer]: { ...s.read()[customer], credit: 1 },
    "ĐH-1201": { ...base["ĐH-1201"], payments: [], due: plus(today, -1) },
  });
  assert.throws(() => x.go(order, "confirm", "sale"), /ngoại lệ/);
});
test("05c Cơ hội đã đóng từ bản lưu cũ không nhận đồng ý, không cho tạo thêm đơn", () => {
  const s = session({
    ...base,
    "CH-243": { ...base["CH-243"], status: "Thua" },
  });
  assert.throws(() => s.go("BG-123", "agree"), /đóng/);
});
test("07d Cùng khách và đúng ngày cho các hoạt động mẫu, không trộn lịch sử", () => {
  for (const t of list(base, "activity"))
    for (const id of [t.deal, t.order]) {
      if (id)
        assert.ok(base[id].customer === t.customer && base[id].date <= t.date);
    }
});

test("06b hoạt động liên kết hai chiều tới đơn và cơ hội của báo giá", () => {
  for (const [source, id, target, linked] of [
    ["crm-activities", "HD-001", "orders", "ĐH-1204"],
    ["crm-activities", "HD-002", "deals", "CH-243"],
    ["crm-orders", "ĐH-1204", "activities", "HD-001"],
    ["crm-quotes", "BG-123", "activities", "HD-002"],
  ] as const) {
    const markup = page(source, { view: id }).split("<dialog").at(-1)!;
    assert.ok(
      markup.includes(
        'href="/crm/' + target + "?view=" + encodeURIComponent(linked) + '"',
      ),
      id,
    );
  }
});
const customer = "KH-101",
  deal = "CH-251",
  quote = "BG-X",
  order = "DH-X",
  reason = "Khách đổi phương án";
const lines = [makeLine(base["SP-04"], 1, today)];
const fields = {
  kind: "order",
  customer,
  lines,
  warehouse: "Hà Nội",
  receiver: "A",
  address: "HN",
  due: plus(today, 5),
} satisfies Partial<Row>;
function session(initial: DB = base) {
  let delta = empty();
  return {
    go(
      id: string,
      action: Command["action"],
      role: Parameters<typeof execute>[2] = "manager",
      extra: Partial<Command> = {},
    ) {
      delta = execute(initial, delta, role, { id, action, ...extra }, demoNow);
    },
    read: (): DB => ({ ...initial, ...delta.rows }),
    delta: () => delta,
  };
}
const salesDeal: Row = { ...base[deal], step: 7 };
const sent: Row = {
  ...base["BG-121"],
  id: quote,
  series: quote,
  customer,
  deal,
  lines,
  discount: 0,
  status: "Đã gửi",
  until: plus(today, 3),
};
function pipeline() {
  const s = session({ ...base, [deal]: salesDeal, [quote]: sent });
  s.go(quote, "agree", "sale");
  s.go(deal, "move", "sale", { step: 8 });
  s.go(order, "save", "sale", { data: { ...fields, quote } });
  return s;
}
test("01 huỷ đơn mở lại bước 8 trong cùng lần ghi, có thể đặt lại và thắng", () => {
  const s = pipeline();
  s.go(deal, "move", "sale", { step: 9 });
  s.go(order, "confirm", "sale");
  const before = s.delta().revision,
    snapshot = s.read();
  s.go(order, "cancel", "sale", { reason });
  assert.equal(s.read()[deal].status, "Thắng");
  s.go(order, "approveCancel", "manager");
  assert.equal(s.delta().revision, before + 2);
  const d = s.read()[deal];
  assert.deepEqual([d.step, d.status, d.reason], [8, "Đang mở", reason]);
  assert.equal(s.read()[quote].status, "Đồng ý");
  assert.equal(
    inventory(s.read())("SP-04").held,
    inventory(base)("SP-04").held,
  );
  s.go("DH-Y", "save", "sale", { data: { ...fields, quote } });
  s.go(deal, "move", "sale", { step: 9 });
  s.go("DH-Y", "confirm", "sale");
  assert.equal(s.read()[deal].status, "Thắng");
  assert.throws(() => s.go("DH-Y", "confirm", "sale"));
  const two = session({ ...snapshot, Y: { ...snapshot[order], id: "Y" } });
  two.go(order, "cancel", "sale", { reason });
  two.go(order, "approveCancel", "manager");
  assert.equal(two.read()[deal].status, "Thắng");
});

test("02 bàn giao đủ 4 đơn, 1 cơ hội, 6 việc, 560 triệu; doanh số vẫn thuộc người cũ", () => {
  const s = session(),
    id = "KH-104";
  const byRep = (db: DB) =>
    stats(
      list(db, "order").filter((o) => o.rep === "Hoàng Anh"),
      "2026-12",
      today,
      today,
    ).sales;
  s.go(id, "assign", "manager", { rep: "Hoàng Anh", reason });
  const db = s.read(),
    own = scope(db, "sale"),
    rows = Object.values(own).filter((x) => x.customer === id);
  const orders = rows.filter((x) => x.kind === "order");
  assert.deepEqual(
    [
      orders.length,
      rows.filter((x) => x.kind === "deal" && x.status === "Đang mở").length,
      rows.filter((x) => x.kind === "activity").length,
      sum(orders, debt),
    ],
    [4, 1, 6, 560_000_000],
  );
  assert.equal(byRep(db), 1_520_000_000);
  assert.equal(db["ĐH-1204"].rep, base["ĐH-1204"].rep);
  assert.ok(loadChanges(JSON.stringify(s.delta())));
});
test("02b mọi đường đổi người đều thu hồi quyền khách cũ, kể cả sửa thẳng", () => {
  const s = session();
  s.go(customer, "save", "manager", { data: { rep: "Minh Khang" }, reason });
  const db = s.read(),
    seen = scope(db, "sale");
  assert.equal(db[deal].rep, "Minh Khang");
  assert.ok(!seen[deal] && !seen["ĐH-1201"]);
  assert.ok(!Object.values(seen).some((r) => r.customer === customer));
  assert.throws(() => s.go(deal, "save", "sale", { data: { note: "X" } }));
  assert.throws(() => s.go("ĐH-1201", "plan", "sale", { qty: 1, date: today }));
});
test("02c đơn nháp, liên hệ, báo giá đang chờ và việc chưa xong bàn giao cùng khách", () => {
  const s = session();
  for (const id of ["KH-106", "KH-111"]) {
    s.go(id, "assign", "manager", { rep: "Hoàng Anh", reason });
    assert.ok(
      list(s.read(), "contact")
        .filter((c) => c.customer === id)
        .every((c) => c.rep === "Hoàng Anh"),
    );
  }
  for (const id of ["BG-124", "BG-124~2", "ĐH-1209"])
    assert.equal(s.read()[id].rep, "Hoàng Anh", id);
});
test("03 chặn xác nhận đơn có nợ quá hạn hoặc vượt hạn mức, cho lưu nháp", () => {
  for (const [id, credit] of [
    ["KH-104", 500_000_000],
    ["KH-104", undefined],
    [customer, 1],
    [customer, 0],
  ] as const) {
    const s = session({ ...base, [id]: { ...base[id], credit } });
    s.go(order, "save", "manager", { data: { ...fields, customer: id } });
    assert.equal(s.read()[order].status, "Nháp");
    assert.throws(() => s.go(order, "confirm"), /ngoại lệ|hạn mức|quá hạn/i);
  }
});
test("04 không ngừng khách còn nợ hoặc đơn chưa xong", () => {
  for (const id of ["KH-104", "KH-111"])
    assert.throws(
      () => session().go(id, "toggle", "manager", { reason }),
      /nợ|đơn/,
    );
});
test("04b phải xác nhận ngừng bán riêng khi còn đơn, giao đơn cũ không bị chặn", () => {
  const s = session();
  assert.throws(
    () => s.go("SP-04", "toggle", "manager", { reason }),
    /đơn|ngừng bán/,
  );
  s.go("SP-04", "toggle", "manager", { reason, confirmStop: true });
  assert.equal(s.read()["SP-04"].active, false);
  s.go("ĐH-1208", "ship", "warehouse", { index: 0, qty: 1 });
  assert.equal(s.read()["ĐH-1208"].lines![0].delivered, 1);
});
test("05 đóng thua khóa cả bản đã gửi và bản chờ, mở lại cần phiên bản mới", () => {
  for (const [d, q] of [
    ["CH-243", "BG-123"],
    ["CH-244", "BG-124"],
  ]) {
    const s = session();
    s.go(d, "lose", "manager", { reason: "Giá" });
    for (const x of list(s.read(), "quote").filter((r) => r.deal === d))
      assert.deepEqual([x.status, x.reason], ["Từ chối", "Cơ hội đã đóng"]);
    assert.throws(() => s.go(q, "agree"));
    assert.throws(() => s.go(q, "version"));
    s.go(d, "reopen", "manager", { reason });
    assert.throws(() => s.go(q, "agree"));
    s.go(q, "version");
    assert.ok(
      list(s.read(), "quote").some(
        (x) => x.deal === d && x.status === "Nháp" && !x.reason,
      ),
    );
  }
});
test("05b báo giá có đơn hiệu lực không cho tạo bản mới và nêu mã đơn", () => {
  const s = pipeline();
  assert.throws(() => s.go(quote, "version"), /DH-X/);
});

type Page = Parameters<typeof Catalog>[0]["slug"];
function page(slug: Page, query: Record<string, string>, portable = false) {
  return renderToStaticMarkup(
    createElement(Catalog, {
      slug,
      path: "/crm/" + slug.slice(4),
      query,
      view: query.view,
      portable,
    }),
  );
}
test("06 tên khách trong từng hồ sơ là liên kết đúng đích trên web và tệp", () => {
  for (const portable of [true, false])
    for (const [slug, id] of [
      ["crm-orders", "ĐH-1201"],
      ["crm-quotes", "BG-123"],
      ["crm-contacts", "LH-001"],
      ["crm-deals", deal],
      ["crm-activities", "HD-001"],
    ] as const) {
      const html = page(slug, { view: id }, portable),
        key = base[id].customer!;
      const target =
        (portable ? "#crm-customers" : "/crm/customers") + "?view=" + key;
      assert.ok(html.includes('href="' + target + '"'), slug + " " + target);
    }
});
test("07 việc mẫu giữ 120 bản ghi, có cả đơn và cơ hội cùng khách", () => {
  const tasks = list(base, "activity");
  assert.equal(tasks.length, 120);
  assert.ok(tasks.some((a) => a.deal) && tasks.some((a) => a.order));
  for (const a of tasks)
    for (const k of [a.deal, a.order])
      if (k) assert.equal(base[k].customer, a.customer);
});
test("07b cơ hội không có việc sắp tới vào gợi ý, hết cảnh báo khi thêm việc", () => {
  const db = { ...base };
  for (const t of list(db, "activity")) if (t.deal === deal) delete db[t.id];
  const alerts = () =>
    signals(db, today, inventory(db)).filter(
      (x) => x.record.id === deal && /việc sắp tới/i.test(x.title),
    );
  assert.equal(alerts().length, 1);
  db.X = {
    ...db["HD-001"],
    id: "X",
    customer,
    deal,
    date: plus(today, 1),
    status: "Cần làm",
  };
  assert.equal(alerts().length, 0);
});
test("08 chỉ bước người dùng bấm mới chạy, bước 9 + xác nhận là nguyên tử", () => {
  const s = pipeline();
  assert.equal(s.read()[deal].step, 8);
  s.go(order, "confirm", "sale", { step: 9 });
  assert.equal(s.read()[deal].status, "Thắng");
  assert.equal(s.read()[deal].step, 10);
});
for (const [tag, name] of [
  ["action-create", "Chọn loại hồ sơ"],
  ["action-import", "Chọn loại nhập"],
  ["action-from-customer", "Chọn khách hàng"],
]) {
  test("Thẻ " + tag + " mở đúng bảng chọn", () => {
    assert.ok(page("crm-all", { op: tag }).includes(name));
  });
}

test("03b chỉ cấp trên hợp lệ có lý do được duyệt; thay đổi đơn hoặc tăng nợ phải duyệt lại", () => {
  for (const author of ["sale", "manager"] as const) {
    const approver = author === "sale" ? "manager" : "director";
    const s = session({
      ...base,
      // Q61: 8% over, within what a manager may accept.
      [customer]: { ...base[customer], credit: 2_000_000 },
    });
    s.go(order, "save", author, { data: fields });
    assert.throws(() => s.go(order, "approveCredit", author, { reason }));
    assert.throws(() => s.go(order, "approveCredit", approver));
    assert.throws(() =>
      s.go(order, "approveCredit", author === "sale" ? "director" : "sale", {
        reason,
      }),
    );
    s.go(order, "approveCredit", approver, { reason });
    const snapshot = s.read()[order].creditApproval;
    assert.equal(snapshot?.reason, reason);
    assert.equal(snapshot?.current, 0);
    assert.equal(snapshot?.projected, total(s.read()[order]));
    assert.ok(loadChanges(JSON.stringify(s.delta())));
    s.go(order, "save", author, { data: { address: "Địa chỉ khác" } });
    assert.throws(() => s.go(order, "confirm", author), /ngoại lệ|hạn mức/i);
    s.go(order, "approveCredit", approver, { reason });
    s.go("DH-Z", "save", author, { data: fields });
    s.go("DH-Z", "approveCredit", approver, { reason });
    s.go("DH-Z", "confirm", author);
    assert.throws(() => s.go(order, "confirm", author), /ngoại lệ|hạn mức/i);
    // Q61: the second order goes far over the limit, so the director decides.
    s.go(order, "approveCredit", "director", { reason });
    s.go(order, "confirm", author);
    assert.equal(s.read()[order].status, "Đã xác nhận");
  }
});
test("03c hạn mức bằng đúng đơn được xác nhận, chưa đặt chỉ lưu nháp", () => {
  for (const credit of [undefined, 2_160_000]) {
    const s = session({ ...base, [customer]: { ...base[customer], credit } });
    s.go(order, "save", "sale", { data: fields });
    assert.equal(total(s.read()[order]), 2_160_000);
    if (credit === undefined) assert.throws(() => s.go(order, "confirm", "sale"), /hạn mức/);
    else s.go(order, "confirm", "sale");
  }
});
test("03d báo giá và đơn đều có đủ bốn số trước khi lưu", () => {
  for (const slug of ["crm-quotes", "crm-orders"] as const) {
    const initial = { view: "new", from: "KH-101" };
    assert.match(page(slug, initial), /Chỉ Sale hoặc QLKD/);
    const props: Parameters<typeof SalesProvider>[0] = {
      slug, role: "sale", portable: false, initial,
      children: createElement(slug === "crm-orders" ? Orders : Quotes),
    };
    const html = renderToStaticMarkup(createElement(SalesProvider, props));
    for (const name of ["Nợ hiện tại", "Nợ sau đơn", "Hạn mức", "Nợ quá hạn"])
      assert.ok(html.includes(name), slug + " " + name);
  }
});
test("02d xem trước bàn giao và 04 số hồ sơ còn mở khi ngừng", () => {
  assert.ok(
    page("crm-customers", { view: "KH-104", edit: "1" }).includes("Bàn giao"),
  );
  assert.ok(
    page("crm-customers", { view: "KH-104", op: "toggle" }).includes(
      "Đơn chưa xong",
    ),
  );
});
test("07c chọn hoạt động theo khách qua biểu mẫu; từ chối gắn sai khách", () => {
  const html = page("crm-activities", { view: "new", from: customer });
  for (const field of ["deal", "order"])
    assert.ok(html.includes('<select name="' + field + '"'), field);
  const s = session();
  for (const data of [{ deal: "CH-252" }, { order: "ĐH-1204" }])
    assert.throws(() =>
      s.go("HD-X", "save", "manager", {
        data: { kind: "activity", name: "Gọi", customer, ...data },
      }),
    );
});
test("08b không tự chuyển khi báo giá được đồng ý, xác nhận thất bại không đổi bước", () => {
  const s = session({ ...base, [deal]: salesDeal, [quote]: sent });
  s.go(quote, "agree", "sale");
  assert.equal(s.read()[deal].step, 7);
  s.go(deal, "move", "sale", { step: 8 });
  s.go(order, "save", "sale", { data: { ...fields, quote, receiver: "" } });
  assert.throws(() => s.go(order, "confirm", "sale", { step: 9 }));
  assert.equal(s.read()[deal].step, 8);
});
