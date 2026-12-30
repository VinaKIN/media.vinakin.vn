import test from "node:test";
import assert from "node:assert/strict";
import { applyChange, scoped } from "../modules/teamspace/logic/directory";
import { memberSample, circleList } from "../modules/teamspace/logic/groups";
import { withTeams } from "../modules/teamspace/logic/roster";
const day = "2026-12-30",
  now = day + "T05:00:00.000Z";
test("Sáu nhóm dùng trên web, giữ nguyên hồ sơ gốc, không ghi đè nhóm tùy chỉnh", () => {
  const source = memberSample(day),
    b = withTeams(source);
  assert.deepEqual(
    circleList(b.directory!).map((g) => g.name),
    [
      "BAN LÃNH ĐẠO",
      "TEAM KINH DOANH",
      "TEAM ĐÀ NẴNG",
      "TEAM HÀ NỘI",
      "TEAM HỒ CHÍ MINH",
      "TEAM KỸ THUẬT",
    ],
  );
  assert.equal(circleList(source.directory!).length, 9);
  assert.deepEqual(withTeams(b), b);
  assert.deepEqual(b.staff, source.staff);
  source.directory!.circles![0].name = "Tổ dự án";
  source.directory!.circles![1].delegated = true;
  assert.ok(
    withTeams(source).directory!.circles!.some((x) => x.name === "Tổ dự án"),
  );
  assert.ok(
    withTeams(source).directory!.circles!.some(
      (x) => x.delegated && x.id === "N2",
    ),
  );
});
test("Nhân sự có thể xếp nhiều nhóm, xóa có lý do và khôi phục, chặn sai vai trò, sai phiên bản, không mất chứng từ", () => {
  const b = withTeams(memberSample(day)),
    circles = circleList(b.directory!);
  const member = scoped(b, "hr", day).find(
    (p) =>
      p.active &&
      !circles.some((g) => g.lead === p.id) &&
      !scoped(b, "hr", day).some((x) => x.manager === p.id),
  )!;
  const id = member.id;
  const edit = { kind: "sortTeams" as const, groups: ["VK_DN", "VK_KT"] };
  assert.throws(() => applyChange(b, id, id, edit, now, 0));
  assert.throws(() =>
    applyChange(b, "hr", id, { ...edit, groups: ["VK_DN", "VK_DN"] }, now, 0),
  );
  const s = applyChange(b, "hr", id, edit, now, 0);
  assert.throws(() => applyChange(s, "hr", id, edit, now, 0));
  const del = { kind: "archiveProfile" as const, reason: "Rà soát" };
  assert.throws(() => applyChange(s, "hr", id, { ...del, reason: "" }, now, 1));
  assert.throws(() => applyChange(s, id, id, del, now, 1));
  const archived = applyChange(s, "hr", id, del, now, 1);
  assert.equal(archived.directory?.rosterBin?.[0].id, id);
  assert.equal(
    circleList(archived.directory!).some((x) => x.members.includes(id)),
    false,
  );
  assert.throws(() => applyChange(archived, "hr", id, edit, now, 2));
  const restored = applyChange(
    archived,
    "hr",
    id,
    { kind: "restoreProfile" },
    now,
    2,
  );
  assert.deepEqual(restored.directory?.profiles, b.directory?.profiles);
  assert.deepEqual(
    circleList(restored.directory!)
      .filter((x) => x.members.includes(id))
      .map((x) => x.id),
    edit.groups,
  );
});
