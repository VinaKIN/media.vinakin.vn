import assert from "node:assert/strict";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import test from "node:test";
import {
  command,
  issues,
  dayOf,
  meters,
  monday,
  operation,
  state,
  transition,
  type Actor,
  type Op,
  type Trip,
  type Evidence,
} from "../modules/visits/logic/routes";
import { entries, measure } from "../modules/visits/logic/summary";
import { members, searchTeam, project } from "../modules/visits/logic/tracking";
import { settings, vault } from "../modules/visits/server/vault";
import { handleWork } from "../modules/visits/server/work";

const owner = { id: "A", leader: true },
  leader = { id: "B", leader: true },
  route = uuid(),
  day = "2026-12-24";
const target = { id: "x", site: "Cửa hàng A", customer: "C", time: "09:00", day };
const plan: Op = { action: "plan", week: "2026-12-21", title: "Kế hoạch", points: [target] };
const now = "2026-12-24T03:00:00Z",
  later = "2026-12-24T03:15:00Z";
const position = { lat: 10, lng: 106, accuracy: 10 },
  config = { accuracy: 50, minimum: 5, skew: 3, radius: 100 };
const good = { config, ref: position };
const enter: Op = { action: "in", stop: "x", position, photo: "test", reason: "", deviceAt: now, offline: false };
const leave: Op = {
  ...enter,
  action: "out",
  deviceAt: later,
  report: { result: "Xong", stock: "", person: "", feedback: "", needs: "", brand: "" },
};
const approve: Op = { action: "decide", accept: true, reason: "" };
function act(r: Trip | undefined, op: Op, actor: Actor = owner, evidence: Evidence = good, open = false) {
  return transition(
    r,
    command.parse({ route, key: uuid(), op, version: r?.version ?? 0 }),
    actor,
    op.action === "out" ? later : now,
    open,
    evidence,
  );
}
const draft = act(undefined, plan),
  pending = act(draft, { action: "submit" }),
  approved = act(pending, approve, leader);
test("Theo dõi theo ngày và khu vực, đếm riêng điểm đã đến và lượt hợp lệ", () => {
  const team = [
    { id: "A", name: "Đức Huy" },
    { id: "B", name: "Minh Khang" },
  ];
  const clients = [{ id: "C", city: "Huế", owner: "A", name: "Cửa hàng" }];
  const active = act(approved, enter);
  const review = act(active, { ...leave, offline: true });
  const done = act(active, leave);
  const roster = (r: Trip, d = day, area = "") => members([draft, pending, r], team, clients, d, area, true);
  const lead = roster(active)[0];
  assert.deepEqual([lead.rows.length, lead.arrived, lead.done, lead.status], [1, 1, 0, "active"]);
  assert.equal(roster(review)[0].status, "review");
  assert.equal(roster(review)[0].done, 0);
  assert.equal(roster(done)[0].status, "visited");
  assert.equal(roster(done)[0].done, 1);
  assert.equal(roster(done, "2026-12-25")[0].arrived, 0);
  assert.equal(roster(done, day, "Huế").length, 1);
  assert.equal(roster(done, day, "Hà Nội").length, 0);
  assert.equal(searchTeam(roster(done), "duc huy")[0].id, "A");
  assert.equal(searchTeam(roster(done), "nv0002")[0].id, "B");
});
test("Mốc GPS đã mở được vẽ đúng hướng và không chia cho 0 khi trùng vị trí", () => {
  assert.deepEqual(project([]), []);
  const [a, b] = project([position, { ...position, lat: 11, lng: 107 }]);
  assert.ok(b.x > a.x && b.y < a.y);
  assert.deepEqual(project([position, position]), [
    { x: 450, y: 255 },
    { x: 450, y: 255 },
  ]);
});
test("Ngày giờ Việt Nam, tuần và khoảng cách", () => {
  assert.equal(dayOf("2026-12-20T17:00:00Z"), "2026-12-21");
  assert.equal(monday(day), "2026-12-21");
  assert.equal(monday("2027-01-03"), "2026-12-28");
  assert.equal(meters(position, position), 0);
  assert.equal(Math.round(meters(position, { ...position, lat: 10.01 })), 1112);
  assert.throws(() => act(undefined, { ...plan, points: [target, { ...target, id: "z" }] }), /tuần/);
  assert.throws(() => act(undefined, { ...plan, week: day }), /tuần/);
});
test("Duyệt đúng người, trả lại có lý do và khóa kế hoạch", () => {
  assert.throws(() => act(pending, approve), /tự duyệt/);
  assert.throws(() => act(pending, approve, { ...leader, leader: false }), /quyền/);
  assert.throws(() => act(pending, { ...approve, accept: false }, leader), /lý do/);
  assert.equal(act(act(pending, { ...approve, accept: false, reason: "Sửa" }, leader), plan).status, "Nháp");
  assert.throws(() => act(approved, plan), /Trạng thái/);
  assert.throws(() => act(pending, enter), /Trạng thái/);
  assert.throws(() => act(approved, enter, leader), /quyền/);
  assert.throws(
    () => transition(approved, { route, op: enter, key: uuid(), version: 1 }, owner, now, false, good),
    /cập nhật/,
  );
});
test("Chặn mở hai lượt, ra trước vào, sai dữ liệu, không nhập doanh số hoặc người duyệt từ trình duyệt", () => {
  assert.throws(() => act(approved, enter, owner, good, true), /check-out/);
  assert.throws(() => act(approved, leave), /Trạng thái/);
  assert.equal(operation.safeParse({ ...leave, report: { ...leave.report, result: " " } }).success, false);
  assert.equal(operation.safeParse({ ...enter, position: { ...position, lng: 181 } }).success, false);
  assert.equal(operation.safeParse({ ...approve, actor: "X" }).success, false);
  assert.equal(operation.safeParse({ action: "expense", amount: 1.5, note: "", category: "Khác" }).success, false);
  assert.equal(operation.safeParse({ action: "link", record: "x", stop: "x", revenue: 99 }).success, false);
  assert.throws(() => act(approved, { ...enter, position: undefined }), /lý do/);
  assert.throws(() => act(approved, { ...enter, photo: undefined }), /lý do/);
});
test("Chưa xác minh, GPS yếu, ngoài điểm, trùng ảnh, giờ bất thường, mất mạng đều chờ xem xét", () => {
  const flagged = act(
    approved,
    {
      ...enter,
      reason: "Lỗi GPS",
      offline: true,
      position: { ...position, lat: 11, accuracy: 400 },
      deviceAt: later,
    },
    owner,
    { ...good, duplicate: true },
  );
  const out = act(flagged, { ...leave, position: undefined, photo: undefined, reason: "Thiếu quyền" }, owner, {
    config,
  });
  const s = out.stops[0];
  for (const flag of ["NEW", "MISSING", "PHOTO", "GPS", "RANGE", "DUP", "OFFLINE", "TIME", "SHORT"] as const)
    assert.ok(issues(s).includes(flag));
  assert.equal(state(s), "Chờ xác minh");
  assert.equal(measure(entries([out]), [], [out]).done, 0);
  assert.throws(() => act(out, { action: "finish", summary: "Xong" }), /chờ/);
  const review: Op = { action: "review", accept: true, reason: "Đã kiểm tra", stop: "x" };
  assert.throws(() => act(out, review), /tự duyệt/);
  assert.equal(state(act(out, review, leader).stops[0]), "Hoàn thành");
  assert.equal(state(act(out, { ...review, accept: false }, leader).stops[0]), "Không đạt");
  assert.equal(state(s), "Chờ xác minh");
});
test("Báo cáo tính đơn một lần, không ghi nhận phát sinh chưa duyệt và tránh tràn tiền", () => {
  const done = act(act(approved, enter), leave);
  const linked = act(done, { action: "link", record: "order", stop: "x" });
  const paid = act(linked, { action: "expense", amount: 100, note: "", category: "Di chuyển" });
  const m = measure(
    entries([paid]),
    [{ id: "order", customer: "C", revenue: 400, kind: "order", href: "" }],
    [paid],
  );
  assert.deepEqual([m.done, m.minutes, m.revenue, m.orders, m.average], [1, 15, 400, 1, 100]);
  assert.throws(
    () => act(paid, { action: "expense", amount: Number.MAX_SAFE_INTEGER, note: "", category: "Khác" }),
    /chi phí/,
  );
  const extra = act(paid, { action: "extra", point: { ...target, id: "y", time: "10:00" }, reason: "Khách mời" });
  assert.throws(() => act(extra, { ...enter, stop: "y" }), /lý do/);
  assert.equal(act(paid, { action: "finish", summary: "Xong" }).status, "Đã kết thúc");
});
test("Mặc định tắt, không lẫn dữ liệu giữa đơn vị hoặc hồ sơ", async () => {
  assert.equal(settings({} as NodeJS.ProcessEnv), undefined);
  if (!settings()) assert.equal((await handleWork(new Request("http://localhost/api/work/routes"))).status, 503);
  const secret = randomBytes(32),
    v = vault(secret, "A"),
    blob = v.seal("a", { site: "shop" });
  assert.deepEqual(v.read("a", blob), { site: "shop" });
  assert.throws(() => v.read("b", blob));
  assert.throws(() => vault(secret, "B").read("a", blob));
});
