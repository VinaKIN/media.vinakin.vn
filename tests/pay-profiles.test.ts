import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { apply, seedBook } from "../modules/payroll/run/book";
import { initial } from "../modules/payroll/logic/catalog";
import { profiles, profilesSheet } from "../modules/payroll/run/profiles";
import { parseSheet } from "../modules/payroll/run/ledger";

test("Nhập hồ sơ theo mã, bảo toàn kỳ đã chốt và chặn cập nhật một phần", () => {
  const b = seedBook(randomUUID),
    catalog = initial(),
    at = "2026-12-28T03:00:00.000Z";
  const input = profiles(profilesSheet(b.people));
  assert.deepEqual(input, b.people);
  input[0].email = "test@example.test";
  input[1].active = false;
  assert.throws(
    () =>
      apply(
        b,
        "finance",
        { op: "profiles", data: input },
        catalog,
        at,
        randomUUID,
      ),
    /kỳ mở/,
  );
  assert.equal(b.people[0].email, "nv01@example.test");
  input[1].active = true;
  const n = apply(
    b,
    "finance",
    { op: "profiles", data: input },
    catalog,
    at,
    randomUUID,
  );
  assert.equal(n.periods[0].staff[0].email, "test@example.test");
  assert.equal(n.periods[1].staff[0].email, "nv01@example.test");
  assert.throws(() =>
    apply(b, "hr", { op: "profiles", data: input }, catalog, at, randomUUID),
  );
  assert.throws(() => profiles(profilesSheet([input[0], input[0]])));
  assert.throws(() =>
    profiles(profilesSheet([{ ...input[0], email: "invalid" }])),
  );
});
test("Nhận đủ 200 dòng công khi đọc tệp, cột đảo thứ tự, không chấp nhận dòng dư", () => {
  const b = seedBook(randomUUID),
    c = b.periods[0];
  c.inputs = Array.from({ length: 200 }, (_, i) => ({
    ...c.inputs[0],
    id: "NV" + i,
  }));
  const text = [
    "Ngày công\tMã nhân viên",
    ...c.inputs.map((x) => '"24,25"\t"' + x.id + '"'),
  ].join("\n");
  const lines = parseSheet(text, c, "hr");
  assert.equal(lines.length, 200);
  assert.equal(lines[198].days, 24.25);
  assert.throws(() => parseSheet(text + "\n20\tNV200", c, "hr"));
});
test("Bảng mới theo vị trí và hợp đồng, không mang theo công hay khoản ứng", () => {
  const b = seedBook(randomUUID);
  const n = apply(
    b,
    "finance",
    {
      op: "create",
      month: "2027-01",
      seq: 1,
      name: "Kinh doanh",
      unit: "VinaKIN",
      kind: "Chi tiết",
      template: "T1",
      standard: 26,
      report: true,
      adjusts: "",
      job: "Kinh doanh",
      contract: "Chính thức",
    },
    initial(),
    "2026-12-28T03:00:00.000Z",
    randomUUID,
  );
  assert.equal(n.periods[0].staff.length, 1);
  assert.equal(n.periods[0].inputs[0].days, 0);
  assert.equal(n.periods[0].inputs[0].advance, 0);
});
