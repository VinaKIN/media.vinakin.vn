import test from "node:test";
import assert from "node:assert/strict";
import { demoNow } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";
import { scope } from "../lib/crm/sales-store";
import { list, type Row, type DB } from "../lib/crm/sales-model";
import { total } from "../lib/crm/sales-calc";
import {
  documentVersion,
  documentImpact,
} from "../modules/settings/logic/documentImpact";
import {
  acknowledge,
  creditImpact,
  policyAt,
  replay,
  reviewScope,
  sameResult,
  scopes,
} from "../modules/settings/logic/impact";
import {
  decide,
  defaults,
  initialBook,
  keys,
  propose,
  rules,
  simulate,
  type Book,
  type Rule,
} from "../modules/settings/logic/control";
const db = seedAll(demoNow);
const order = list(db, "order")[0];
const draft: Row = {
  ...order,
  id: "DH-TEST",
  active: true,
  status: "Nháp",
  reservation: undefined,
  companyVersion: undefined,
  company: undefined,
  release: undefined,
  creditApproval: undefined,
  creator: "sale",
};
const old = {
  name: "Mẫu cũ",
  phone: "",
  email: "",
  address: "",
  taxId: "",
  bank: "",
  footer: "",
};
const latest = { ...old, name: "Mẫu mới" };
const settings = {
  ...db.settings,
  company: latest,
  companyVersion: 3,
  originalCompany: old,
};
function approved(b: Book, k: Rule, to: number) {
  const next = propose(
    b,
    rules[k].owner,
    simulate(b, k, to),
    "Đối chiếu",
    1,
    demoNow,
  );
  return decide(
    next,
    next.requests[0].id,
    "director",
    true,
    "Đã kiểm tra",
    1,
    demoNow,
  );
}
test("F20 · Phân loại theo chính phiên bản mẫu in kể cả giao một phần và mẫu gốc chưa khai báo", () => {
  for (const status of [
    "Đã xác nhận",
    "Đang giao",
    "Giao một phần",
    "Đã giao",
  ]) {
    const r = { ...draft, status };
    assert.equal(documentVersion(r, settings).company, old);
    assert.equal(
      documentVersion(r, { ...settings, originalCompany: null }).company,
      undefined,
    );
    assert.equal(
      documentVersion({ ...r, companyVersion: 2, company: old }, settings)
        .version,
      2,
    );
    assert.equal(
      documentVersion({ ...r, companyVersion: 2 }, settings).company,
      undefined,
    );
  }
  assert.equal(documentVersion(draft, settings).company, latest);
  assert.equal(
    documentVersion({ ...draft, kind: "quote", sent: "2026-01-01" }, settings)
      .company,
    old,
  );
});
test("F20 · Không đếm trùng, không tính hồ sơ trong thùng rác, không tính báo giá vào tài khoản", () => {
  const quote: Row = { ...draft, kind: "quote", id: "BG", sent: undefined };
  const rows: Row[] = [
    draft,
    draft,
    quote,
    { ...draft, id: "A", status: "Đã hủy" },
    { ...draft, id: "B", status: "Giao một phần" },
    { ...draft, id: "C", deleted: { at: "2026-01-02", by: "director" } },
    { ...quote, id: "D", sent: "2026-01-01" },
  ];
  const summary = documentImpact(rows, settings);
  assert.deepEqual(summary.count, { review: 2, fixed: 2, closed: 1 });
  assert.deepEqual(summary.byKind, { quote: 1, order: 1 });
  assert.deepEqual(documentImpact(rows, settings, "bank").count, {
    review: 1,
    fixed: 1,
    closed: 1,
  });
  const mine = scope(db, "sale");
  for (const row of documentImpact(Object.values(mine), settings).rows)
    assert.ok(mine[row.id]);
  assert.equal(documentImpact([], settings).rows.length, 0);
});
test("F20 · Kiểm lại sáu quy định theo phiên bản lúc trình, không thay đổi phiếu cũ", () => {
  let b = initialBook();
  for (const k of keys)
    b = approved(
      b,
      k,
      b.config[k] === rules[k].max ? b.config[k] - 1 : b.config[k] + 1,
    );
  assert.deepEqual(policyAt(b, 1), defaults);
  const before = structuredClone(b);
  for (const t of b.requests) assert.ok(sameResult(t.comparison, replay(b, t)));
  assert.deepEqual(b, before);
  for (const scope of scopes)
    assert.equal(reviewScope(b, scope, "Tài khoản mẫu A").pending, true);
  const synced = acknowledge(b, "admin", "Công nợ", undefined, b.version);
  assert.equal(synced.received["Công nợ"], 3);
  assert.equal(synced.received["Kho"], 1);
  assert.throws(() =>
    acknowledge(synced, "admin", "Công nợ", undefined, b.version),
  );
  assert.throws(() => acknowledge(b, "sale", "Kho", undefined, b.version));
  assert.throws(() =>
    acknowledge(b, "director", "Kho", undefined, b.version - 1),
  );
  assert.throws(() =>
    acknowledge(b, "director", "Mẫu in", "Tài khoản mẫu B", b.version),
  );
});
test("F20 · Bằng chứng sai chặn duyệt và đối soát, phiếu cũ chưa lưu kết quả vẫn đọc được", () => {
  const b = initialBook(),
    p = propose(
      b,
      "finance",
      simulate(b, "credit", 16),
      "Kiểm tra",
      1,
      demoNow,
    );
  p.requests[0].comparison![0].value = "Khác";
  assert.throws(() =>
    decide(p, 1, "director", true, "Đã kiểm tra", 1, demoNow),
  );
  const approvedBook = approved(b, "credit", 16),
    t = approvedBook.requests[0];
  t.comparison![0].value = "Khác";
  assert.throws(() =>
    acknowledge(approvedBook, "director", "Công nợ", undefined, 2),
  );
  delete t.comparison;
  assert.equal(
    reviewScope(approvedBook, "Công nợ", undefined).problems.length,
    0,
  );
  approvedBook.config.credit = 17;
  assert.throws(() =>
    acknowledge(approvedBook, "director", "Công nợ", undefined, 2),
  );
});
test("F20 · Đối chiếu từng đơn chưa xuất, không tự duyệt, không ghi ngược vào CRM", () => {
  const amount = total(draft);
  assert.ok(amount > 0);
  const customer = {
    ...db[draft.customer!],
    credit: Math.round(amount / 1.16),
  };
  const data: DB = {
    settings,
    [customer.id]: customer,
    [draft.id]: draft,
    DK: { ...draft, id: "DK", creator: "manager" },
    DH: { ...draft, id: "DH", status: "Đã hủy" },
    DG: { ...draft, id: "DG", status: "Giao một phần" },
  };
  const original = structuredClone(data);
  const result = creditImpact(data, "2026-12-01", defaults, "credit", 17);
  assert.deepEqual(
    result.map((x) => [x.id, x.old, x.value]),
    [
      [draft.id, "Giám đốc", "Quản lý kinh doanh"],
      ["DK", "Giám đốc", "Giám đốc"],
    ],
  );
  assert.deepEqual(data, original);
  const missing = {
    ...data,
    [customer.id]: { ...customer, credit: undefined },
  };
  assert.equal(
    creditImpact(missing, "2026-12-01", defaults, "credit", 17)[0].value,
    "Chưa có hạn mức",
  );
});
