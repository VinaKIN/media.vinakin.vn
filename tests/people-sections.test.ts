import { test } from "node:test";
import assert from "node:assert/strict";
import {
  availableSections,
  currentSection,
  sections,
} from "../modules/teamspace/people/sections";
import { primarySections } from "../modules/teamspace/people/navigation";
import {
  branches,
  movements,
  substitutes,
} from "../modules/teamspace/logic/people-insights";
import { memberSample } from "../modules/teamspace/logic/groups";
import { scoped } from "../modules/teamspace/logic/directory";
import { roster } from "../modules/teamspace/logic/workforce";
import { candidates } from "../modules/teamspace/flow/logic/dispatch";

const day = "2026-12-31";
test("F14 · 22 nhánh có đích riêng, mở lại đúng mục của bốn tab", () => {
  assert.deepEqual(
    primarySections.map((a) => availableSections(a, "hr").length),
    [5, 5, 7, 5],
  );
  const titles = new Set<string>();
  for (const area of primarySections)
    for (const item of sections[area]) {
      titles.add(item.title);
      const q = new URLSearchParams(item.target);
      assert.equal(currentSection(area, item.target.tab, q, "hr"), item);
    }
  assert.equal(titles.size, 22);
});
test("Q133 · không mở rộng quyền qua đường dẫn con hoặc chuyển nhóm", () => {
  assert.deepEqual(
    primarySections
      .flatMap((a) => availableSections(a, "operations"))
      .map((i) => i.title),
    ["Danh sách nhóm"],
  );
  for (const role of ["operations", "NV000001"]) {
    for (const entry of Object.values(sections)
      .flat()
      .filter((i) => i.hr)) {
      const { tab } = entry.target;
      const q = new URLSearchParams(entry.target);
      const match = currentSection(
        tab === "groups" ? "groups" : tab === "list" ? "list" : "dashboard",
        tab,
        q,
        role,
      );
      assert.notEqual(match, entry);
      if (q.has("section")) assert.equal(match, undefined);
    }
  }
  assert.equal(
    currentSection(
      "groups",
      "groups",
      new URLSearchParams("section=movement"),
      "hr",
    ),
    undefined,
  );
});
test("Chi nhánh · đếm người đang làm một lần, giữ nhóm chưa rõ chi nhánh", () => {
  const b = memberSample(day),
    d = b.directory!;
  const [a, b1, c, d1] = scoped(b, "hr", day).filter((p) => p.active);
  a.branch = "Hà Nội";
  b1.branch = "Chưa xác định";
  c.active = false;
  d.rosterBin = [
    { id: d1.id, at: day + "T00:00:00Z", reason: "Lưu trữ", groups: [] },
  ];
  assert.deepEqual(
    branches(roster([a, b1, c, d1], d)).map((x) => x.staff.length),
    [1, 0, 0, 1],
  );
});
test("Biến động · theo ngày hiệu lực, mỗi người một lần cho từng loại trong tháng", () => {
  const [p] = scoped(memberSample(day), "hr", day);
  p.joined = "2026-12-01";
  const base = {
    signed: p.joined,
    signer: "Mẫu",
    to: p.info.base,
    on: "2026-12-14",
    number: "QD01",
  };
  p.info.orders = [
    { ...base, kind: "Điều chuyển" },
    { ...base, number: "QD02", kind: "Điều chuyển" },
    { ...base, on: "2026-12-16", kind: "Bổ nhiệm" },
  ];
  const now = movements([p], "2026-12", "2026-12-15");
  assert.deepEqual(
    [
      now.joined.length,
      now.transferred.length,
      now.promoted.length,
      now.left.length,
    ],
    [1, 1, 0, 0],
  );
});
test("Thay thế · loại chính mình, hồ sơ bàn giao, chứng chỉ hết hạn, chưa đạt và người ngoài phạm vi", () => {
  const b = memberSample(day);
  const rows = scoped(b, "hr", day)
    .filter((p) => p.active)
    .slice(0, 6);
  const [src, good, expired, incomplete, leaving, outside] = rows;
  const course = {
    name: "Khảo sát",
    issued: "2026-12-01",
    end: day,
    percent: 100,
  };
  for (const p of rows) p.info.courses = [{ ...course }];
  expired.info.courses[0].end = "2026-12-30";
  incomplete.info.courses[0].percent = 99;
  leaving.quit = {
    kind: "Nghỉ việc",
    on: "2027-01-02",
    signed: day,
    signer: "Mẫu",
    number: "QD02",
    to: leaving.info.base,
  };
  assert.deepEqual(
    substitutes(rows.slice(0, 5), src.id, day, "").map((x) => x.p.id),
    [good.id],
  );
  assert.deepEqual(substitutes(rows, src.id, day, "Excel"), []);
  assert.deepEqual(substitutes(rows.slice(0, 5), outside.id, day, ""), []);
  assert.deepEqual(substitutes(rows, src.id, "2027-01-01", ""), []);
  assert.equal(
    candidates(b, [], day, {
      start: "08:00",
      end: "09:00",
      team: "",
      skill: "Khảo sát",
    }).find((p) => p.id === good.id)?.reason,
    "",
  );
});
