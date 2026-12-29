import { advance } from "../scripts/marketing-v10/suite";
import { test } from "node:test";
import { guess, inspectRows } from "../scripts/marketing-v10/ui/imports/logic";
import assert from "node:assert/strict";
import {
  initial,
  view,
  dispatch,
  clockStart as now,
  command,
} from "../scripts/marketing-v10/operations";
import * as b from "../scripts/marketing-review/operations";
import { transition } from "../scripts/marketing-v10/browser";
import {
  createJourney,
  issues,
  deadline,
  simulate,
  when,
  approver,
  type Action,
  type Plan,
  node,
  eligible,
  metrics,
  migrateTime,
} from "../scripts/email-hub/engine";

function setup() {
  const s = initial();
  const run = (
    action: Action,
    u:
      | "Marketing"
      | "Huy"
      | "Giám đốc"
      | "Quản trị"
      | "Sale"
      | "Bảo Trâm" = "Marketing",
    at = now,
  ) => dispatch(s, u, command.parse({ op: "email", action }), at);
  const hub = () => view(s, "Marketing", now).email!;
  const people = () => hub().examples;
  const journey = () => hub().plans[0];
  const start = () => run({ kind: "enroll", id: "E1", leads: people() });
  return { s, run, hub, people, journey, start };
}
test("Tới giờ đọc lại đồng ý và thẻ dừng, không gửi lặp khi mở lại", () => {
  const { start, s, people, hub } = setup();
  start();
  const [a, b] = people();
  s.marketing.grants[a] = { Email: false };
  s.email!.plans[0].stopTag = "Dừng";
  s.email!.tags[b] = ["Dừng"];
  const at = now + 2 * 86400000;
  advance(s, at);
  advance(s, at + 1);
  assert.equal(metrics(hub().events).delivered, 8);
  assert.equal(hub().runs[0].stop, "Đã ngừng nhận");
  assert.equal(hub().runs[1].stop, "Có thẻ dừng");
});

test("V10 và V10B mở cùng cấu trúc, không đổi số Lead và không trao quyền Quản trị", () => {
  const { s, hub } = setup();
  assert.equal(s.leads.length, 104);
  assert.equal(hub().examples.length, 5);
  const other = b.initial();
  assert.deepEqual(b.view(other, "Marketing", now).email, hub());
  assert.equal(view(s, "Quản trị", now).email, null);
  assert.equal(view(s, "Sale", now).email, null);
  b.dispatch(
    other,
    "Marketing",
    {
      op: "email",
      action: { kind: "enroll", id: "E1", leads: hub().examples },
    },
    now,
  );
  assert.equal(other.email?.runs.length, 5);
  assert.equal(s.email, undefined);
});
test("Gắn thẻ không chạy. Phải xác nhận. Cùng một nhu cầu chỉ nhận catalogue một lần", () => {
  const { people, run, start, hub, s } = setup();
  run({ kind: "tag", leads: people(), name: "Tư vấn" });
  assert.equal(hub().runs.length, 0);
  start();
  start();
  assert.equal(hub().runs.length, 5);
  assert.equal(metrics(hub().events).delivered, 5);
  const original = JSON.stringify(s);
  assert.ok(simulate(hub().plans[0], now, "Trả lời").length);
  assert.equal(JSON.stringify(s), original);
});
test("Chặn tiêu đề trùng, hủy nhận bị gỡ, số liệu thiếu nguồn và giờ quá khứ", () => {
  const plan = createJourney(0, "C1", "GERTIO");
  const first = plan.steps[0];
  plan.steps.push({ ...first, key: "copy" });
  first.footer = false;
  first.body = "Tăng 76%";
  plan.start = now - 1;
  assert.ok(issues(plan, now).length >= 4);
  assert.ok(when("2027-11-07T11:30") > when("2027-07-11T11:30"));
});
test("Huy soạn thì chỉ Giám đốc duyệt. Chặn duyệt sai, trả không lý do và ghi đè bản cũ", () => {
  const { run, hub } = setup();
  const draft = createJourney(0, "C1", "GERTIO");
  draft.targets = hub().examples;
  run({ kind: "save", draft }, "Huy");
  const p = hub().plans.at(-1)!;
  const id = p.id;
  const old = structuredClone(p);
  run({ kind: "submit", id }, "Huy");
  assert.throws(() => run({ kind: "save", draft: old }, "Huy"));
  assert.throws(() => run({ kind: "approve", id }, "Huy"));
  assert.throws(() => run({ kind: "approve", id }, "Quản trị"));
  assert.throws(() => run({ kind: "return", id, reason: " " }, "Giám đốc"));
  run({ kind: "approve", id }, "Giám đốc");
  assert.equal(hub().plans.at(-1)?.status, "Đã duyệt");
});
test("24 giờ duyệt trừ cuối tuần và ngày lễ, ủy quyền còn hiệu lực mới được áp dụng", () => {
  const t = when("2027-01-09T11:00");
  assert.equal(deadline(t, 24, ["2027-01-11"]), when("2027-01-12T23:00"));
  assert.equal(deadline(t, 20, []), when("2027-01-12T03:00"));
  const p: Plan = {
    ...createJourney(0, "C1", "GERTIO"),
    author: "Marketing",
    submitted: t,
  };
  assert.equal(approver(p, t, { from: t, until: t + 1 }), "Giám đốc");
  assert.equal(approver(p, t + 1, { from: t, until: t + 1 }), "Huy");
});
test("Hẹn một chỗ, đổi và hủy. Phiên bản mới không đổi bốn lịch cũ", () => {
  const { start, run, people, hub, journey } = setup();
  start();
  const [lead, next] = people();
  const book = {
    kind: "book",
    lead,
    id: "E1",
    at: now + 40 * 60000,
    place: "Showroom",
  } as const;
  run(book);
  assert.throws(() => run({ ...book, lead: next }));
  assert.equal(hub().bookings[0].reminders.length, 1);
  const old = hub().runs[1].due;
  run({ kind: "fork", id: "E1" });
  const id = hub().plans.at(-1)!.id;
  run({ kind: "submit", id });
  run({ kind: "approve", id }, "Huy");
  run({ kind: "activate", id });
  assert.equal(hub().runs.filter((r) => !r.stop && r.plan === "E1").length, 4);
  assert.equal(hub().runs[1].due, old);
  assert.equal(journey().status, "Ngừng nhận mới");
  run({ kind: "move", id, leads: [next] });
  assert.equal(hub().runs[1].plan, id);
  assert.equal(metrics(hub().events).delivered, 5);
  assert.ok(migrateTime(now - 1, now) > now);
  run({ ...book, at: book.at + 3600000 });
  run({ kind: "cancel", lead, id: "E1" });
  assert.equal(hub().bookings.filter((r) => r.active).length, 0);
});
test("Phản hồi lặp, thư vắng mặt, máy quét, hủy nhận và kiểm quyền theo nhu cầu", () => {
  const { s, start, run, people, hub } = setup();
  start();
  const [a, c, d, e] = people();
  const signal = {
    kind: "signal",
    id: "E1",
    lead: a,
    event: "Thư vắng mặt",
    ref: "a",
  } as const;
  run(signal);
  run({ ...signal, event: "Máy quét", ref: "b" });
  assert.equal(hub().tasks.length, 0);
  assert.equal(metrics(hub().events).clicks, 0);
  const ask = { ...signal, event: "Hỏi báo giá", lead: c, ref: "q" } as const;
  run(ask);
  run(ask);
  assert.equal(hub().tasks.length, 1);
  assert.equal(hub().runs.filter((r) => !!r.stop).length, 1);
  assert.equal(view(s, "Sale", now).emailTasks.length, 0);
  assert.equal(view(s, "Hoàng Anh", now).emailTasks.length, 1);
  run({ ...signal, event: "Hủy nhận", lead: d, ref: "d" });
  assert.equal(s.marketing.grants[d].Email, false);
  assert.ok(
    eligible(
      hub(),
      s,
      s.leads.find((t) => t.id === d)!,
      "Email",
    ),
  );
  run({ ...signal, event: "Hỏi báo giá", lead: e, ref: "x" });
  run({ kind: "handle", lead: e, result: "Đã nhận" }, "Sale");
  assert.throws(() =>
    run({ kind: "handle", lead: e, result: "Đã nhận" }, "Bảo Trâm"),
  );
});
test("Đơn trùng và hủy không cộng doanh số, sai thương hiệu bị từ chối", () => {
  const { s, hub, people, run, start } = setup();
  start();
  const lead = people()[0];
  const event = {
    kind: "signal",
    id: "E1",
    event: "Đơn xác nhận",
    lead,
    ref: "DH1",
  } as const;
  const before = JSON.stringify(s.marketing.sales);
  run(event);
  run(event);
  assert.equal(metrics(hub().events).orders, 1);
  run({ ...event, event: "Hủy đơn" });
  assert.equal(metrics(hub().events).orders, 0);
  assert.equal(JSON.stringify(s.marketing.sales), before);
  assert.throws(() =>
    run({ ...event, lead: s.leads.find((t) => t.brand === "ROMADIO")!.id }),
  );
});
test("Hai thẻ lưu cùng bản nháp và sơ đồ một trăm khối", () => {
  const { s, run, hub } = setup();
  const p = createJourney(6, "C1", "GERTIO");
  p.steps = Array.from({ length: 100 }, (_, i) => node("Chờ", "w" + i));
  p.steps[99] = node("Email", "end");
  run({ kind: "save", draft: p });
  const draft = structuredClone(hub().plans.at(-1)!);
  run({ kind: "save", draft });
  assert.throws(() => run({ kind: "save", draft }));
  const room = { state: s };
  const request = {
    version: s.version,
    key: crypto.randomUUID(),
    cmd: {
      op: "email",
      action: { kind: "tag", leads: hub().examples, name: "V1" },
    },
  };
  assert.equal(transition(room, "Marketing", now, request), true);
  assert.equal(transition(room, "Marketing", now, request), false);
  assert.throws(
    () =>
      transition(room, "Marketing", now, {
        ...request,
        key: crypto.randomUUID(),
      }),
    /STALE/,
  );
});

test("Nhiều công trình giữ người phụ trách, chờ phân công khi thiếu vùng", () => {
  const { s, run, people, start, hub } = setup();
  const [one, two, three] = people();
  const original = s.leads.find((t) => t.id === one)!;
  const related = s.leads.find((t) => t.id === two)!;
  const missing = s.leads.find((t) => t.id === three)!;
  related.contactId = original.contactId;
  for (const item of [related, missing]) {
    item.stage = 1;
    item.owner = "Chờ phân công";
    item.intake!.phone = "0900000000";
  }
  related.place.region = "Đà Nẵng";
  related.place.ward = "Hải Châu";
  missing.place.region = "";
  missing.place.ward = "";
  start();
  for (const lead of [two, three])
    run({ kind: "signal", id: "E1", lead, event: "Hỏi báo giá", ref: lead });
  assert.equal(related.owner, original.owner);
  assert.equal(related.nearby, "Bảo Trâm");
  assert.equal(missing.stage, 3);
  assert.equal(hub().runs.find((r) => r.lead === one)?.stop, "");
  assert.equal(view(s, "Khánh Vy", now).emailTasks.length, 1);
  assert.equal(view(s, "Bảo Trâm", now).emailTasks.length, 0);
  assert.equal(view(s, "QLKD", now).emailTasks.length, 0);
  assert.equal(view(s, "QLKD 2", now).emailTasks.length, 1);
});
test("Nhập tệp xét từng dòng, không tự cho phép gửi hoặc hồi sinh liên hệ đã hủy", () => {
  const header = [
    "Email",
    "Số điện thoại",
    "Loại hàng hóa quan tâm",
    "Đồng ý Email",
    "Căn cứ đồng ý",
  ];
  const rows = [
    header,
    ["lead@example.test", "", "Cửa nhôm kính", "Có", ""],
    ["lead@example.test", "", "Cửa nhôm kính", "Có", "ref"],
    ["", "0900000000", "Mặt dựng", "", ""],
    ["err", "", "", "", ""],
  ];
  assert.throws(() => inspectRows(rows, guess(["Sai cột"]), new Map()));
  const list = inspectRows(rows, guess(header), new Map());
  assert.equal(list.length, 4);
  assert.equal(list.filter((t) => t.issues.length).length, 2);
  assert.ok(list[1].duplicate);
  const { s, hub, start, people, run } = setup();
  start();
  const t = s.leads.find((x) => x.id === people()[0])!;
  const candidate = { ...t, id: "NK-1", intake: list[0] };
  assert.equal(eligible(hub(), s, candidate, "Email"), "Thiếu đồng ý");
  assert.equal(
    eligible(hub(), s, { ...candidate, intake: list[2] }, "Email"),
    "Thiếu địa chỉ Email",
  );
  run({ kind: "signal", id: "E1", event: "Hủy nhận", ref: "U1", lead: t.id });
  assert.equal(
    eligible(hub(), s, { ...candidate, intake: list[1] }, "Email"),
    "Đã ngừng nhận",
  );
});
