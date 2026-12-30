import test from "node:test";
import assert from "node:assert/strict";
import {
  changePlan,
  initialPlan,
  canSee,
  reviewer,
  type PlanAction,
  type Plan,
} from "../modules/teamspace/flow/logic/plan";
import {
  amountText,
  groupNames,
  proposalUpdates,
  route,
} from "../modules/teamspace/flow/logic/proposals";
import { seed } from "../modules/teamspace/logic/model";
import { sample } from "../modules/teamspace/flow/logic/model";

const day = "2026-12-30",
  b = seed(day),
  lab = sample(b, day),
  owner = "NV000001",
  other = "VNK01",
  review = "manager";
const start = initialPlan(day);
const form = {
  group: groupNames[2],
  recipient: "Ban điều hành",
  due: "2026-12-31",
  watchers: [other],
  files: [],
};
const send = {
  kind: "request" as const,
  category: "Chi phí" as const,
  title: "Mua công cụ",
  amount: 5000000,
  note: "Phục vụ dự án",
  source: "",
  draft: false,
  detail: form,
};
const act = (p: Plan, role: string, a: PlanAction, rev = p.rev) =>
  changePlan(p, a, role, day, rev, b, lab);
test("Q75 · số tiền bằng chữ, ngưỡng, người theo dõi và giao việc đúng một lần", () => {
  assert.equal(amountText(5000000), "Năm triệu đồng");
  assert.equal(amountText(1000025), "Một triệu không trăm hai mươi lăm đồng");
  assert.equal(amountText(0), "Không đồng");
  const p = act(start, owner, send),
    r = p.requests[0],
    id = r.id;
  assert.deepEqual(route(r), ["manager", "accounting", "director"]);
  assert.equal(canSee(r, other), true);
  assert.equal(canSee(r, "NV000005"), false);
  const sign = { kind: "approve" as const, id };
  assert.throws(() => act(p, owner, sign));
  assert.throws(() => act(p, other, sign));
  assert.throws(() => act(p, "director", sign));
  const reviewed = act(p, review, sign);
  assert.throws(() => act(reviewed, review, sign, p.rev));
  assert.equal(reviewer(reviewed.requests[0]), "accounting");
  const final = act(act(reviewed, "accounting", sign), "director", sign);
  assert.equal(final.jobs.filter((j) => j.source === id).length, 1);
  assert.throws(() => act(final, "director", sign));
  assert.equal(
    proposalUpdates(final.requests, owner).some((x) => x.id === id),
    true,
  );
  assert.equal(proposalUpdates(final.requests, "NV000005").length, 0);
});
test("Q75 · bản nháp riêng, trả lại có lý do, sửa gửi lại không mất đính kèm hoặc vượt cấp", () => {
  const p = act(start, owner, { ...send, draft: true }),
    id = p.requests[0].id;
  assert.equal(canSee(p.requests[0], other), false);
  assert.equal(
    proposalUpdates(p.requests, review).some((x) => x.id === id),
    false,
  );
  const q = act(p, owner, { ...send, id });
  assert.throws(() => act(q, review, { kind: "return", id, note: " " }));
  const next = act(q, review, {
    kind: "return",
    id,
    note: "Bổ sung thông tin",
  });
  assert.throws(() => act(next, owner, { ...send, id, detail: undefined }));
  const edited = act(next, owner, { ...send, id, amount: 4999999 });
  assert.equal(reviewer(edited.requests[0]), review);
  assert.equal(
    act(edited, review, { kind: "approve", id }).requests[0].status,
    "done",
  );
});
test("Q75 · người theo dõi chỉ được thảo luận khi có quyền, không được thêm chính mình hoặc người lạ", () => {
  const p = act(start, owner, send),
    id = p.requests[0].id;
  const comment = { kind: "comment" as const, id, note: "Đã xem" };
  assert.throws(() => act(p, "NV000005", comment));
  assert.equal(act(p, other, comment).requests[0].trail[0].by, other);
  for (const w of [owner, "NGUOILA"])
    assert.throws(() =>
      act(start, owner, { ...send, detail: { ...form, watchers: [w] } }),
    );
  assert.throws(() =>
    act(start, owner, { ...send, detail: { ...form, due: "" } }),
  );
  assert.throws(() =>
    act(start, owner, { ...send, detail: { ...form, direct: "director" } }),
  );
});
test("Q75 · đề xuất trực tiếp không dùng để bỏ qua duyệt tiền", () => {
  const request = {
    ...send,
    category: "Tự do" as const,
    amount: 0,
    detail: { ...form, group: groupNames[7], direct: "director" as const },
  };
  const p = act(start, owner, request);
  assert.equal(reviewer(p.requests[0]), "director");
  assert.throws(() => act(start, owner, { ...request, amount: 5000000 }));
  assert.equal(
    act(p, "director", {
      kind: "refuse",
      id: p.requests[0].id,
      note: "Thiếu căn cứ",
    }).requests[0].status,
    "refused",
  );
});

import {
  changeBoard,
  emptyBoard,
  collect,
  visibleNews,
} from "../shared/data/logic/bulletins";
test("Q99 · tin công ty do Nhân sự soạn phải đợi Giám đốc, không duyệt lại hoặc ghi đè", () => {
  const draft = changeBoard(
    emptyBoard,
    "hr",
    {
      action: "submit",
      title: "Lịch làm việc",
      body: "Đọc thông báo",
      kind: "Chấm công",
    },
    "2026-12-30",
    0,
  );
  const approve = { action: "approve" as const, id: 1 };
  assert.equal(visibleNews(draft, "VNK01").length, 0);
  assert.throws(() => changeBoard(draft, "hr", approve, day, 1));
  assert.throws(() => changeBoard(draft, "director", approve, day, 0));
  assert.throws(() =>
    changeBoard(
      draft,
      "director",
      { action: "return", id: 1, reason: "" },
      day,
      1,
    ),
  );
  const published = changeBoard(draft, "director", approve, day, 1);
  assert.equal(visibleNews(published, "VNK01").length, 1);
  assert.throws(() => changeBoard(published, "director", approve, day, 2));
});
test("Q99 · báo lương và công riêng, mã không khớp hoặc trùng không báo, không lộ dữ liệu", () => {
  const docs = {
    team: {
      staff: [
        { id: owner, phase: 2 },
        { id: other, phase: 2 },
      ],
      directory: {
        profiles: {
          [owner]: { standard: { payroll: "PAY1", attendance: "A1" } },
        },
      },
    },
    payroll: {
      periods: [
        {
          status: 5,
          slips: [
            {
              person: "PAY1",
              id: "PH1",
              state: "Chờ xác nhận",
              sent: day,
              body: "10989999",
            },
            { person: "PAY1", id: "PH2", state: "Hẹn giờ" },
          ],
        },
      ],
    },
    hr: {
      punches: [{ id: "P1", day, employee: "A1", kind: "in", distance: 207 }],
      forms: [],
    },
  };
  const a = collect(docs, owner, day);
  assert.equal(a.length, 2);
  assert.equal(collect(docs, other, day).length, 0);
  assert.doesNotMatch(JSON.stringify(a), /10989999|207|PAY1/);
  docs.team.staff.push({ id: "PAY1", phase: 2 });
  assert.equal(collect(docs, owner, day).length, 1);
});
