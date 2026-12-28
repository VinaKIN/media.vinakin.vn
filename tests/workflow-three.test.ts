import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceCard,
  initialPlan,
  changePlan,
  requestPath,
  reorder,
  canSee,
  nextDate,
  type PlanAction,
} from "../modules/teamspace/flow/logic/plan";
import { seed } from "../modules/teamspace/logic/model";
import { sample } from "../modules/teamspace/flow/logic/model";
const day = "2026-12-28",
  book = seed(day),
  lab = sample(book, day);
const state = initialPlan(day),
  lead = "manager",
  owner = "NV000001";
const send: PlanAction = {
  kind: "request",
  title: "Kiểm tra thiết bị",
  category: "Mua sắm",
  amount: 5000000,
  note: "Đổi bộ đo",
  source: "BG-001",
  draft: false,
};
const act = (a: PlanAction, who = owner, s = state) =>
  changePlan(s, a, who, day, s.rev, book, lab);
test("Q75: dưới, đúng và trên 5 triệu", () => {
  assert.deepEqual(requestPath(4999999), [lead]);
  assert.deepEqual(requestPath(5000000), [lead, "accounting", "director"]);
  assert.deepEqual(requestPath(5000001), [lead, "accounting", "director"]);
});
test("Bản nháp riêng tư, không tự duyệt, không bỏ cấp, yêu cầu sửa rồi gửi lại", () => {
  const d = act({ ...send, draft: true });
  const id = d.requests[0].id;
  assert.equal(canSee(d.requests[0], lead), false);
  const s = act({ ...send, id }, owner, d);
  const ok: PlanAction = { kind: "approve", id };
  assert.throws(() => act(ok, owner, s));
  assert.throws(() => act(ok, "director", s));
  assert.throws(() => act(send, lead));
  assert.throws(() => act({ ...send, amount: -1 }));
  const f = act(ok, lead, s);
  assert.throws(() => act(ok, lead, f));
  assert.throws(() => act({ kind: "return", id, note: " " }, "accounting", f));
  const back = act(
    { kind: "return", id, note: "Thiếu thông tin" },
    "accounting",
    f,
  );
  const again = act({ ...send, id }, owner, back);
  assert.equal(again.requests[0].stage, 0);
  const done = act(ok, "director", act(ok, "accounting", act(ok, lead, again)));
  assert.equal(done.requests[0].status, "done");
  assert.throws(() => act(ok, lead, done));
  assert.equal(done.jobs.filter((t) => t.source === id).length, 1);
  assert.throws(
    () => changePlan(f, ok, "accounting", day, s.rev, book, lab),
    /đổi/,
  );
});
test("Đề xuất nhỏ, từ chối có lý do và chống ghi sai phiếu gốc", () => {
  assert.throws(() => act({ ...send, source: "DH-9999" }));
  const s = act({ ...send, amount: 230000 });
  const id = s.requests[0].id;
  assert.equal(
    act({ kind: "approve", id }, lead, s).requests[0].status,
    "done",
  );
  const no = act({ kind: "refuse", id, note: "Chưa có nhu cầu" }, lead, s);
  assert.equal(no.requests[0].status, "refused");
  assert.equal(no.jobs.length, s.jobs.length);
});
test("Việc lặp chỉ sinh một việc kế khi đã được xác nhận", () => {
  const a: PlanAction = {
    kind: "job",
    title: "Đối chiếu",
    owner,
    project: "Dự án A",
    due: "2026-12-31",
    repeat: "month",
    source: "",
    watcher: "",
  };
  const s = act(a, lead);
  const id = s.jobs[0].id;
  assert.throws(() => act({ kind: "step", id, stage: 2 }, owner, s));
  assert.throws(() => act({ kind: "step", id, stage: 1 }, "director", s));
  const started = act({ kind: "step", id, stage: 1 }, owner, s);
  const pending = act({ kind: "step", id, stage: 2 }, owner, started);
  assert.throws(() => act({ kind: "step", id, stage: 3 }, owner, pending));
  const next = act({ kind: "step", id, stage: 3 }, lead, pending);
  assert.equal(next.jobs[0].due, "2027-01-31");
  assert.equal(next.jobs.length, s.jobs.length + 1);
  assert.equal(nextDate("2028-01-31", "month"), "2028-02-29");
  assert.equal(nextDate("2026-12-28", "week"), "2027-01-04");
});
test("Kéo thả phân biệt xếp thứ tự, chuyển bước và xét duyệt", () => {
  assert.deepEqual(reorder(["a", "b", "c"], "a", "c"), ["b", "c", "a"]);
  assert.equal(advanceCard(0, 2, true), "blocked");
  assert.equal(advanceCard(1, 2, false), "blocked");
  assert.equal(advanceCard(2, 3, true, true), "confirm");
  assert.equal(advanceCard(1, 2, true), "move");
});

test("Q75 · Nháp không lộ cho đồng nghiệp, phiếu không cấp thêm quyền đọc báo giá", () => {
  const own = act({ ...send, draft: true });
  assert.equal(canSee(own.requests[0], "NV000005"), false);
  assert.throws(() =>
    act({ ...send, id: own.requests[0].id }, "NV000005", own),
  );
  assert.throws(() => act(send, "NV000005"));
  assert.throws(() => act({ ...send, source: "" }, "director"));
  const before = JSON.stringify(own);
  assert.throws(() =>
    act({ ...send, id: own.requests[0].id, amount: 0 }, owner, own),
  );
  assert.equal(JSON.stringify(own), before);
});
test("Bàn giao · Người theo dõi không chuyển bước, trả làm lại phải có lý do", () => {
  const start = act(
    {
      kind: "job",
      title: "Kiểm tra",
      owner,
      watcher: "NV000005",
      repeat: "none",
      source: "",
      due: day,
      project: "Nội bộ",
    },
    lead,
  );
  const id = start.jobs[0].id;
  assert.throws(() => act({ kind: "step", id, stage: 1 }, "NV000005", start));
  const s = act({ kind: "step", id, stage: 1 }, owner, start);
  const p = act({ kind: "step", id, stage: 2 }, owner, s);
  assert.throws(() => act({ kind: "rework", id, note: "" }, lead, p));
  assert.equal(
    act({ kind: "rework", id, note: "Đo lại chiều cao" }, lead, p).jobs[0]
      .stage,
    1,
  );
});
