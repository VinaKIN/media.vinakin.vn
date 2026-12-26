import test from "node:test";
import assert from "node:assert/strict";
import { type Book, type ImportRow } from "../modules/hr/types";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { annualAccount } from "../modules/hr/logic/ledger";
import { effective } from "../modules/hr/logic/rules";
import { fields, heading, mapHeaders, sourceKeys, mandatory } from "../modules/hr/logic/workbook";
import { names } from "../modules/hr/logic/calendar";
const d = "2026-12-25",
  { hr, employee } = names;
const ctx = (b: Book, actor = hr) => ({ actor, at: d + "T11:00:00+07:00", rev: b.rev, op: "batch" + b.rev });
const item = (sheet: string, values: Record<string, string>): ImportRow => ({ sheet, values, line: 2 });
const upload = (b: Book, rows: ImportRow[], actor = hr) =>
  transition(b, { action: "upload", input: { rows, version: b.rev, mode: "both" } }, ctx(b, actor));
test("7 · ghép đủ 25 nguồn và ghi giờ cũ, mã chấm, phép vào năm chưa có số dư", () => {
  assert.equal(sourceKeys.length, 25);
  for (const k of sourceKeys) {
    const map = mapHeaders(
      k,
      fields(k).map((v) => heading(k, v)),
    );
    assert.ok(
      mandatory(k).every((v) => map[v] >= 0),
      k,
    );
  }
  const b = sample(d),
    ot = item("OT_DAU_KY", { employee, month: "2026-11", hours: "2,5", reason: "Sổ tháng 11" }),
    code = item("MA_CHAM", { employee, code: "000123" });
  const leave = item("SO_DU_PHEP", { employee, year: "2026", balance: "8", reason: "Đã xác nhận" });
  assert.throws(() => upload(b, [ot, leave]));
  assert.throws(() => upload(b, [ot], employee));
  assert.equal(b.priorOT, undefined);
  b.ledger = b.ledger?.filter((x) => x.employee !== employee);
  const n = upload(b, [ot, code, leave]);
  assert.equal(n.priorOT![0].minutes, 150);
  assert.equal(n.employees[0].code, "000123");
  assert.equal(annualAccount(n, n.employees[0], d).remaining, 8);
  assert.equal(upload(n, [ot, code, leave]), n);
  const undo = transition(n, { action: "undoUpload", id: "batch0" }, ctx(n));
  assert.deepEqual(undo.ledger, b.ledger);
  assert.equal(undo.priorOT, undefined);
});
test("7 · bốn nguồn đơn chỉ lưu nháp, không chấm hộ, giữ nguyên mốc công", () => {
  const b = sample(d),
    rows = ["TRE_SOM", "TU_XA", "CAP_NHAT_CONG", "DOI_CA"].map((k, i) =>
      item(k, {
        id: "D" + i,
        employee,
        from: d,
        reason: "Thử nhập",
        kind: "DI_TRE",
        start: "08:00",
        end: "08:10",
        shift: "CA_KHO",
      }),
    );
  const n = upload(b, rows, employee);
  assert.equal(n.forms.filter((f) => f.status === "Nháp").length, 4);
  assert.deepEqual(n.punches, b.punches);
  assert.throws(() => upload(b, rows, hr));
});
test("7 · ngày lễ nhập chờ xác nhận, cột và loại nghỉ dùng bộ kiểm tra khai báo", () => {
  const b = sample(d);
  const items = [
    item("NGAY_LE", { holidayName: "Nghỉ mẫu", from: "2026-12-30", to: "2026-12-30" }),
    item("LOAI_NGHI", { kind: "OM", leaveName: "Nghỉ ốm mẫu", pay: "80" }),
    item("COT_CONG", { sheet: "detail", id: "X1", label: "Giờ tại điểm", formula: "minutes/60" }),
  ];
  const n = upload(b, items),
    o = effective(n, "", d);
  assert.equal(o.leave?.holidays.at(-1)?.confirmed, false);
  assert.equal(o.leave?.types.find((x) => x.code === "OM")?.pay, 80);
  assert.equal(o.options.layouts.detail?.at(-1)?.id, "X1");
  assert.equal(upload(n, items), n);
  assert.throws(() =>
    upload(n, [item("COT_CONG", { sheet: "detail", id: "X2", label: "Thử", formula: "X2+1" })]),
  );
});
