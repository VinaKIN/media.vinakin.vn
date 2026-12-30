import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  clockStart as at,
  dispatch,
  view,
  empty,
  command,
} from "../scripts/marketing-v10/operations";
import { advance } from "../scripts/marketing-v10/suite";
import {
  lifeSummary,
  reminders,
  careGate,
  lateAcceptance,
} from "../scripts/marketing-v10/life";
import { transition } from "../scripts/marketing-v10/browser";
import { randomUUID } from "node:crypto";

const capture = {
  op: "capture",
  device: "mobile",
  name: "Khách thử",
  phone: "0900000123",
  email: "x@example.test",
  segment: "Đại lý",
  brand: "GERTIO",
  source: "Showroom",
  interest: "Cửa nhôm",
  place: { ...empty, kind: "Điểm kinh doanh", region: "Đà Nẵng" },
  note: "Hẹn gọi",
  expected: "",
  request: true,
  ads: false,
  channels: ["Email"],
  proof: "Đồng ý tại quầy",
};
const send = (extra = {}) => command.parse({ ...capture, ...extra });
test("Sale ngoại tuyến · cùng mã, hai thẻ, cùng khách và quyền xem", () => {
  const state = initial(),
    room = { state };
  const req = { cmd: send(), key: randomUUID(), version: 1 };
  transition(room, "Sale", at, req);
  const t = state.leads[0];
  assert.equal(t.owner, "Minh Khang");
  assert.equal(t.stage, 4);
  assert.equal(t.source, "Showroom");
  assert.equal(lateAcceptance(t, at + 119 * 60000), false);
  assert.equal(lateAcceptance(t, at + 120 * 60000), true);
  assert.equal(
    view(state, "Hoàng Anh", at).data.some((r) => r.id === t.id),
    false,
  );
  assert.throws(
    () => transition(room, "Sale", at, { ...req, key: randomUUID() }),
    /STALE/,
  );
  transition(room, "Bảo Trâm", at, { ...req, key: randomUUID(), version: 2 });
  assert.equal(state.leads.length, 105);
  assert.equal(view(state, "Marketing", at).holds.length, 1);
  assert.equal(view(state, "Bảo Trâm", at).holds.length, 0);
  assert.equal(transition(room, "Sale", at, req), false);
  assert.throws(() => transition(room, "Bảo Trâm", at, req), /CONFLICT/);
  assert.throws(() => dispatch(state, "Marketing", send(), at), /FORBIDDEN/);
});
test("Q42 · giữ chủ khách, công trình khác thương hiệu có mã nhu cầu riêng", () => {
  const s = initial();
  dispatch(s, "Sale", send(), at);
  const first = s.leads[0];
  dispatch(
    s,
    "Hoàng Anh",
    send({
      brand: "ROMADIO",
      place: { ...capture.place, region: "Hà Nội", project: "Công trình 2" },
    }),
    at,
  );
  assert.equal(s.leads[0].contactId, first.contactId);
  assert.equal(s.leads[0].owner, "Minh Khang");
  assert.notEqual(s.leads[0].id, first.id);
  assert.equal(
    view(s, "Hoàng Anh", at).data.some((t) => t.id === s.leads[0].id),
    false,
  );
});
test("Q92 · thiếu địa bàn có người trực, ngoài vùng chờ QLKD, đúng đội mới được giao", () => {
  const s = initial();
  dispatch(s, "Sale", send({ place: empty }), at);
  assert.equal(s.leads[0].stage, 3);
  assert.match(s.leads[0].basis, /Marketing/);
  dispatch(
    s,
    "Hoàng Anh",
    send({ phone: "0900000124", email: "", channels: [] }),
    at,
  );
  const t = s.leads[0];
  assert.equal(t.stage, 3);
  assert.throws(
    () => dispatch(s, "QLKD 2", { op: "resolveArea", id: t.id }, at),
    /FORBIDDEN/,
  );
  dispatch(s, "QLKD", { op: "resolveArea", id: t.id }, at);
  assert.equal(t.owner, "Minh Khang");
});
test("Q95 · Sale bật, khách đồng ý, dừng khi nhận tư vấn, từ chối và giới hạn tần suất", () => {
  const s = initial();
  dispatch(s, "Sale", send({ request: false }), at);
  const t = s.leads[0],
    id = t.id;
  assert.match(careGate(s, t, "Email", at), /Sale/);
  dispatch(s, "Sale", { op: "life", id, event: "Nhờ chăm sóc" }, at);
  const plan = command.parse({
    op: "nurture",
    id,
    channel: "Email",
    kind: "Khách mới",
    delay: 1,
  });
  dispatch(s, "Marketing", plan, at);
  assert.throws(() => dispatch(s, "Marketing", plan, at), /CONFLICT/);
  dispatch(s, "Sale", { op: "take", id }, at);
  advance(s, at + 60000);
  assert.equal(t.life?.runs[0].status, "Đã dừng");
  dispatch(s, "Sale", { op: "life", id, event: "Nhờ chăm sóc" }, at + 60001);
  dispatch(s, "Marketing", plan, at + 60002);
  advance(s, at + 121000);
  assert.equal(t.life?.runs[1].status, "Đã gửi thử");
  assert.match(careGate(s, t, "Email", at + 122000), /24/);
  dispatch(
    s,
    "Marketing",
    { op: "life", id, event: "Rút đồng ý" },
    at + 123000,
  );
  assert.match(careGate(s, t, "Email", at + 86400000 * 2), /đồng ý/);
});
test("Sau giao hàng chỉ nhắc nội bộ, mua lại khi vượt 1,5 chu kỳ đã biết", () => {
  const s = initial();
  dispatch(s, "Sale", send(), at);
  const t = s.leads[0],
    id = t.id;
  dispatch(s, "Sale", { op: "take", id }, at);
  dispatch(
    s,
    "Sale",
    {
      op: "life",
      id,
      event: "Đã giao hàng",
      cycle: 10,
      warranty: at + 86400000,
    },
    at,
  );
  assert.equal(
    lifeSummary(s.leads, s.marketing.sales).get(id)?.history,
    "Đã mua",
  );
  assert.equal(
    reminders(t, at + 15 * 86400000).includes("Đến kỳ mua lại"),
    false,
  );
  assert.equal(
    reminders(t, at + 15 * 86400000 + 1).includes("Đến kỳ mua lại"),
    true,
  );
  assert.ok(reminders(t, at).includes("Hỏi thăm sau giao"));
  assert.equal(t.life?.request, false);
});
