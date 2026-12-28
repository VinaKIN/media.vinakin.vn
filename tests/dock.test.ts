import assert from "node:assert/strict";
import test from "node:test";
import { applyRoom, seedRooms } from "../lib/group/chat-rooms";
import { demoView, demoNow, initialDemo } from "../lib/group/demo";
import { emptyPrefs } from "../lib/group/chat-prefs";
import { inbox, canShare } from "../modules/hub/logic/inbox";
import { seedAll } from "../lib/crm/sales-seed-web";
import { report } from "../modules/hub/logic/overview";
import { scope } from "../lib/crm/sales-store";
const v = demoView(initialDemo(), "director");
const db = seedAll(demoNow);
const room = "nhom-kinh-doanh";
test("Chat nhanh · không đưa người lạ, đại lý, hồ sơ ngoài quyền vào số đếm", () => {
  const s = seedRooms();
  const rows = inbox(s, v, "gd", db, emptyPrefs());
  assert.equal(rows.find((t) => t.room.id === room)?.unread, 3);
  assert.ok(!rows.find((t) => t.room.id === "nhom-giao-hang"));
  assert.deepEqual(inbox(s, v, "sale-1", db, emptyPrefs()), []);
  assert.deepEqual(
    inbox(s, demoView(initialDemo(), "dealer"), "dl-1", db, emptyPrefs()),
    [],
  );
  const customer = report(db).customers.find((c) => !scope(db, "sale")[c.id])!;
  const team = s.rooms.find((r) => r.id === room)!;
  assert.equal(canShare(customer, team, db), false);
  team.link = { kind: "customer", id: customer.id };
  assert.ok(
    !inbox(
      s,
      demoView(initialDemo(), "sale"),
      "sale-1",
      scope(db, "sale"),
      emptyPrefs(),
    ).some((t) => t.room.id === room),
  );
});
test("Chat nhanh · đã đọc không hoàn thành việc, ghim và nhắc tên dùng chung", () => {
  const msg = {
    op: "say",
    room,
    id: "sample-1",
    text: "@Lê Quang Minh xem giúp",
    internal: true,
  } as const;
  const s = applyRoom(seedRooms(), "sale-1", msg, demoNow);
  assert.throws(() => applyRoom(s, "sale-1", msg, demoNow));
  const prefs = { ...emptyPrefs(), pins: [room] };
  assert.equal(inbox(s, v, "gd", db, prefs)[0].mentioned, true);
  const after = applyRoom(
    s,
    "gd",
    {
      op: "todo",
      room,
      id: "sample-2",
      text: "Hẹn khách",
      owner: "gd",
      due: "2026-12-18",
    },
    demoNow,
  );
  const read = applyRoom(
    after,
    "gd",
    { op: "seen", message: msg.id, room },
    demoNow,
  );
  const t = inbox(read, v, "gd", db, prefs)[0];
  assert.equal(t.unread, 0);
  assert.equal(t.room.todos[0].done, false);
  assert.equal(t.pinned, true);
});
test("Chat nhanh · người gửi không tự duyệt, từ chối thiếu lý do, chặn duyệt lặp", () => {
  const s = applyRoom(
    seedRooms(),
    "sale-1",
    {
      op: "say",
      room,
      id: "ask-1",
      text: "",
      internal: true,
      part: { kind: "ask", to: "gd", text: "Duyệt lịch khảo sát" },
    },
    demoNow,
  );
  const decision = { op: "decide", room, message: "ask-1", ok: true } as const;
  assert.throws(() => applyRoom(s, "sale-1", decision, demoNow));
  assert.throws(() => applyRoom(s, "gd", { ...decision, ok: false }, demoNow));
  const accepted = applyRoom(s, "gd", decision, demoNow);
  assert.throws(() => applyRoom(accepted, "gd", decision, demoNow));
});
