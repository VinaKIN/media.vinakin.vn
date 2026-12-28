import { TrialStore } from "../scripts/trial/store";
import { roomsKey, readRooms } from "../lib/group/chat-rooms";
import { deviceKey } from "../lib/group/chat-prefs";
import { attentionRows } from "../modules/hub/logic/attention";
import test from "node:test";
import assert from "node:assert/strict";
import { seedRooms, applyRoom } from "../lib/group/chat-rooms";
import { demoView, initialDemo, demoNow } from "../lib/group/demo";
import { emptyPrefs } from "../lib/group/chat-prefs";
import { inbox } from "../modules/hub/logic/inbox";
import { seedAll } from "../lib/crm/sales-seed-web";
const v = demoView(initialDemo(), "director"),
  db = seedAll(demoNow);
test("Chat nhanh · công trình nhận tin khách từ mã mời và ẩn bản đã thu hồi", () => {
  const s = seedRooms(),
    r = s.rooms.find(
      (x) => x.kind === "project" && x.members.some((m) => m.id === "gd"),
    )!;
  r.members.push({
    id: "visitor-x",
    rank: "member",
    outside: true,
    name: "Khách mẫu",
  });
  r.messages.push({
    id: "visit-1",
    by: "visitor-x",
    at: demoNow,
    internal: false,
    text: "Nhờ xem bản vẽ",
  });
  const pick = (state: typeof s) =>
    inbox(state, v, "gd", db, emptyPrefs()).find((x) => x.room.id === r.id)!;
  assert.equal(
    pick(s).messages.find((m) => m.id === "visit-1")?.text,
    "Nhờ xem bản vẽ",
  );
  const next = applyRoom(
    s,
    "visitor-x",
    { op: "recall", room: r.id, message: "visit-1" },
    demoNow,
  );
  assert.equal(
    pick(next).messages.some((m) => m.text === "Nhờ xem bản vẽ"),
    false,
  );
});
import {
  advise,
  agents,
  awaiting,
  customerOf,
  customerStats,
  findAgent,
  matchRoom,
} from "../modules/hub/logic/attention";
import { report } from "../modules/hub/logic/overview";
import { scope } from "../lib/crm/sales-store";
const threads = inbox(seedRooms(), v, "gd", db, emptyPrefs());
const team = threads.find((t) => t.room.kind === "group")!;
const project = threads.find((t) => !!t.project)!;
test("Q96 · gõ @ theo từng trợ lý, tên người và địa chỉ email không phải lệnh", () => {
  assert.equal(agents.length, 11);
  for (const name of agents)
    assert.equal(findAgent("@" + name + " giúp tôi"), name);
  assert.equal(findAgent("văn bản @cskh hẹn"), "CSKH");
  for (const input of ["AI", "@Hoàng Anh", "ten@ai", "@AIx", "@@AI", "@"])
    assert.equal(findAgent(input), undefined);
});
test("Q96 · không đưa dữ liệu nhạy cảm vào nháp trả lời khách", () => {
  const x = report(db);
  for (const q of [
    "điện thoại",
    "giá vốn",
    "chiết khấu",
    "ngân hàng",
    "mật khẩu",
    "CCCD",
  ])
    assert.match(advise("CSKH", q, team, db, x), /ngoài phạm vi/);
  assert.match(advise("CSKH", "hẹn showroom", team, db, x), /showroom/);
});
test("Q98 · đọc tin hoặc trao đổi nội bộ không phải đã phản hồi khách", () => {
  const customer = {
    id: "a",
    by: "dl-1",
    internal: false,
    text: "Xem bản vẽ",
    at: demoNow,
  };
  const answer = { ...customer, id: "b", by: "gd" };
  const room = project.room;
  assert.equal(
    awaiting({ ...room, seen: { gd: "a" } }, [
      customer,
      { ...answer, internal: true },
    ])?.id,
    "a",
  );
  assert.equal(awaiting(room, [customer, answer]), undefined);
  assert.equal(
    awaiting(room, [customer, { ...answer, recalled: true }])?.id,
    "a",
  );
});
test("Phân loại kết hợp, lưu trữ, tìm kiếm không dấu và tin thu hồi", () => {
  assert.equal(matchRoom(team, "phong kinh doanh", "Nhóm", [], []), true);
  assert.equal(
    matchRoom(project, "", "Phân loại", ["Công trình", "Cần trả lời"], []),
    true,
  );
  assert.equal(matchRoom(team, "", "Phân loại", ["Công trình"], []), false);
  assert.equal(matchRoom(team, "", "Tất cả", [], [team.room.id]), false);
  assert.equal(
    matchRoom(team, "", "Phân loại", ["Đã lưu"], [team.room.id]),
    true,
  );
  assert.equal(
    matchRoom(
      {
        ...team,
        messages: team.messages.map((m) => ({
          ...m,
          recalled: true,
          text: "da rut lai",
        })),
      },
      "da rut lai",
      "Tất cả",
      [],
      [],
    ),
    false,
  );
});
test("Thẻ CRM KH-108 dùng số liệu CRM theo quyền, không ghép nhầm khách", () => {
  const ref = db["KH-108"];
  const summary = customerStats(report(db), ref);
  assert.deepEqual(
    [summary.sales, summary.paid, summary.debt],
    [1560000000, 1400000000, 160000000],
  );
  const limited = scope(db, "sale");
  const hidden = report(db).customers.find((c) => !limited[c.id])!;
  const target = {
    ...team,
    room: { ...team.room, link: { kind: "customer" as const, id: hidden.id } },
  };
  assert.equal(customerOf(limited, target), undefined);
  assert.doesNotMatch(
    advise("CongNo", "", target, limited, report(limited)),
    /Còn thu/,
  );
});
test("Q92 · khách web đã phản hồi hoặc rút đồng ý không nằm trong danh sách cần liên hệ", () => {
  const x = report(db),
    sample = x.leads.find((l) => l.web && l.status === "Mới")!;
  assert.ok(sample?.web);
  const alerts = (row: typeof sample) =>
    attentionRows(db, {
      ...x,
      alerts: [{ kind: "Tiếp nhận", title: "Chờ", row, urgent: true }],
    });
  assert.equal(alerts(sample).length, 1);
  assert.equal(
    alerts({ ...sample, web: { ...sample.web, responded: demoNow } }).length,
    0,
  );
  assert.equal(
    alerts({
      ...sample,
      consents: [
        { purpose: "contact", granted: false, at: demoNow, notice: "" },
      ],
    }).length,
    0,
  );
});
test("Nhãn ưu tiên dùng chung với VINAKIN CHAT và không thay đổi đọc tin", () => {
  const p = emptyPrefs();
  p.labels[team.room.id] = "uu-tien";
  const r = inbox(seedRooms(), v, "gd", db, p).find(
    (s) => s.room.id === team.room.id,
  )!;
  assert.equal(matchRoom(r, "", "Phân loại", ["Ưu tiên"], []), true);
  assert.equal(r.unread, 3);
});
test("M8 · hai máy trên kho thử dùng chung nhận tin mới, chống ghi đè và không đồng bộ nháp", () => {
  const store = new TrialStore(),
    base = store.since(0);
  const say = (value: string | null, id: string, member: string) =>
    JSON.stringify(
      applyRoom(
        readRooms(value)!,
        member,
        {
          op: "say",
          id,
          room: team.room.id,
          text: "Tin thử " + id,
          internal: true,
        },
        demoNow,
      ),
    );
  const a = say(null, "a-1", "gd"),
    b = say(null, "b-1", "ql-1");
  assert.equal(store.write(roomsKey, null, a).status, 200);
  assert.equal(store.since(base.rev).values[roomsKey], a);
  const stale = store.write(roomsKey, null, b);
  assert.deepEqual(stale, { status: 409, value: a });
  if (stale.status !== 409) assert.fail("Phải báo xung đột");
  const latest = say(stale.value, "b-1", "ql-1");
  assert.equal(store.write(roomsKey, a, latest).status, 200);
  const s = readRooms(store.since(0).values[roomsKey])!;
  assert.deepEqual(
    inbox(s, v, "gd", db, emptyPrefs())
      .find((t) => t.room.id === team.room.id)
      ?.messages.slice(-2)
      .map((m) => m.text),
    ["Tin thử a-1", "Tin thử b-1"],
  );
  assert.equal(store.write(deviceKey, null, "{}").status, 400);
});
