import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  command,
  dispatch,
  view,
  clockStart as start,
  type Seat,
} from "../scripts/marketing-v10/operations";
import { advance } from "../scripts/marketing-v10/suite";
import { breakdown } from "../scripts/marketing-v10/cadence";

const minute = 60000;
const plan = {
  kind: "batch",
  channel: "Email",
  asset: "A0",
  group: "",
  title: "Lịch showroom",
  alternate: "Mời anh xem mẫu",
  wait: 1,
  campaign: "C1",
  body: "Mẫu",
  repeat: { times: 3, minutes: 30 },
};
function trial(count = 3) {
  const db = initial(start);
  const run = (task: unknown, at = start, seat: Seat = "Marketing") =>
    dispatch(db, seat, command.parse({ op: "marketing", task }), at);
  for (let i = 0; i < count; i++)
    run({
      kind: "capture",
      campaign: "C1",
      name: "Khách thử " + i,
      phone: "",
      email: "nhom-v10-" + i + "@example.test",
      region: "Đà Nẵng",
      ward: "Hải Châu",
      brand: "GERTIO",
      interest: "Cửa nhôm kính",
      medium: "Website",
      opt: true,
      project: "Nhà mẫu " + i,
    });
  return { db, run, list: db.marketing.batches };
}
test("V10 · Nhu cầu mới của khách mẫu không mở lại quyền gửi", () => {
  const { run, list } = trial(0);
  run({
    kind: "capture",
    campaign: "C1",
    name: "Khách cũ",
    phone: "",
    email: "mau0@example.test",
    region: "Đà Nẵng",
    ward: "Hải Châu",
    brand: "GERTIO",
    interest: "Cửa nhôm kính",
    medium: "Website",
    opt: true,
    project: "Nhà mẫu khác",
  });
  assert.throws(() => run({ ...plan, alternate: undefined }), /NO_CONSENT/);
  assert.equal(list.length, 0);
});
test("V10 · Chia đều A/B, kiểm tra từng kỳ, mỗi người chỉ tính một lượt mở và nhấp", () => {
  const { db, run, list } = trial();
  run(plan);
  assert.equal(list.length, 3);
  const a = list[0];
  assert.deepEqual(
    list.map((x) => x.due),
    [1, 31, 61].map((n) => start + n * minute),
  );
  assert.equal(a.target.length, 3);
  const signal = {
    kind: "response",
    id: a.id,
    lead: a.target[0],
    action: "click",
  };
  assert.throws(() => run(signal), /STALE/);
  advance(db, start + minute - 1);
  assert.equal(a.sent.length, 0);
  advance(db, start + minute);
  advance(db, start + minute);
  assert.equal(a.sent.length, 3);
  assert.throws(
    () => run({ ...signal, lead: "ngoài nhóm" }, start + minute),
    /STALE/,
  );
  run(signal, start + minute);
  run(signal, start + minute);
  run({ ...signal, action: "open" }, start + minute);
  assert.deepEqual(
    breakdown(a).map((x) => [x.variant, x.sent, x.open, x.clicked]),
    [
      ["A", 2, 1, 1],
      ["B", 1, 0, 0],
    ],
  );
  run(
    {
      kind: "signal",
      event: "Hủy nhận",
      id: a.target[0],
      reason: "Khách yêu cầu",
    },
    start + 2 * minute,
  );
  advance(db, start + 31 * minute);
  assert.equal(list[1].blocked, 1);
  assert.deepEqual(
    breakdown(list[1]).map((x) => x.sent),
    [1, 1],
  );
  assert.throws(
    () => run({ ...signal, id: list[1].id }, start + 31 * minute),
    /STALE/,
  );
  assert.equal(list[2].sent.length, 0);
  assert.equal(view(db, "Sale", start).marketing, null);
});
test("V10 · Tạm dừng, tiếp tục không gửi bù, dừng lịch giữ kết quả đã chạy", () => {
  const { run, db, list } = trial(2);
  run({ ...plan, wait: 0 });
  const first = list[0];
  assert.equal(first.sent.length, 2);
  const change = { kind: "schedule", id: first.id, action: "pause" };
  assert.throws(() => run(change, start, "Sale"), /FORBIDDEN/);
  run(change);
  assert.throws(() => run(change), /STALE/);
  advance(db, start + 31 * minute);
  assert.equal(list[1].status, "Tạm dừng");
  run({ ...change, action: "resume" }, start + 31 * minute);
  assert.equal(list[1].status, "Đã bỏ qua");
  assert.equal(list[2].status, "Chờ gửi");
  run({ ...change, action: "stop" }, start + 32 * minute);
  advance(db, start + 70 * minute);
  assert.deepEqual(
    list.map((x) => x.status),
    ["Đã chạy thử", "Đã bỏ qua", "Đã dừng"],
  );
  assert.equal(first.sent.length, 2);
  assert.throws(
    () => run({ ...change, action: "resume" }, start + 71 * minute),
    /STALE/,
  );
});
test("V10 · Mất máy chủ nhiều kỳ chỉ chạy kỳ gần nhất, lịch khác tách biệt", () => {
  const { run, db, list } = trial(2);
  run(plan);
  run({ ...plan, title: "Lịch khác" });
  advance(db, start + 61 * minute);
  assert.deepEqual(
    list.map((x) => x.sent.length),
    [0, 0, 2, 0, 0, 2],
  );
  assert.equal(list[3].status, "Đã bỏ qua");
  assert.equal(list[0].status, "Đã bỏ qua");
});
test("V10 · Từ chối kênh khác, hai tiêu đề trùng, lịch lỗi, thiếu người, ngoài quyền và bấm lặp", () => {
  const { run, list } = trial(1);
  assert.throws(() => run(plan), /INVALID/);
  assert.throws(() => run({ ...plan, channel: "Zalo ZNS" }), /INVALID/);
  assert.throws(() => run({ ...plan, repeat: { times: 99, minutes: 0 } }));
  assert.throws(() => run({ ...plan, alternate: plan.title }), /INVALID/);
  assert.throws(() => run(plan, start, "Sale"), /FORBIDDEN/);
  assert.equal(list.length, 0);
  run({ ...plan, alternate: undefined });
  assert.throws(() => run({ ...plan, alternate: undefined }), /DUPLICATE/);
  assert.equal(list.length, 3);
});
