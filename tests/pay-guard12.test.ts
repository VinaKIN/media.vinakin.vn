import { randomUUID } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { blank, initial, change } from "../modules/payroll/logic/catalog";
import { seedBook, reference } from "../modules/payroll/run/book";
import {
  compute,
  progressive,
  grossFromNet,
} from "../modules/payroll/run/calculator";
import { emptyInput } from "../modules/payroll/run/model";
import { validateReferences, bookUsages } from "../modules/payroll/run/session";
test("GĐ2 · giữ mã trong công thức mẫu và bản chụp kỳ, kể cả khi mẫu ngừng áp dụng", () => {
  const book = seedBook(randomUUID);
  const item = { ...blank(), code: "PC_A", name: "Khoản thử" };
  const added = change(initial(), { version: 0, op: { action: "save", item } });
  const removed = change(added, {
    version: 1,
    op: { action: "remove", codes: [item.code] },
  });
  const template = book.templates[0];
  template.columns.push({
    code: "LUONG_CO_BAN",
    label: "Thử",
    show: true,
    formula: "=PC_A*2",
  });
  template.active = false;
  assert.throws(
    () => validateReferences(removed, book, added),
    /Mẫu bảng lương/,
  );
  const period = book.periods[0];
  period.layout = structuredClone(template);
  template.columns.pop();
  assert(bookUsages(book, item.code).includes("Bảng lương " + period.name));
  assert.throws(() => validateReferences(removed, book, added), /Bảng lương/);
});
test("Đối chiếu hàm tính có sẵn bằng số minh họa ở mục 8", () => {
  for (const [income, tax] of [
    [20000000, 1500000],
    [30000000, 2500000],
    [100000000, 20500000],
  ])
    assert.equal(progressive(income, reference).tax, tax);
  for (const [net, gross] of [
    [27500000, 30000000],
    [51500000, 60000000],
    [79500000, 100000000],
  ])
    assert.equal(grossFromNet(net, reference), gross);
  const b = seedBook(randomUUID),
    person = {
      ...b.people[0],
      salary: 60000000,
      base: 60000000,
      insured: true,
    };
  const result = compute(
    person,
    { ...emptyInput(person.id), days: 26 },
    26,
    reference,
    b.templates[0],
    initial().items,
  );
  assert.equal(result.insParts[0], 4048000);
});
