import { test } from "node:test";
import assert from "node:assert/strict";
import { memberSample } from "../modules/teamspace/logic/groups";
import { withTeams } from "../modules/teamspace/logic/roster";
import { applyChange, scoped } from "../modules/teamspace/logic/directory";
import {
  phaseOf,
  roster,
  staffing,
  skillState,
} from "../modules/teamspace/logic/workforce";
import { sample } from "../modules/teamspace/flow/logic/model";
import {
  initialPlan,
  changePlan,
  type PlanAction,
  type Plan,
} from "../modules/teamspace/flow/logic/plan";
import { candidates } from "../modules/teamspace/flow/logic/dispatch";

const day = "2026-12-31",
  now = day + "T08:00:00Z";
const book = () => withTeams(memberSample(day));
const course = { name: "Khảo sát", issued: day, end: day, percent: 100 };
const slot = { team: "", skill: "", start: "08:00", end: "10:00" };
const job = {
  kind: "job",
  title: "Khảo sát mặt bằng",
  owner: "VNK01",
  watcher: "",
  source: "",
  project: "Công trình A",
  due: day,
  repeat: "none",
  slot,
} as const;

test("Vòng đời · một người chỉ vào một bước, tách bàn giao khỏi nghỉ đã chốt", () => {
  const b = book(),
    d = b.directory!,
    rows = scoped(b, "hr", day),
    states = rows.map((p) => phaseOf(p, day));
  assert.equal(states.length, 25);
  assert.equal(states.filter((x) => x === "trial").length, 2);
  assert.equal(states.filter((x) => x === "intake").length, 2);
  const p = rows.find((x) => x.active)!;
  p.info.stage = 4;
  assert.equal(phaseOf(p, day), "intake");
  p.info.stage = 5;
  assert.equal(phaseOf(p, day), "trial");
  p.quit = {
    kind: "Nghỉ việc",
    on: day,
    signed: day,
    signer: "Đại diện",
    reason: "Kết thúc",
    number: "QD01",
    to: p.info.base,
  };
  p.left = true;
  assert.equal(phaseOf(p, day), "handover");
  p.info.exit = 4;
  assert.equal(phaseOf(p, day), "closed");
  d.rosterBin = [{ id: p.id, at: now, reason: "Lưu trữ", groups: [] }];
  assert.equal(roster(rows, d).length, 24);
  assert.equal(scoped(b, p.id, day).length, 1);
  assert.equal(roster(scoped(b, p.id, day), d).length, 0);
});

test("Định biên · chỉ Nhân sự, đúng nhóm, không ghi đè bản mới, phân biệt trống và 0", () => {
  const b = book(),
    g = b.directory!.circles![0],
    rows = scoped(b, "hr", day);
  const capacity = (
    role: string,
    targets: Record<string, number>,
    rev = b.rev,
  ) => applyChange(b, role, "", { kind: "capacity", targets }, now, rev);
  for (const role of ["manager", "operations", "VNK01"])
    assert.throws(() => capacity(role, { [g.id]: 5 }));
  for (const t of [{ unknown: 1 }, { [g.id]: -1 }, { [g.id]: 1.5 }])
    assert.throws(() => capacity("hr", t));
  assert.throws(() => capacity("hr", { [g.id]: 1 }, b.rev + 1));
  const next = capacity("hr", { [g.id]: 5 });
  assert.equal(next.directory!.teamTargets?.[g.id], 5);
  assert.equal(next.directory!.events[0].action, "Định biên theo nhóm");
  assert.deepEqual(staffing(rows, g, 5), { count: 3, gap: 2 });
  assert.equal(staffing(rows, g, 0).gap, -3);
  assert.equal(staffing(rows, g).gap, undefined);
  assert.equal(b.directory!.teamTargets, undefined);
  assert.equal(
    applyChange(
      next,
      "hr",
      "",
      { kind: "capacity", targets: {} },
      now,
      next.rev,
    ).directory!.teamTargets?.[g.id],
    undefined,
  );
});

test("Năng lực · đạt đến hết ngày chứng chỉ, không dùng khóa chưa học xong hoặc chưa có hiệu lực", () => {
  assert.equal(skillState(course, day), "Đạt");
  assert.equal(skillState(course, "2027-01-01"), "Hết hạn");
  assert.equal(skillState(course, "2026-12-30"), "Chưa đến ngày");
  assert.equal(skillState({ ...course, percent: 99 }, day), "Đang học");
  const b = book(),
    d = b.directory!;
  const g = d.circles![0],
    id = g.members[0];
  d.profiles[id].courses = [course];
  const match = { ...slot, team: g.id, skill: course.name };
  assert.deepEqual(
    candidates(b, [], day, match)
      .filter((p) => !p.reason)
      .map((p) => p.id),
    [id],
  );
  assert.ok(candidates(b, [], "2027-01-01", match).every((p) => p.reason));
  assert.equal(candidates(b, [], day, { ...match, team: "khongco" }).length, 0);
  d.rosterBin = [{ id, at: now, reason: "Đã lưu", groups: [] }];
  assert.ok(!candidates(b, [], day, match).some((p) => p.id === id));
});

test("Workflow · giao việc có giờ, không trùng lịch, không vượt kỹ năng hoặc vai trò", () => {
  const b = book(),
    s = sample(b, day),
    p = initialPlan(day);
  const act = (a: PlanAction, plan = p, role = "manager") =>
    changePlan(plan, a, role, day, plan.rev, b, s);
  assert.throws(() => act(job, p, job.owner));
  assert.throws(() => act({ ...job, slot: { ...slot, skill: "Chưa học" } }));
  assert.throws(() => act({ ...job, slot: { ...slot, end: slot.start } }));
  assert.throws(() => act({ ...job, repeat: "week" }));
  const next = act(job);
  assert.equal(next.jobs[0].slot?.end, "10:00");
  for (const [start, end] of [
    ["07:30", "08:30"],
    ["08:30", "09:00"],
    ["09:30", "11:30"],
    ["07:00", "11:00"],
  ]) {
    assert.throws(
      () => act({ ...job, slot: { ...slot, start, end } }, next),
      /Trùng lịch/,
    );
  }
  assert.doesNotThrow(() =>
    act({ ...job, slot: { ...slot, start: "10:00", end: "11:00" } }, next),
  );
  assert.doesNotThrow(() => act({ ...job, due: "2027-01-01" }, next));
  next.jobs[0].stage = 3;
  assert.doesNotThrow(() => act(job, next));
});

test("Workflow · đổi người phải có lý do, giữ vết và không đổi việc chờ duyệt", () => {
  const b = book(),
    s = sample(b, day);
  const act = (p: Plan, a: PlanAction, role = "manager") =>
    changePlan(p, a, role, day, p.rev, b, s);
  const p = act(initialPlan(day), job),
    id = p.jobs[0].id;
  const swap = {
    kind: "reassign",
    id,
    owner: "VNK02",
    reason: "Đổi lịch",
  } as const;
  assert.throws(() => act(p, swap, job.owner));
  assert.throws(() => act(p, { ...swap, reason: " " }));
  assert.throws(() => act(p, { ...swap, owner: job.owner }));
  const busy = act(p, { ...job, owner: swap.owner });
  assert.throws(() => act(busy, swap), /Trùng lịch/);
  const next = act(p, swap);
  assert.equal(next.jobs[0].owner, swap.owner);
  assert.match(next.jobs[0].trail[0].text, /VNK01 → VNK02 · Đổi lịch/);
  assert.equal(p.jobs[0].owner, job.owner);
  p.jobs[0].stage = 2;
  assert.throws(() => act(p, swap));
});
