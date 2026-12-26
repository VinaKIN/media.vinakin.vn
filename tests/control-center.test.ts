import test from "node:test";
import assert from "node:assert/strict";
import {
  access,
  cutting,
  decide,
  defaults,
  initialBook,
  price,
  propose,
  reconcile,
  route,
  simulate,
} from "../modules/settings/logic/control";
import { seedAll } from "../lib/crm/sales-seed-web";
import { demoNow } from "../lib/group/demo";
import { empty } from "../lib/crm/sales-model";
import { execute } from "../lib/crm/sales-store";
import { readSheets, writeXlsx } from "../shared/data/logic/sheet";
const start = initialBook(),
  time = "2026-01-01T00:00:00Z";
test("credit escalation is disjunctive, including boundary and missing data", () => {
  assert.equal(route(defaults, 16, 0), "Giám đốc");
  assert.equal(route(defaults, 0, 46), "Giám đốc");
  assert.equal(route(defaults, 15, 45), "Quản lý kinh doanh");
  assert.equal(route(defaults, NaN, 45), "Thiếu dữ liệu");
  assert.equal(route(defaults, 0, 0), "Kiểm tra thường");
});
test("whole pieces, holds, shipping and exact length", () => {
  const tested = cutting(defaults, 5800, false, true);
  assert.deepEqual(
    tested.map((x) => x.ok),
    [false, false, true, false],
  );
  assert.equal(tested[2].left, 196);
  assert.ok(cutting(defaults, 5800, true, true).every((x) => !x.ok));
  assert.ok(cutting(defaults, 5800, false, false).every((x) => !x.ok));
  assert.equal(cutting(defaults, 6000, false, true)[2].loss, 0);
  assert.equal(cutting(defaults, 5999, false, true)[2].ok, false);
  assert.equal(cutting(defaults, 0, false, true)[2].ok, false);
});
test("roles do not accumulate and offers do not stack", () => {
  assert.match(access("sale", true, "Xuất", true, true), /^Chặn/);
  assert.match(access("manager", true, "Xuất", false, true), /^Chặn/);
  assert.match(access("manager", false, "Xuất", true, true), /^Chặn/);
  assert.match(access("manager", true, "Xuất", true, true), /^Cho phép/);
  assert.match(access("manager", true, "Xem", true, false), /^Chặn/);
  assert.equal(price(defaults, "A", 100000, 5).amount, 94000);
  assert.equal(price(defaults, "B", 100000, 5).amount, 95000);
});
test("review checks ownership, version, independent approval and invalidates parallel drafts", () => {
  const trial = simulate(start, "credit", 16);
  assert.throws(() => simulate(start, "credit", 0));
  assert.throws(() => propose(start, "director", trial, "test", 1, time));
  assert.throws(() =>
    propose(start, "finance", { ...trial, rows: [] }, "test", 1, time),
  );
  const book = propose(start, "finance", trial, "test", 1, time);
  assert.throws(() => propose(book, "finance", trial, "test", 1, time));
  assert.throws(() => decide(book, 1, "finance", true, "ok", 1, time));
  const two = propose(
    book,
    "warehouse",
    simulate(book, "kerf", 5),
    "test",
    1,
    time,
  );
  const next = decide(two, 1, "director", true, "ok", 1, time);
  assert.equal(next.config.credit, 16);
  assert.equal(next.version, 2);
  assert.equal(book.version, 1);
  assert.equal(next.requests[0].status, "Hết hiệu lực");
  assert.throws(() => decide(next, 1, "director", true, "ok", 1, time));
  assert.throws(() => decide(next, 2, "director", true, "ok", 1, time));
  assert.throws(() => propose(next, "finance", trial, "test", 1, time));
  assert.equal(decide(two, 1, "director", false, "stop", 1, time).version, 1);
});
test("company changes require a fresh payment proposal and preserve the old letterhead", () => {
  const book = propose(
    start,
    "finance",
    simulate(start, "bank", 2),
    "test",
    1,
    time,
  );
  assert.throws(() => decide(book, 1, "director", true, "ok", 2, time));
  const base = seedAll(demoNow);
  const company = {
    name: "Công ty mẫu",
    phone: "",
    email: "",
    address: "",
    footer: "",
    taxId: "",
    bank: "Tài khoản mẫu B",
  };
  const cmd = { action: "save" as const, id: "settings", data: { company } };
  assert.throws(() => execute(base, empty(), "director", cmd, demoNow));
  const accepted = {
    ...cmd,
    bankRequest: {
      proposedBy: "finance" as const,
      target: company.bank,
      fromVersion: 1,
      id: 1,
    },
  };
  assert.throws(() => execute(base, empty(), "manager", accepted, demoNow));
  const next = execute(base, empty(), "director", accepted, demoNow);
  assert.equal(next.rows.settings.companyVersion, 2);
  assert.deepEqual(
    next.rows.settings.originalCompany,
    base.settings.company ?? null,
  );
  const after = execute(
    base,
    next,
    "director",
    { ...cmd, data: { company: { ...company, address: "Mẫu 2" } } },
    demoNow,
  );
  assert.equal(after.rows.settings.companyVersion, 3);
  assert.deepEqual(
    after.rows.settings.originalCompany,
    base.settings.company ?? null,
  );
});
test("catalog checks duplicates across batches, file and trash including names", () => {
  const entries = ["al-a", "K2", "k2", "K3", "K4", "K5"].map((code, i) => ({
    code,
    name: i === 4 ? start.catalog[1].name : "N" + i,
    unit: "Cây",
  }));
  const results = reconcile(entries, start.catalog);
  assert.deepEqual(
    results.map((r) => r.status),
    [
      "Đã có mã",
      "Trùng trong tệp",
      "Trùng trong tệp",
      "Hợp lệ",
      "Nghi trùng tên",
      "Hợp lệ",
    ],
  );
  assert.equal(
    reconcile([entries[3]], [...start.catalog, entries[3]])[0].status,
    "Đã có mã",
  );
});
test("5,000 synthetic Excel rows round trip and reconcile", async () => {
  const sheet = Array.from({ length: 5000 }, (_, i) => [
    "A" + i,
    "Mẫu " + i,
    "Cây",
  ]);
  const file = writeXlsx([
    { name: "Danh mục", rows: [["Mã", "Tên", "Đơn vị"], ...sheet] },
  ]);
  const data = await readSheets("test.xlsx", file.buffer);
  const items = data[0].rows
    .slice(1)
    .map(([code, name, unit]) => ({ code, name, unit }));
  assert.equal(
    reconcile(items, []).filter((r) => r.status === "Hợp lệ").length,
    5000,
  );
});
