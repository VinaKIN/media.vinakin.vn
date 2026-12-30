import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { project, seedBook } from "../modules/payroll/run/book";
import {
  matchPeriod,
  annualSummary,
  differences,
  late,
  sameScopeBudget,
  previous,
  effectiveSlips,
  figures,
  vnDay,
} from "../modules/payroll/logic/overview";
const sample = () => project(seedBook(randomUUID), "employee");
test("F16 · tìm T11, tháng có số 0, tên kỳ và ngày đảo thứ tự", () => {
  const [c] = sample().periods;
  for (const q of [
    "T11",
    "11/2026",
    "tháng 11",
    "2026-11",
    "T11/2026",
    "luong thang 11",
    " 11 ",
  ])
    assert.ok(matchPeriod(c, q), q);
  for (const q of ["T1", "11/2025", "12/2026", "T12"])
    assert.equal(matchPeriod(c, q), false);
  assert.ok(matchPeriod(sample().periods[2], "2026-9"));
});
test("Q77 · hạn xác nhận theo ngày Việt Nam, không đổi trạng thái phiếu", () => {
  const s = sample().periods[0].slips[0];
  assert.equal(late(s, vnDay(new Date("2026-11-30T16:59:59Z"))), false);
  assert.equal(late(s, vnDay(new Date("2026-11-30T17:00:00Z"))), true);
  assert.equal(late({ ...s, state: "Đã xác nhận" }, "2026-12-01"), false);
  assert.equal(late({ ...s, obsolete: true }, "2026-12-01"), false);
});
test("Q78 · tách sau thuế khỏi thực nhận, ứng không trừ hai lần", () => {
  const [c, b] = sample().periods;
  const r = {
    ...c.rows[0],
    gross: 20800000,
    tax: 900000,
    insurance: 1200000,
    deduct: 2200000,
    net: 18100000,
    input: { ...c.rows[0].input, advance: 500000 },
  };
  assert.deepEqual(figures(r), {
    post: 18700000,
    extra: 100000,
    advance: 500000,
  });
  const before = {
    ...b.rows[0],
    gross: 19600000,
    tax: 700000,
    insurance: 1200000,
    deduct: 2000000,
    net: 16600000,
    input: { ...b.rows[0].input, advance: 1000000 },
  };
  const change = differences(r, before);
  assert.equal(
    change.reduce((a, v) => a + v.value, 0),
    1500000,
  );
  assert.equal(change.find((v) => v.label === "Tạm ứng")?.value, 500000);
});
test("F16 · loại phiếu cũ, hẹn giờ, đã xóa, tránh nhân đôi tháng điều chỉnh", () => {
  const [c, b, a] = sample().periods;
  const edit = { ...c, id: "new", adjusts: c.id };
  const list = effectiveSlips([edit, c, b, { ...a, deleted: true }]);
  assert.deepEqual(
    list.map((x) => x.id),
    ["new", b.id],
  );
  assert.equal(annualSummary(list)?.net, 69007000);
  assert.equal(
    effectiveSlips([{ ...a, slips: [{ ...a.slips[0], state: "Hẹn giờ" }] }])
      .length,
    0,
  );
  assert.equal(
    effectiveSlips([{ ...a, slips: [{ ...a.slips[0], obsolete: true }] }])
      .length,
    0,
  );
  assert.equal(annualSummary([{ ...b, rows: [] }]), undefined);
  assert.equal(annualSummary([]), undefined);
});
test("F16 · so sánh cùng kỳ con, phạm vi và người, không tự thay tháng thiếu", () => {
  const [c, b, a] = sample().periods;
  assert.equal(previous(c, [c, b, a]), b);
  assert.equal(previous(c, [a]), undefined);
  assert.equal(previous(c, [b, { ...b, id: "extra" }]), undefined);
  assert.equal(previous(c, [{ ...b, seq: 2 }]), undefined);
  assert.equal(
    previous(c, [{ ...b, staff: [], unit: "Công trình" }]),
    undefined,
  );
  assert.equal(
    previous({ ...c, month: "2027-01" }, [{ ...b, month: "2026-12" }])?.month,
    "2026-12",
  );
});
test("Q77 · không trừ chi phí lọc khỏi ngân sách toàn bảng", () => {
  const c = seedBook(randomUUID).periods[1];
  assert.equal(sameScopeBudget(c, "VinaKIN", ""), 160000000);
  assert.equal(sameScopeBudget(c, "VinaKIN", "NV01"), undefined);
  assert.equal(sameScopeBudget(c, "Văn phòng", ""), undefined);
  assert.equal(sameScopeBudget({ ...c, limit: 0 }, "VinaKIN", ""), undefined);
});
