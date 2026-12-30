import test from "node:test";
import assert from "node:assert/strict";
import { applyChange, scoped } from "../modules/teamspace/logic/directory";
import {
  circleList,
  groupScope,
  memberSample,
} from "../modules/teamspace/logic/groups";
import { seed } from "../modules/teamspace/logic/model";

const day = "2026-12-30",
  now = day + "T05:00:00.000Z";
test("Nhóm: 25 hồ sơ hư cấu, 9 nhóm, không thay dữ liệu mở sổ trước đó", () => {
  const b = memberSample(day),
    d = b.directory!;
  const groups = circleList(d),
    all = scoped(b, "hr", day);
  assert.equal(all.length, 25);
  assert.deepEqual(
    groups.map((g) => g.members.length),
    [4, 8, 4, 9, 3, 4, 9, 18, 3],
  );
  assert.equal(
    new Set(groups.flatMap((g) => g.members)).size,
    all.filter((p) => p.active).length,
  );
  assert.ok(
    all
      .filter((p) => p.active)
      .every((p) => p.info.details?.workEmail?.endsWith("@example.test")),
  );
  const old = seed(day);
  const changed = applyChange(
    old,
    "operations",
    "",
    { kind: "rankCircle", code: "N1", shift: 1 },
    now,
    0,
  );
  assert.equal(changed.directory?.circles?.[1].id, "N1");
  assert.deepEqual(changed.staff, old.staff);
  assert.equal(old.directory, undefined);
  assert.throws(
    () =>
      applyChange(
        changed,
        "operations",
        "",
        { kind: "rankCircle", code: "N1", shift: -1 },
        now,
        0,
      ),
    /thay đổi/,
  );
});
test("Chỉ giao quyền cho trưởng nhóm được chọn, không cấp truy cập hồ sơ đồng nghiệp", () => {
  const b = memberSample(day),
    [one, two] = circleList(b.directory!);
  const edit = {
    kind: "circle",
    create: false,
    value: { ...one, delegated: true },
  } as const;
  const updated = applyChange(b, "hr", "", edit, now, 0);
  assert.throws(() => applyChange(b, one.lead, "", edit, now, 0), /quyền/);
  const people = scoped(updated, "hr", day);
  assert.equal(
    groupScope(updated.directory!, one.lead, people).allowed.size,
    4,
  );
  assert.equal(scoped(updated, one.lead, day).length, 1);
  assert.throws(
    () => applyChange(updated, one.lead, "", { ...edit, value: two }, now, 1),
    /quyền/,
  );
  assert.throws(() =>
    applyChange(
      updated,
      one.lead,
      "",
      {
        ...edit,
        value: { ...edit.value, members: [...one.members, two.lead] },
      },
      now,
      1,
    ),
  );
  const reduced = applyChange(
    updated,
    one.lead,
    "",
    { ...edit, value: { ...edit.value, members: one.members.slice(0, 2) } },
    now,
    1,
  );
  assert.equal(reduced.directory?.circles?.[0].members.length, 2);
  assert.equal(reduced.directory?.events[0].actor, one.lead);
  assert.throws(() =>
    applyChange(
      reduced,
      one.members[1],
      "",
      { kind: "rankCircle", code: "N1", shift: 1 },
      now,
      2,
    ),
  );
});
test("Nhóm: chặn mã và tên trùng, trưởng nhóm ngoài nhóm, thành viên trùng hoặc chưa nhận việc", () => {
  const b = memberSample(day),
    [g] = circleList(b.directory!);
  const item = { ...g, id: "NV_77", name: "Dự án lắp đặt" };
  const add = (value: typeof g) =>
    applyChange(b, "hr", "", { kind: "circle", create: true, value }, now, 0);
  assert.throws(() => add(g), /Mã/);
  assert.throws(() => add({ ...item, name: g.name.toUpperCase() }), /Tên/);
  assert.throws(() => add({ ...item, members: [] }), /Trưởng nhóm/);
  assert.throws(() => add({ ...item, members: [g.lead, g.lead] }), /Trùng/);
  assert.throws(
    () => add({ ...item, members: [g.lead, b.staff[10].id] }),
    /phạm vi/,
  );
  assert.equal(add(item).directory?.circles?.length, 10);
});
test("Nhiều quản lý phối hợp không thay đổi quản lý chính, kỳ lương và nhật ký gốc", () => {
  const b = memberSample(day),
    staff = scoped(b, "hr", day),
    p = staff[3];
  const change = (ids: string[], role = "hr") =>
    applyChange(b, role, p.id, { kind: "partners", ids }, now, 0);
  assert.throws(() => change([p.id]));
  assert.throws(() => change([p.manager]));
  assert.throws(() => change([staff[2].id], p.id));
  const ids = [staff[4].id, staff[5].id],
    updated = change(ids);
  assert.deepEqual(updated.directory?.partners?.[p.id], ids);
  assert.equal(scoped(updated, "hr", day)[3].manager, p.manager);
  assert.deepEqual(updated.closed, b.closed);
  assert.equal(updated.rev, 1);
});
