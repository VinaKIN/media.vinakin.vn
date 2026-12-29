import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import { profile } from "../lib/crm/journey";
import { scope } from "../lib/crm/sales-store";
import type { DB } from "../lib/crm/sales-model";

const db = seedAll(demoNow);
const dealer = db["KH-105"];
const deal = db["CH-242"];
const quote = db["BG-122"];

test("Đại lý · BG-122 mới gửi phải dừng ở Báo giá, chưa tới Đơn hàng", () => {
  const { sale } = profile(db, dealer, deal);
  assert.equal(sale.labels[sale.at], "Báo giá");
  assert.equal(profile(db, dealer, deal).orders.length, 0);
});

test("Đại lý · đồng ý rồi mới lập đơn, xác nhận mới theo dõi giao, hủy quay về chứng từ còn hiệu lực", () => {
  const accepted: DB = { ...db, [quote.id]: { ...quote, status: "Đồng ý" } };
  assert.equal(profile(accepted, dealer, deal).sale.at, 3);
  const step = (status: string) =>
    profile(
      {
        ...db,
        "DH-TEST": {
          ...db["ĐH-H008"],
          id: "DH-TEST",
          customer: dealer.id,
          deal: deal.id,
          status,
        },
      },
      dealer,
      deal,
    ).sale.at;
  assert.equal(step("Nháp"), 3);
  assert.equal(step("Đã xác nhận"), 4);
  assert.equal(step("Giao một phần"), 4);
  assert.equal(step("Đã giao"), 5);
  assert.equal(step("Đã hủy"), 2);
});

test("Q134 · không dùng đơn không gắn cơ hội khi mã được chọn sai hay đã bị thu hồi", () => {
  const customer = db["KHM-01"];
  assert.ok(profile(db, customer).orders.length > 0);
  const wrong = profile(db, customer, deal);
  assert.equal(wrong.orders.length, 0);
  assert.equal(wrong.sale.at, -1);
  const revoked = profile(scope(db, "sale"), db["KH-108"], db["CH-249"]);
  assert.equal(revoked.buyer.at, -1);
  assert.equal(revoked.marketing.at, -1);
  assert.equal(revoked.link, undefined);
});

test("Hồ sơ · chỉ liệt kê hoạt động và chứng từ của cơ hội đang xem", () => {
  const c = db["KH-108"];
  const current = profile(db, c, db["CH-249"]);
  assert.deepEqual(current.activities.map((a) => a.id).sort(), [
    "HD-007",
    "HD-017",
  ]);
  assert.equal(current.link?.id, "TN-073");
  const previous = profile(db, c, db["CH-H001"]);
  assert.equal(previous.activities.length, 0);
  assert.equal(previous.link, undefined);
  for (const item of [...previous.quotes, ...previous.orderHistory]) {
    assert.equal(item.deal, "CH-H001");
  }
});

test("Báo giá · bản đã gửi mới hơn thay thế đồng ý cũ trong cùng bộ báo giá", () => {
  const accepted = {
    ...quote,
    status: "Đồng ý",
    series: "BG-TEST",
    version: 1,
  };
  const revision = { ...quote, id: "BG-TEST-2", series: "BG-TEST", version: 2 };
  const path = profile(
    { ...db, [accepted.id]: accepted, [revision.id]: revision },
    dealer,
    deal,
  );
  assert.equal(path.sale.labels[path.sale.at], "Báo giá");
  assert.equal(path.buyer.labels[path.buyer.at], "Nhận báo giá");
});

test("Q33 · đồng ý liên hệ không thay cho xác nhận chuyển đại lý", () => {
  const home = profile(db, db["KH-103"], db["CH-250"]);
  assert.equal(home.link?.id, "TN-074");
  assert.equal(home.sale.labels[home.sale.at], "Gọi xác nhận");
  const call = {
    ...db["HD-007"],
    customer: "KH-103",
    deal: "CH-250",
    status: "Hoàn thành",
  };
  const next = profile({ ...db, [call.id]: call }, db["KH-103"], db["CH-250"]);
  assert.equal(next.sale.labels[next.sale.at], "Xin đồng ý");
});
