import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initial,
  dispatch,
  command,
  clockStart as at,
} from "../scripts/marketing-v10/operations";
import { advance } from "../scripts/marketing-v10/suite";
import { extractFacts } from "../scripts/marketing-v10/funnel";
import { checkGraph, sampleGraph } from "../modules/marketing/studio/flow";
import { brands } from "../modules/marketing/studio/templates";
import { handoffs } from "../scripts/marketing-v10/handoff";
import * as mail from "../modules/marketing/studio/mail";

const contact = {
  kind: "capture",
  campaign: "C1",
  name: "Mẫu 10",
  phone: "",
  email: "v10@example.test",
  region: "Đà Nẵng",
  ward: "Hải Châu",
  brand: "GERTIO",
  interest: "Cửa nhôm kính",
  medium: "Website",
  opt: true,
  project: "Nhà mẫu",
};
function room(region = contact.region) {
  const s = initial(at);
  const act = (who: "Marketing", op: unknown, now = at) =>
    dispatch(s, who, command.parse(op), now);
  act("Marketing", { op: "marketing", task: { ...contact, region } });
  const t = s.leads[0];
  return { s, act, t, id: t.id };
}

test("B · Q92 giao ngay khi đồng ý email, không lặp sau 21 phút", () => {
  const { s, t } = room();
  assert.equal(t.stage, 4);
  advance(s, at + 60000);
  advance(s, at + 21 * 60000);
  assert.equal(t.history.filter((x) => x.includes("Giao ")).length, 1);
});
test("B · hủy email vẫn có người nhận, thiếu địa bàn vẫn theo dõi", () => {
  for (const region of ["Đà Nẵng", ""]) {
    const { s, t, id, act } = room(region);
    act("Marketing", {
      op: "marketing",
      task: { kind: "signal", id, event: "Hủy nhận" },
    });
    advance(s, at + 121 * 60000);
    assert.equal(t.stage, region ? 4 : 3);
    assert.equal(s.marketing.jobs[0].status, "Đã chặn");
  }
});
test("B · Bot giữ nguyên kích thước", () => {
  for (const value of ["3,5m", "3.5 m", "3500 mm", "7m"])
    assert.equal(extractFacts("Cửa rộng " + value + " tại Hà Nội").size, value);
});
test("B · Workflow chặn thời gian chờ sai", () => {
  const graph = sampleGraph();
  for (const v of ["-1 giờ", "0 phút", "hôm qua", "2", "10 ngày âm"]) {
    graph[6].value = v;
    assert.ok(checkGraph(graph).length);
  }
  graph[6].value = "4 giờ";
  assert.deepEqual(checkGraph(graph), []);
});
test("B · tất cả thương hiệu Lead có mẫu", () => {
  for (const v of ["CMECH", "GERTIO", "ROMADIO", "PONZIO", "VinaKIN DOOR"])
    assert.ok(Object.hasOwn(brands, v));
});
test("B · lịch tính đủ các giờ dời sang ngày hôm sau", () => {
  const item = {
    day: 2,
    hour: 20,
    count: 4200,
    speed: 1200,
    start: 8,
    end: 21,
    status: "Chờ kiểm tra",
  };
  const slots = mail.reservations([item]);
  assert.equal(slots.get(3 * 24 + 8), 1200);
  assert.equal(slots.get(3 * 24 + 9), 1200);
  assert.equal(slots.get(3 * 24 + 10), 600);
  assert.equal(mail.reservations([{ ...item, count: 1 }]).get(68), 1);
  assert.equal(mail.reservations([{ ...item, status: "Đã dừng" }]).size, 0);
});

test("B · Kinh doanh tra theo mã, tên, email, số điện thoại và đúng người phụ trách", () => {
  const { t } = room();
  const item = { ...t, intake: { ...t.intake, phone: "0900000123" } };
  const saved = {
    state: { leads: [item, item, { ...item, id: "NK-00002", stage: 3 }] },
  };
  for (const key of [item.id, "mau 10", "0900000123", "v10@example.test"]) {
    assert.equal(handoffs(saved, "director", key).length, 1);
    assert.equal(handoffs(saved, "sale", key).length, 0);
  }
  assert.equal(handoffs(saved, "dealer", "").length, 0);
  assert.equal(
    handoffs(
      { state: { leads: [{ ...item, owner: "Hoàng Anh" }] } },
      "sale",
      "",
    ).length,
    1,
  );
});
test("B · dời lịch tránh cả khung đang giữ và không vượt sức chứa", () => {
  const plan = { day: 3, hour: 8, start: 8, end: 21, speed: 1200, count: 1800 };
  const used = new Map([
    [80, 1200],
    [81, 1200],
    [82, 600],
  ]);
  assert.deepEqual(mail.allocate(plan, used), [
    { slot: 82, count: 600 },
    { slot: 83, count: 1200 },
  ]);
  assert.throws(() => mail.allocate({ ...plan, count: 12001 }, used));
  assert.equal(mail.allocate({ ...plan, count: 12000 }, new Map()).length, 10);
});
