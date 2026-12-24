import assert from "node:assert/strict";
import test from "node:test";
import { type Stop, type Trip, type Visit, transition } from "../modules/visits/logic/routes";
import {
  timeVN,
  todayOf,
  overdue,
  planNotes,
  personalOrder,
  canReview,
  labelOf,
} from "../modules/visits/logic/today";
import { measure } from "../modules/visits/logic/summary";
const day = "2026-12-18";
const leader = { id: "D", leader: true },
  sale = { id: "A", leader: false };
const staff = [
  { id: "A", name: "An Đạt" },
  { id: "B", name: "Anh Minh" },
];
const clients = [
  { id: "01", name: "Đại lý An", city: "Hà Nội", owner: "A" },
  { id: "02", name: "Minh Đức", city: "Đà Nẵng", owner: "A" },
];
function stop(id: string, time: string, patch: Partial<Stop> = {}): Stop {
  return { id, customer: "01", site: "Điểm " + id, time, day, events: [], links: [], extra: false, ...patch };
}
function route(id: string, stops: Stop[], patch: Partial<Trip> = {}): Trip {
  return {
    id,
    owner: "A",
    creator: "A",
    week: "2026-12-14",
    title: "Tuyến A",
    version: 1,
    stops,
    status: "Đã duyệt",
    costs: [],
    history: [],
    summary: "",
    ...patch,
  };
}
const report = { result: "Đã gặp", person: "", feedback: "", brand: "", needs: "", stock: "" };
const arrive: Visit = {
  id: "in",
  kind: "in",
  at: day + "T02:00:00Z",
  received: day + "T02:00:01Z",
  photo: true,
  accuracy: 8,
  distance: 10,
  issues: [],
  reason: "",
  offline: false,
};
const out: Visit = { ...arrive, kind: "out", id: "out", at: day + "T02:30:00Z", received: day + "T02:30:01Z" };
const active = stop("open", "09:00", { events: [arrive] });
const done = stop("done", "10:00", { events: [arrive, out], report });
const waiting = stop("verify", "11:00", {
  events: [{ ...arrive, issues: ["RANGE", "GPS", "PHOTO"], photo: false }, out],
  report,
});
const project = (routes: Trip[], clock = "11:45", actor = leader) =>
  todayOf(routes, actor, staff, clients, day, clock);
test("Q76 · Giờ Việt Nam, qua đúng phút hẹn mới nhắc khi chưa có mốc đến", () => {
  const s = stop("a", "09:00"),
    x = { s, r: route("r", [s]) };
  assert.equal(timeVN("2026-12-17T17:00:00Z"), "00:00");
  assert.equal(timeVN(arrive.at), "09:00");
  assert.equal(overdue(x, day, "08:59"), false);
  assert.equal(overdue(x, day, "09:00"), false);
  assert.equal(overdue(x, day, "09:01"), true);
  assert.equal(overdue({ ...x, s: active }, day, "09:01"), false);
  assert.equal(overdue({ ...x, r: { ...x.r, status: "Đã kết thúc" } }, day, "11:00"), false);
  assert.equal(labelOf(x, day, "09:01"), "Quá giờ hẹn");
  assert.equal(project([x.r], "").alerts.length, 0);
});
test("Q76 · Một người trùng lịch giữa hai tuyến, nhiều tỉnh và lọc không dấu", () => {
  const a = route("r1", [stop("a", "14:00")]),
    b = route("r2", [stop("b", "14:00", { customer: "02" })]);
  const c = route("r3", [stop("c", "14:00")], { owner: "B" });
  const routes = [a, b, c],
    before = structuredClone(routes),
    data = project(routes);
  assert.deepEqual(data.alerts.map((a) => a.kind).sort(), ["area", "collision"]);
  const result = data.filter({ owner: "A", city: "Đà Nẵng", search: "minh duc" });
  assert.equal(result.rows.length, 1);
  assert.equal(result.alerts.length, 2);
  assert.equal(data.filter({ owner: "B", city: "", search: "" }).alerts.length, 0);
  assert.equal(data.filter({ owner: "", city: "", search: "an dat" }).rows.length, 2);
  assert.deepEqual(planNotes(routes, clients, "A", "r1", a.stops), [
    "Trùng giờ hẹn · 18/12/2026 14:00",
    "Nhiều tỉnh/thành · 18/12/2026 · Hà Nội, Đà Nẵng",
  ]);
  assert.deepEqual(planNotes([a, c], clients, "A", "r1", a.stops), []);
  assert.deepEqual(routes, before);
});
test("Q72 · Sale chỉ thấy tuyến bản thân, bỏ nháp và tuyến trả lại, giữ lượt khác ngày để Check-out", () => {
  const old = { ...active, day: "2026-12-17" },
    r = route("a", [old, done]);
  const scope = project(
    [
      r,
      route("b", [waiting], { owner: "B" }),
      route("c", [waiting], { status: "Nháp" }),
      route("d", [waiting], { status: "Trả lại" }),
    ],
    "11:45",
    sale,
  );
  assert.equal(scope.rows.length, 1);
  assert.equal(scope.previous[0].s.id, old.id);
  assert.equal(scope.alerts.length, 1);
  assert.equal(scope.alerts[0].kind, "open");
  assert.equal(scope.byPerson.has("B"), false);
  assert.equal(measure(scope.rows, [], [r]).active, 0);
});
test("Q76 · Nhắc Check-out đúng lượt, không giục khi buổi gặp còn trong lịch", () => {
  const next = stop("b", "11:30"),
    r = route("r", [active, next]);
  assert.equal(project([r], "11:29").alerts.length, 0);
  assert.deepEqual(
    project([r], "11:30").alerts.map((a) => a.kind),
    ["open"],
  );
  assert.deepEqual(
    project([r], "11:31").alerts.map((a) => a.kind),
    ["open", "overdue"],
  );
  assert.ok(personalOrder({ s: active, r }, day, "11:00") < personalOrder({ s: next, r }, day, "11:00"));
  assert.ok(personalOrder({ s: next, r }, day, "11:00") < personalOrder({ s: done, r }, day, "11:00"));
});
test("Ưu tiên xác minh và nhắc báo cáo thiếu trước lượt quá giờ, giữ nguyên nhóm khi lọc", () => {
  const r = route("a", [stop("a", "08:00"), { ...done, report: undefined }, waiting]);
  const scope = project([r], "11:30");
  assert.deepEqual(
    scope.alerts.map((a) => a.kind),
    ["verify", "report", "overdue"],
  );
  assert.deepEqual(scope.filter({ owner: "A", city: "", search: "" }).alerts, scope.alerts);
});
test("Q72, Q76 · Gộp lỗi bằng chứng, chống tự xác minh và không cộng trùng KPI", () => {
  const r = route("r", [waiting, done, { ...done, id: "extra", extra: true, time: "15:00" }]);
  const alerts = project([r]).alerts;
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].detail, /GPS yếu/);
  assert.match(alerts[0].detail, /Thiếu ảnh/);
  assert.equal(canReview(r, { id: "A", leader: true }), false);
  assert.equal(canReview({ ...r, creator: "D" }, leader), false);
  assert.equal(canReview(r, leader), true);
  const op = { action: "review" as const, stop: "verify", accept: true, reason: "Đã đối chiếu" };
  const cmd = { route: r.id, version: 1, key: "OK", op };
  assert.throws(() => transition(r, cmd, { id: "A", leader: true }, out.at, false));
  const after = transition(r, cmd, leader, out.at, false);
  assert.equal(project([after]).alerts.length, 0);
  const before = measure(project([r]).rows, [], [r]);
  assert.equal(before.plan, 2);
  assert.equal(before.done, 2);
  assert.equal(before.validPlan, 1);
  assert.equal(measure(project([after]).rows, [], [after]).validPlan, 2);
  assert.throws(() => transition(after, cmd, leader, out.at, false));
});
