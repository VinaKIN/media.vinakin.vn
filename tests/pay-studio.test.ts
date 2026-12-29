import { test } from "node:test";
import assert from "node:assert/strict";
import {
  baseRules,
  samplePack,
  scenario,
  taskTrace,
  cycleFrom,
  rateKey,
  orderTrace,
  checkPack,
  demoShifts,
  corrections,
} from "../modules/payroll/logic/scenario";
import { intent, explain } from "../modules/payroll/logic/assistant";
import {
  sourceBook,
  importPack,
  prepare,
  detect,
  combine,
} from "../modules/payroll/logic/exchange";
import { initial, change, stateSchema } from "../modules/payroll/logic/catalog";
import {
  comparisonSheet,
  parseComparison,
  compare,
} from "../modules/payroll/run/comparison";
import { readSheets, writeXlsx } from "../shared/data/logic/sheet";
import { catalogTrial } from "../modules/payroll/server/catalog-trial";
const demo = samplePack();
test("ABC · nguồn đã thu đủ, trước VAT, hủy đã trả và chờ duyệt", () => {
  const a = scenario(demo, baseRules),
    b = scenario(demo, { ...baseRules, rate: 200 });
  assert(a.valid);
  assert.equal(a.eligible, 300000000);
  assert.equal(a.commission, 4500000);
  assert.equal(b.commission, 6000000);
  assert.equal(a.adjustment, 180000);
  assert.equal(a.rows[0].result!.input.commission, 2100000);
  assert.equal(b.rows[0].result!.gross - a.rows[0].result!.gross, 700000);
  assert.equal(a.rows[1].orders[2].confirmed, 0);
  const p = samplePack();
  p.receipts[0].value -= 1;
  assert.equal(scenario(p, baseRules).eligible, 220000000);
  p.receipts.push({ ...p.receipts[0], ref: "OTHER", value: 1 });
  assert.equal(scenario(p, baseRules).eligible, 300000000);
  p.sales[0].delivered = false;
  assert.equal(scenario(p, baseRules).eligible, 220000000);
});
test("ABC · không tính trùng, chia đã duyệt, tỷ lệ thương hiệu và nhóm", () => {
  const p = samplePack(),
    a = p.sales[0];
  a.share = 60;
  p.sales.push({ ...a, id: "NV02", share: 40 });
  const rule = {
    ...baseRules,
    rates: { ["group:" + a.group]: 180, [rateKey(a)]: 220 },
  };
  checkPack(p);
  assert.equal(orderTrace(p, a, rule).commission, 1056000);
  assert.equal(
    orderTrace(p, { ...a, sharedApproved: false }, rule).commission,
    0,
  );
  p.sales.push(a);
  assert.throws(() => checkPack(p), /Trùng đơn/);
});
test("ABC · làm lại chỉ tính một lần, ưu tiên công thức riêng, thiếu công chặn phiếu", () => {
  const x = scenario(demo, {
    ...baseRules,
    formulas: {
      all: "=1",
      "unit:Văn phòng": "=2",
      "job:Kinh doanh": "=3",
      "id:NV01": "=DIEM_KPI*5",
    },
  });
  assert.equal(x.rows[0].kpi, 450);
  assert.equal(x.rows[1].kpi, 2);
  assert.equal(
    taskTrace(demo.tasks.filter((t) => t.id === "NV03")).filter(
      (t) => t.counted,
    ).length,
    1,
  );
  const p = samplePack();
  p.time[0].locked = false;
  const y = scenario(p, baseRules);
  assert(!y.rows[0].result);
  assert.throws(() => cycleFrom(y));
  assert(!scenario(demo, { ...baseRules, formulas: { all: "=1/0" } }).valid);
});
test("ABC · tệp liên kết, đảo cột, trùng mã, đối chiếu kế toán", async () => {
  const tables = sourceBook(demo);
  assert.deepEqual(importPack(tables), demo);
  const time = tables[1].rows.map((row) => [...row].reverse());
  const maps = detect(time[0], "time");
  assert.deepEqual(combine(demo, "time", time, maps), demo);
  time.push(time[1]);
  assert.equal(prepare(time, "time", maps).issues.size, 2);
  const cycle = cycleFrom(scenario(demo, baseRules)),
    book = comparisonSheet(cycle);
  assert.equal(compare(cycle, parseComparison(book, cycle)).length, 0);
  book[1][4] = "1";
  assert.equal(compare(cycle, parseComparison(book, cycle)).length, 1);
  assert(writeXlsx(tables).byteLength > 100);
  assert.equal(typeof readSheets, "function");
});
test("ABC · trợ lý ngoại tuyến chỉ gợi ý và tra cứu", () => {
  const a = scenario(demo, baseRules).rows[0];
  for (const [q, v] of [
    ["Tính hoa hồng đơn hàng", "orders"],
    ["KPI làm lại", "tasks"],
    ["Ngày công chuẩn", "time"],
    ["So sánh thực lĩnh", "diff"],
    ["Gợi ý công thức KPI", "formula"],
  ])
    assert.equal(intent(q), v, q);
  assert(explain("Gợi ý công thức KPI", a, a).draft);
  assert.equal(intent("abc"), undefined);
});
test("ABC · thay đổi hàng loạt nguyên tử, giữ dữ liệu cũ, không lưu mã trùng", () => {
  const a = initial(),
    b = change(
      a,
      {
        version: 0,
        op: { action: "batch", codes: ["BHXH", "BHYT"], visible: "Không" },
      },
      "2026-12-01T01:00:00Z",
    );
  assert.equal(b.history?.length, 2);
  assert.equal(b.history?.[0].before?.visible, "Có");
  assert.equal(stateSchema.parse(b).items[0].visible, "Không");
  assert.throws(() =>
    change(b, {
      version: 1,
      op: { action: "batch", codes: ["BHXH", "BHXH"], visible: "Có" },
    }),
  );
});
test("ABC · nhiều phiên ghi, thử lại, sai quyền và lịch sử", async (t) => {
  const db = await catalogTrial();
  t.after(() => db.close());
  const actor = {
    tenant: "trial",
    user: "a",
    role: "finance",
    scope: ["VinaKIN"],
  };
  const req = {
    method: "POST",
    url: new URL("http://localhost/api/salary-components/bulk-settings"),
    body: { version: 0, ids: ["BHXH"], visible: "Không" },
    key: crypto.randomUUID(),
  };
  await assert.rejects(
    db.execute({ ...actor, role: "director" }, req),
    /quyền/,
  );
  const writes = await Promise.allSettled([
    db.execute(actor, req),
    db.execute(actor, { ...req, key: crypto.randomUUID() }),
  ]);
  assert.equal(writes.filter((s) => s.status === "fulfilled").length, 1);
  const a = stateSchema.parse(await db.execute(actor, req));
  assert.equal(a.history?.length, 1);
  assert.deepEqual(await db.audit(), ["seed", "batch"]);
});

test("ABC · ngày công khớp, tỷ lệ chức danh, hiệu lực và đề nghị kỳ sau", () => {
  for (const t of demo.time)
    assert.equal(
      demoShifts(t.id).reduce((a, d) => a + d.credit, 0),
      t.days,
    );
  const job = "job:" + demo.staff[0].job;
  const v = scenario(demo, {
    ...baseRules,
    rates: { [job]: 200 },
    starts: { [job]: "2027-01-01" },
    formulas: { ...baseRules.formulas, [job]: "=1" },
  });
  assert.equal(v.rows[0].key, "all");
  assert.equal(v.rows[0].commission, 2800000);
  const w = scenario(demo, {
    ...baseRules,
    starts: { [job]: "2026-12-31" },
    formulas: { ...baseRules.formulas, [job]: "=1" },
  });
  assert.equal(w.rows[0].kpi, 1);
  const list = corrections(w);
  assert.equal(list.length, 1);
  assert.equal(list[0].period, "2027-01");
  assert.equal(list[0].amount, 180000);
});
