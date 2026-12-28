import assert from "node:assert/strict";
import test from "node:test";
import { inbox } from "../modules/hub/logic/inbox";
import {
  chatHeads,
  recentRooms,
  rememberRoom,
} from "../modules/hub/logic/heads";
import { emptyPrefs } from "../lib/group/chat-prefs";
import { seedRooms } from "../lib/group/chat-rooms";
import { demoNow, demoView, initialDemo } from "../lib/group/demo";
import { seedAll } from "../lib/crm/sales-seed-web";

const prefs = emptyPrefs();
const rooms = inbox(
  seedRooms(),
  demoView(initialDemo(), "director"),
  "gd",
  seedAll(demoNow),
  prefs,
);
const ids = (rows: typeof rooms) => rows.map((t) => t.room.id);
const [team, showroom, maison, flat, villa] = ids(rooms);

test("Avatar nổi · ba nhóm gần đây, ghim theo thứ tự, chuyển nhanh không trùng", () => {
  assert.deepEqual(ids(chatHeads(rooms, prefs, [])), [team, showroom, maison]);
  const pinned = { ...prefs, pins: [villa, maison, flat, showroom, team] };
  assert.deepEqual(ids(chatHeads(rooms, pinned, [team, villa])), pinned.pins);
  assert.deepEqual(
    ids(chatHeads(rooms, { ...prefs, pins: [flat] }, [villa, flat])),
    [flat, villa, team],
  );
  assert.deepEqual(ids(chatHeads(rooms, prefs, [villa, villa])), [
    villa,
    team,
    showroom,
  ]);
});

test("Avatar nổi · danh sách lưu không cấp quyền, loại nhóm đã lưu trữ, tắt tiếng và đã đóng", () => {
  const mine = { ...prefs, pins: ["ngoài-quyền", team], archived: [team] };
  const visible = rooms.map((t) =>
    t.room.id === showroom
      ? { ...t, muted: true }
      : t.room.id === maison
        ? { ...t, room: { ...t.room, closed: true } }
        : t,
  );
  assert.deepEqual(
    ids(chatHeads(visible, mine, ["ngoài-quyền", showroom, team])),
    [flat, villa],
  );
  assert.deepEqual(chatHeads([], mine, [team]), []);
});

test("Avatar nổi · khôi phục danh sách cục bộ hỏng và giới hạn năm mã", () => {
  assert.deepEqual(recentRooms("{"), []);
  assert.deepEqual(recentRooms(null), []);
  assert.deepEqual(recentRooms('[1,"r","r",null,{},""]'), ["r"]);
  assert.deepEqual(rememberRoom([team, villa, maison, showroom, flat], villa), [
    villa,
    team,
    maison,
    showroom,
    flat,
  ]);
  assert.deepEqual(rememberRoom([team, villa, maison, showroom, flat], "mới"), [
    "mới",
    team,
    villa,
    maison,
    showroom,
  ]);
});
