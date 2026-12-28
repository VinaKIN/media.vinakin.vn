import test from "node:test";
import assert from "node:assert/strict";
import { seedAll } from "../lib/crm/sales-seed-web";
import { demoNow } from "../lib/group/demo";
import { scope } from "../lib/crm/sales-store";
import { list, type DB } from "../lib/crm/sales-model";
import {
  buckets,
  profile,
  attention,
  customerPath,
  marketingStep,
  customerDeals,
} from "../lib/crm/journey";
const db = seedAll(demoNow),
  today = "2026-12-18",
  customer = db["KH-108"],
  deal = db["CH-249"];
test("Tổng quan có đúng 10 bước, kết quả độc lập, mỗi cơ hội đếm đúng một lần", () => {
  const sales = buckets(db, today, demoNow, false);
  assert.equal(sales.length, 12);
  const rows = sales.flatMap((s) => s.rows);
  assert.equal(rows.length, 60);
  assert.equal(new Set(rows.map((r) => r.id)).size, 60);
  assert.equal(sales.slice(0, 10).flatMap((s) => s.rows).length, 12);
  assert.ok(sales[1].rows.includes(deal));
  assert.equal(
    buckets({ [deal.id]: deal }, today, demoNow, false)[1].amount,
    320000000,
  );
  const leads = buckets(db, today, demoNow, true);
  assert.equal(leads.length, 7);
  assert.equal(leads.flatMap((b) => b.rows).length, 104);
});
test("Phạm vi Sale và đại lý áp dụng trước khi gom nhóm, không dò bằng mã", () => {
  const limited = scope(db, "sale");
  for (const marketing of [false, true]) {
    const rows = buckets(limited, today, demoNow, marketing).flatMap(
      (s) => s.rows,
    );
    assert.ok(rows.every((r) => limited[r.id] && r.rep));
    assert.ok(rows.length < list(db, marketing ? "lead" : "deal").length);
    assert.equal(
      buckets(scope(db, "dealer"), today, demoNow, marketing).flatMap(
        (s) => s.rows,
      ).length,
      0,
    );
  }
  assert.ok(!customerDeals(limited, customer).length);
});
test("KH-108 mở đúng CH-249, không dùng đơn đã giao của lần mua trước", () => {
  const deals = customerDeals(db, customer);
  assert.equal(deals[0]?.id, "CH-249");
  const path = profile(db, customer, deal);
  assert.equal(path.sale.labels.length, 10);
  assert.equal(path.sale.at, 1);
  assert.ok(path.buyer.at < 4);
  assert.equal(path.marketing.at, 5);
  assert.ok(customerPath(db, customer).length >= 6);
  assert.equal(profile(db, customer, undefined).sale.at, -1);
});
test("Q31: không coi chủ đầu tư là chủ nhà nếu chưa có căn cứ", () => {
  assert.equal(
    customerPath(db, { ...customer, group: "Đại lý" })[1],
    "Kiểm tồn",
  );
  assert.equal(
    customerPath(db, { ...customer, group: "Chủ đầu tư", legal: "Công ty" })
      .length,
    10,
  );
  assert.equal(
    customerPath(db, { ...customer, group: "Chủ nhà" })[3],
    "Chuyển đại lý",
  );
});
test("Hồ sơ và cảnh báo theo đúng khách, không bịa giải quyết hoặc giao hàng", () => {
  const a = attention(db, customer, today);
  assert.ok(a.some((x) => x.title.includes("thiếu thông tin")));
  assert.ok(a.some((x) => x.title.includes("quá hạn")));
  assert.ok(
    !attention(db, customer, today, deal).some(
      (x) => x.row.kind === "order" && x.row.deal !== deal.id,
    ),
  );
  assert.ok(!attention({}, customer, today).length);
});
test("Lead trùng không tự bàn giao, đo kết quả khi cơ hội kết thúc", () => {
  const lead = list(db, "lead").find((r) => r.deal === deal.id)!;
  assert.equal(marketingStep(db, lead), 5);
  const done: DB = { ...db, [deal.id]: { ...deal, status: "Thua" } };
  assert.equal(marketingStep(done, lead), 6);
  assert.equal(
    marketingStep(db, { ...lead, deal: undefined, status: "Đủ điều kiện" }),
    4,
  );
});
test("Hạn giao riêng với lịch hàng về và hạn thu, đúng hạn chưa trễ", () => {
  const order = list(db, "order").find((o) => o.customer === customer.id)!;
  const hasAlert = (deadline: string, status: string) => {
    const changed = {
      ...db,
      [order.id]: {
        ...order,
        status,
        eta: "2026-11-10",
        due: "2026-11-11",
        deadline,
      },
    };
    return attention(changed, customer, today).some(
      (a) => a.row.id === order.id && a.title === "Đơn hàng chậm giao",
    );
  };
  assert.equal(hasAlert(today, "Đã xác nhận"), false);
  assert.equal(hasAlert("2026-12-17", "Đã xác nhận"), true);
  assert.equal(hasAlert("2026-12-17", "Đã giao"), false);
  assert.equal(hasAlert("2026-12-17", "Đã hủy"), false);
});
