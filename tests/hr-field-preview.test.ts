import test from "node:test";
import assert from "node:assert/strict";
import { names } from "../modules/hr/logic/calendar";
import { availability } from "../modules/hr/logic/availability";
import { sample } from "../modules/hr/logic/sample";
import { transition } from "../modules/hr/logic/commands";
import { readAvailability, absent, installation } from "../shared/data/logic/field-availability";
import { reps } from "../lib/crm/presentation";
const today = "2026-12-25";
test("10 · chỉ xuất mã xác minh và vắng được duyệt, không truyền hồ sơ, GPS, loại nghỉ hoặc lý do", () => {
  const b = sample(today);
  const f = b.forms.find((x) => x.status === "Đã duyệt")!;
  f.reason = "Dữ liệu riêng";
  assert.throws(() => availability(b, names.hr, today, today, today, [f.employee]));
  const linked = transition(
    b,
    {
      action: "staffLink",
      entries: [{ employee: f.employee, code: "CODE-01", checked: true }],
      note: "Đã đối chiếu",
    },
    { actor: names.hr, at: today + "T09:00:00+07:00", op: "id", rev: b.rev },
  );
  assert.deepEqual(availability(linked, names.hr, today, today, today, []).projects, []);
  const next = transition(
    linked,
    { action: "siteLink", site: "CT-028", order: "ĐH-1201", deal: "", customer: "", checked: true },
    { actor: names.hr, at: today + "T10:00:00+07:00", op: "proj", rev: linked.rev },
  );
  const before = structuredClone(next),
    sales = structuredClone(reps);
  const data = availability(next, names.hr, today, today, today, [f.employee]);
  assert.deepEqual(data.people, [{ code: "CODE-01", away: [{ from: today, to: today }] }]);
  assert.doesNotMatch(
    JSON.stringify(data),
    /Dữ liệu riêng|employee|NGHI_PHEP|photo|device|accuracy|salary|NV000/,
  );
  for (const role of ["manager", "director"] as const) {
    assert.equal(absent(data, role, false, "CODE-01", today), true);
    assert.equal(absent(data, role, false, "CODE-01", "2026-12-26"), false);
    assert.equal(installation(data, role, false, "ĐH-1201")[0].site, "CT-028");
    assert.throws(() => readAvailability({ ...data, punches: [] }, role, false));
    assert.throws(() => readAvailability(data, role, true));
  }
  for (const role of ["sale", "dealer"] as const) {
    assert.throws(() => absent(data, role, false, "CODE-01", today));
    assert.throws(() => installation(data, role, false, "ĐH-1201"));
    assert.throws(() => readAvailability(data, role, false));
  }
  assert.throws(() => availability(next, names.manager, today, today, today, [f.employee]));
  assert.deepEqual(next, before);
  assert.deepEqual(reps, sales);
});
