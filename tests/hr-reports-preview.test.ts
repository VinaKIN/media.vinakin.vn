import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { type Schedule } from "../modules/hr/types";
import { range, workday, totals, names, visible, attendance } from "../modules/hr/logic/calendar";
import { reportView, nextReport, reportPeriod, library } from "../modules/hr/logic/reporting";
const from = "2026-12-01",
  to = "2026-12-31",
  today = "2026-12-25";
test("8–9 · cùng nguồn giờ và tỷ lệ, lọc theo quyền cả năm vai trò", () => {
  const b = sample(today);
  const rows = b.employees.flatMap((p) => range(from, to).map((d) => workday(b, p, d, today)));
  const source = totals(b, "2026-12", today);
  for (const actor of Object.values(names)) {
    const people = visible(b, actor);
    const ids = new Set(people.map((x) => x.id));
    const reports = library.map((_, i) => reportView(b, actor, b.employees, rows, from, to, today, i));
    for (const r of reports)
      assert.ok(r.lines.every((x) => ids.has(x.employee) && x.cells.length === r.heads.length));
    const data = source.filter((x) => ids.has(x.id));
    const minutes = data.reduce((n, x) => n + x.minutes, 0);
    assert.equal(reports[4].totals[2], minutes);
    assert.equal(reports[5].totals[1], minutes);
    const check = attendance(rows.filter((r) => ids.has(r.p.id)));
    assert.equal(reports[2].totals[1], check.total);
    assert.equal(reports[2].totals[2], check.count);
  }
});
test("8 · lịch xem thử, tuần bắt đầu thứ Hai, tháng nhuận và ngày 31", () => {
  const cfg: Schedule = {
    report: "Giờ công",
    active: true,
    id: "S",
    frequency: "Hằng tháng",
    onDay: 31,
    time: "08:00",
    recipient: "hr",
  };
  assert.equal(nextReport(cfg, "2028-01-31T09:00"), "2028-02-29T08:00");
  assert.equal(nextReport({ ...cfg, active: false }, "2028-01-31T09:00"), "");
  assert.deepEqual(reportPeriod("month", "2027-01-01"), ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(reportPeriod("week", "2027-01-04"), ["2026-12-28", "2027-01-03"]);
});
