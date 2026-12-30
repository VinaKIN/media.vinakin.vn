import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialPlan,
  type RequestItem,
} from "../modules/teamspace/flow/logic/plan";
import {
  areas,
  canVisit,
  inbox,
  primarySections,
  proposalSeat,
} from "../modules/teamspace/people/navigation";

test("F14: bốn mục chính giữ đường về cho cả 18 trang", () => {
  assert.deepEqual(primarySections, [
    "dashboard",
    "proposals",
    "list",
    "groups",
  ]);
  assert.equal(Object.keys(areas).length, 18);
  assert.equal(areas.notices, "dashboard");
  assert.equal(areas.contracts, "list");
  assert.equal(areas.org, "groups");
  assert.deepEqual(
    Object.values(areas).filter((a) => !primarySections.includes(a)),
    [],
  );
});

test("Q133: Vận hành chỉ mở nhóm, nhân viên giữ quyền xem hồ sơ của mình", () => {
  assert.deepEqual(
    Object.keys(areas).filter((id) => canVisit(id, "operations")),
    ["groups"],
  );
  assert.equal(canVisit("history", "NV000001"), true);
  for (const id of ["org", "board", "exit", "settings", "sync"]) {
    assert.equal(canVisit(id, "NV000001"), false);
    assert.equal(canVisit(id, "hr"), true);
  }
  assert.equal(canVisit("constructor", "hr"), false);
  assert.equal(canVisit("import", "NV000001"), false);
});

test("Q75: hộp chờ đúng lượt duyệt, không đếm nháp riêng và đơn vừa chuyển cấp", () => {
  const [r] = initialPlan("2026-12-30").requests;
  const items: RequestItem[] = [
    r,
    { ...r, status: "draft" },
    {
      ...r,
      amount: 5000000,
      stage: 1,
      trail: [{ by: "manager", on: "2026-12-30", text: "Đồng ý" }],
    },
    {
      ...r,
      status: "done",
      trail: [{ by: "manager", on: "2026-12-30", text: "Đồng ý" }],
    },
    { ...r, status: "refused" },
    { ...r, status: "returned" },
  ];
  const count = (seat: string, box: number) =>
    items.filter((item) => inbox(item, seat, box)).length;
  assert.equal(count("manager", 4), 1);
  assert.equal(count("accounting", 4), 1);
  assert.equal(count("director", 4), 0);
  assert.equal(count("manager", 1), 3);
  assert.equal(count("manager", 5), 1);
  assert.equal(count("NV000001", 5), 2);
  assert.equal(count("NV000001", 2), 6);
  assert.equal(count("NV000002", 0), 0);
});

test("Q133: người xem và bộ đếm dùng cùng một vai trò đang chọn", () => {
  const staff = [
    { id: "NV000001", phase: 2 },
    { id: "NV000002", phase: 1 },
  ];
  assert.equal(proposalSeat("hr", "manager", staff), "manager");
  assert.equal(proposalSeat("NV000001", "director", staff), "NV000001");
  assert.equal(proposalSeat("hr", "NV000002", staff), "NV000001");
});

test("Q75: không ghim người dùng thì Đề xuất giữ cùng tài khoản mẫu với Workflow", () => {
  const staff = [{ id: "VNK01", phase: 2 }, { id: "NV000001", phase: 2 }];
  assert.equal(proposalSeat("hr", "", staff), "NV000001");
  assert.equal(proposalSeat("hr", "VNK01", staff), "VNK01");
  assert.equal(proposalSeat("hr", "", staff.slice(0, 1)), "VNK01");
});
