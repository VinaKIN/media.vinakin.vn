import test from "node:test";
import assert from "node:assert/strict";
import { chatHeads, dismissedRooms } from "../modules/hub/logic/heads";
import { groupChoices } from "../modules/hub/logic/quick-groups";
import { inbox } from "../modules/hub/logic/inbox";
import { emptyPrefs } from "../lib/group/chat-prefs";
import { applyRoom, seedRooms } from "../lib/group/chat-rooms";
import { demoNow, demoView, initialDemo } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";

const prefs = emptyPrefs();
const db = seedAll(demoNow);
const view = demoView(initialDemo(), "director");
const rows = inbox(seedRooms(), view, "gd", db, prefs);

test("Chat nhanh · tắt từng bong bóng, không tự lấp chỗ, giữ ghim và tin nhắn", () => {
  const ids = chatHeads(rows, prefs, []).map((t) => t.room.id);
  const pinned = { ...prefs, pins: [ids[0]] };
  const hidden = dismissedRooms(
    JSON.stringify([ids[0], ids[2], ids[0], null, 4]),
  );
  assert.deepEqual(hidden, [ids[0], ids[2]]);
  assert.deepEqual(
    chatHeads(rows, pinned, [], hidden).map((t) => t.room.id),
    [ids[1]],
  );
  assert.deepEqual(chatHeads(rows, pinned, [], ids), []);
  assert.equal(chatHeads(rows, pinned, [], [])[0].room.id, ids[0]);
  assert.deepEqual(pinned.pins, [ids[0]]);
  assert.deepEqual(dismissedRooms("{"), []);
  assert.deepEqual(dismissedRooms('{"id":"gd"}'), []);
  assert.equal(
    dismissedRooms(JSON.stringify([...ids, "a", "b", "c"])).length,
    6,
  );
});

test("Chat nhanh · nhóm được thêm hiện trước ghim, không cấp quyền từ mã lưu", () => {
  const ids = rows.slice(0, 5).map((t) => t.room.id);
  const pinned = { ...prefs, pins: ids };
  const added = ["khong-co-quyen", ids[4], ids[4]];
  const heads = chatHeads(rows, pinned, [], [], added);
  assert.deepEqual(
    heads.map((t) => t.room.id),
    [ids[4], ...ids.slice(0, 4)],
  );
  assert.deepEqual(
    chatHeads(rows, pinned, [], [ids[4]], added).map((t) => t.room.id),
    ids.slice(0, 4),
  );
});

test("Q98 · tạo nhóm nội bộ và thêm người bằng lệnh dùng chung của Chat", () => {
  const id = "nhom-nhanh-3012";
  const created = applyRoom(
    seedRooms(),
    "gd",
    { op: "create", id, name: "Nhóm thử", members: ["ql-1"] },
    demoNow,
  );
  const room = created.rooms.find((r) => r.id === id)!;
  const choices = groupChoices("gd", db, room);
  assert.ok(choices.some((p) => p.id === "sale-1"));
  assert.ok(
    !choices.some((p) => p.id === "gd" || p.id === "ql-1" || p.outside),
  );
  const cmd = { op: "add" as const, room: id, members: ["sale-1"] };
  const added = applyRoom(created, "gd", cmd, demoNow);
  assert.deepEqual(
    added.rooms.find((r) => r.id === id)?.members.map((m) => m.id),
    ["gd", "ql-1", "sale-1"],
  );
  assert.throws(() => applyRoom(added, "gd", cmd, demoNow));
  assert.throws(() => applyRoom(created, "sale-2", cmd, demoNow));
  assert.equal(room.members.length, 2);
  assert.equal(
    inbox(added, view, "gd", db, prefs).find((t) => t.room.id === id)?.name,
    "Nhóm thử",
  );
});

test("Chat nhanh · không đề xuất người bị chặn hoặc sai phạm vi, không thêm vào chat riêng", () => {
  const r = rows.find((t) => t.room.kind === "group")!.room;
  assert.deepEqual(groupChoices("gd", db, { ...r, closed: true }), []);
  assert.deepEqual(groupChoices("gd", db, { ...r, kind: "direct" }), []);
  assert.deepEqual(groupChoices("dl-1", db), []);
  assert.deepEqual(
    groupChoices("gd", db, {
      ...r,
      link: { kind: "customer", id: "KH-KHONG-CO" },
    }),
    [],
  );
  const list = groupChoices("gd", db, r);
  assert.ok(list.length > 0);
  const blocked = { ...r, blocked: [{ id: list[0].id, name: "Mẫu" }] };
  assert.equal(
    groupChoices("gd", db, blocked).some((p) => p.id === list[0].id),
    false,
  );
});
