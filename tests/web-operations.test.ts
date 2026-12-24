import assert from "node:assert/strict";
import test from "node:test";
import { affectedOrders, availableBy, receiveLot, releaseOrder, reserve, type Lot } from "../lib/web/inbound";
import { duplicateSites } from "../lib/web/sites";
import { close, demoPolicy, momentum, noticeFor, policyAt, rankOf, standing } from "../lib/web/tier";

const lot: Lot = {
  id: "L1",
  warehouse: "Hà Nội",
  eta: "2027-01-10",
  status: "Đã đặt",
  lines: [{ sku: "A", qty: 200, received: 0 }],
};
const want = (order: string, qty: number, at: string) => ({ order, sku: "A", warehouse: "Hà Nội", qty, at });

test("H1 giữ trên lô và nhập một phần", () => {
  const { holds } = reserve([lot], [], [want("DH1", 50, "2026-12-22")]);
  const empty = { physical: 0, reserved: 0 };
  assert.equal(availableBy("2027-01-10", "A", "Hà Nội", empty, [lot], holds).total, 150);
  assert.equal(availableBy("2027-01-09", "A", "Hà Nội", empty, [lot], holds).total, 0);
  const r = receiveLot(lot, "A", 180, empty, holds);
  assert.deepEqual(r.stock, { physical: 180, reserved: 50 });
  const after = availableBy("2027-01-10", "A", "Hà Nội", r.stock, [r.lot], r.holds);
  assert.deepEqual(after, { now: 130, incoming: 20, total: 150 });
  assert.equal(r.lot.status, "Nhập một phần");
  assert.throws(() => receiveLot(r.lot, "A", 21, r.stock, r.holds), /over_receipt/);
});

test("H2 hai đơn không vượt số của lô, hủy trả phần giữ, đổi ngày liệt kê đúng đơn", () => {
  const { holds, short } = reserve(
    [lot],
    [],
    [want("DH2", 150, "2026-12-22T09:00:00Z"), want("DH1", 120, "2026-12-22T08:00:00Z")],
  );
  assert.deepEqual(holds.map((h) => [h.order, h.qty]), [["DH1", 120], ["DH2", 80]]);
  assert.deepEqual(short, [{ order: "DH2", sku: "A", qty: 70 }]);
  assert.deepEqual(affectedOrders(holds, "L1"), ["DH1", "DH2"]);
  assert.deepEqual(affectedOrders(releaseOrder(holds, "DH1"), "L1"), ["DH2"]);
});

const asOf = "2026-12-22";
const ago = (days: number) => new Date(Date.parse(asOf) - days * 864e5).toISOString().slice(0, 10);
const ledger = [
  { date: ago(300), amount: 2e9 },
  { date: ago(100), amount: 1.5e9 },
];

test("R1 hạng, khoảng thiếu và dự báo 90 ngày", () => {
  const s = standing(ledger, asOf, demoPolicy.levels);
  assert.equal(s.revenue, 3.5e9);
  assert.equal(s.rank, 2);
  assert.equal(s.toNext, 2.5e9);
  assert.equal(s.remaining, 1.5e9);
  assert.equal(s.expectedRank, 1);
  assert.equal(s.toKeep, 1.5e9);
  assert.equal(s.deadline, "2027-02-25");
});

test("R2 đúng ngưỡng, ân hạn, đổi mức không đổi kỳ cũ", () => {
  assert.equal(rankOf(1e9, demoPolicy.levels), 1);
  assert.equal(rankOf(1e9 - 1, demoPolicy.levels), 0);
  assert.deepEqual(close(1, 2, asOf, 30), { rank: 2 });
  assert.deepEqual(close(2, 1, asOf), { rank: 1 });
  assert.deepEqual(close(2, 1, asOf, 30), { rank: 2, pending: { rank: 1, from: "2027-01-21" } });
  const history = [demoPolicy, { from: "2027-01-01", levels: [2e9, 4e9, 8e9] as [number, number, number] }];
  assert.equal(policyAt(history, asOf).levels[0], 1e9);
  assert.equal(policyAt(history, "2027-02-01").levels[0], 2e9);
});

test("đại lý có đà và thông báo theo đồng ý", () => {
  const e = (date: string, amount: number) => ({ date, amount });
  assert.equal(momentum([e("2026-07-10", 100), e("2026-10-10", 60), e("2026-12-10", 60)], asOf), "momentum");
  assert.equal(momentum([e("2026-07-10", 100), e("2026-12-10", 500)], asOf), "none");
  assert.equal(momentum([e("2026-12-10", 500)], asOf), "new");
  const s = standing(ledger, asOf, demoPolicy.levels);
  assert.equal(noticeFor({ name: "Đại lý giả định", consents: [] }, s).eligible, false);
  const ok = noticeFor(
    {
      name: "Đại lý giả định",
      consents: [{ purpose: "dealer_notice", granted: true, at: "2026-12-01T00:00:00Z" }],
    },
    s,
  );
  assert.ok(ok.eligible && ok.text.includes("2.500.000.000 đ") && ok.text.includes("25/02/2027"));
});

test("P1 cảnh báo trùng chỉ trả mã và lý do", () => {
  const site = { id: "1", name: "Nhà anh An Lâm", province: "Hà Nội", address: "Số 1, Phố Giả Định" };
  const out = duplicateSites(site, [
    { id: "2", name: "Khác", province: "Huế", address: "so 1 pho gia dinh" },
    { id: "3", name: "nhà anh an lâm", province: "Hà Nội" },
    { id: "4", name: "nhà anh an lâm", province: "Huế" },
  ]);
  assert.deepEqual(out, [
    { id: "2", reasons: ["address"] },
    { id: "3", reasons: ["name"] },
  ]);
});
