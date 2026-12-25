import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { dueToday } from "../lib/group/chat-extra";
import { guestMay } from "../lib/group/chat-guest";
import {
  isDocument,
  mapUrl,
  partLines,
  partText,
  type PartIn,
} from "../lib/group/chat-parts";
import {
  applyRoom,
  askToJoin,
  fileIds,
  guestView,
  readRooms,
  type RoomCommand,
  type Rooms,
} from "../lib/group/chat-rooms";
import { findIn, itemsOf, textOf } from "../lib/group/chat-view";
import type { View } from "../lib/group/model";
import { TrialFiles } from "../scripts/trial/files";

const now = "2026-12-25T02:00:00.000Z",
  token = "ma-moi-thu-nghiem-1234567890",
  noProjects = { projects: [], events: [] } as unknown as View;
const photo = (id: string) => ({
  kind: "photo" as const,
  id,
  size: 1200,
  w: 800,
  h: 600,
});
const files = (...ids: string[]): PartIn => ({
  kind: "files",
  files: ids.map(photo),
});
class Desk {
  s: Rooms = { rooms: [] };
  n = 0;
  do(me: string, c: RoomCommand) {
    this.s = applyRoom(this.s, me, c, now);
    return this;
  }
  send(me: string, part: PartIn, internal = true, text = "") {
    const id = "t" + ++this.n;
    this.do(me, { op: "say", room: "n1", id, text, internal, part });
    return id;
  }
  get room() {
    return this.s.rooms[0];
  }
  part(id: string) {
    return this.room.messages.find((m) => m.id === id)?.part;
  }
}
const group = () =>
  new Desk().do("sale-1", {
    op: "create",
    id: "n1",
    name: "Nhóm thử",
    members: ["gd", "kho-1"],
  });
function withGuest() {
  const d = group().do("sale-1", {
    op: "invite",
    room: "n1",
    id: "m1",
    token,
    until: "2026-12-26T02:00:00.000Z",
    max: 2,
  });
  d.s = askToJoin(d.s, token, "kh-1", "Chị Lan", now);
  return d.do("sale-1", {
    op: "answer",
    room: "n1",
    guest: "kh-1",
    accept: true,
  });
}

test("Dữ liệu phòng cũ, chưa có phần đính kèm, vẫn đọc được", () => {
  const old = JSON.stringify(readRooms(null));
  assert.deepEqual(readRooms(old), readRooms(null));
});
test("Gửi ảnh, thu hồi thì tệp không còn trong phòng", () => {
  const d = group(),
    id = d.send("sale-1", files("anh-0001", "anh-0002"), true, "Chỗ bị trầy");
  assert.deepEqual(fileIds(d.s), ["anh-0001", "anh-0002"]);
  const [item] = itemsOf(d.room, "gd", noProjects);
  assert.equal(textOf(item), "2 ảnh: Chỗ bị trầy");
  assert.equal(findIn([item], { kind: "file" }).length, 1);
  // Naming a file of another message must not open it again.
  assert.throws(() => d.send("kho-1", files("anh-0001")), /đã được gửi/);
  assert.throws(() => d.send("kho-1", files("x", "x")), /đã được gửi/);
  d.do("sale-1", { op: "recall", room: "n1", message: id });
  assert.deepEqual(fileIds(d.s), []);
  assert.equal(d.room.messages[0].part, undefined);
  assert.equal(d.room.messages[0].text, "");
});
test("Tệp chạy được trong trình duyệt và tệp quá lớn bị từ chối", () => {
  for (const name of ["a.html", "a.svg", "a.js", "a.exe", "a.pdf.exe", "pdf"])
    assert.equal(isDocument(name), false, name);
  assert.equal(isDocument("Bản vẽ.PDF"), true);
  const d = group(),
    one = (f: object) => ({ kind: "files", files: [f] }) as unknown as PartIn;
  assert.throws(() =>
    d.send("gd", one({ kind: "file", id: "f1", size: 5, name: "a.html" })),
  );
  assert.throws(() => d.send("gd", one({ ...photo("f1"), size: 11e6 })));
  assert.throws(() => d.send("gd", one({ ...photo("f1"), url: "https://x" })));
  assert.throws(() =>
    d.send("gd", one({ kind: "voice", id: "f1", size: 5, type: "text/html" })),
  );
});
test("Người ngoài chỉ nhận và mở được tệp gửi cho họ", () => {
  const d = withGuest();
  d.send("sale-1", files("noi-bo-1"), true);
  d.send("sale-1", files("ra-ngoai-1"), false);
  d.send("kh-1", files("cua-khach-1"), false);
  const may = (file?: string, who = "kh-1") =>
    guestMay(d.s, token, who, now, file);
  assert.equal(may("ra-ngoai-1"), true);
  assert.equal(may("cua-khach-1"), true);
  assert.equal(may("noi-bo-1"), false);
  assert.equal(may("khong-co"), false);
  assert.equal(may(), true);
  assert.equal(may("ra-ngoai-1", "nguoi-la"), false);
  assert.equal(may(undefined, "nguoi-la"), false);
  assert.doesNotMatch(
    JSON.stringify(guestView(d.s, token, "kh-1", now)),
    /noi-bo-1/,
  );
  d.do("sale-1", { op: "block", room: "n1", member: "kh-1" });
  assert.equal(may("ra-ngoai-1"), false);
});
test("Việc và yêu cầu duyệt không ra ngoài, người ngoài không tạo được", () => {
  const d = withGuest(),
    task: PartIn = {
      kind: "task",
      text: "Việc kín",
      owner: "kho-1",
      due: "2026-12-26",
    },
    ask: PartIn = { kind: "ask", text: "Hỏi kín", to: "gd" };
  for (const p of [task, ask]) {
    assert.throws(() => d.send("sale-1", p, false), /phạm vi Nội bộ/);
    assert.throws(() => d.send("kh-1", p, false), /nhân viên/);
    d.send("sale-1", p);
  }
  assert.doesNotMatch(
    JSON.stringify(guestView(d.s, token, "kh-1", now)),
    /kín/,
  );
  assert.throws(
    () => d.send("sale-1", { ...task, owner: "kh-1" }),
    /Chọn nhân viên/,
  );
  assert.throws(
    () => d.send("sale-1", { ...ask, to: "ql-2" }),
    /Chọn nhân viên/,
  );
});
test("Vị trí công trình khác không gửi ra ngoài; khách không thấy mã công trình", () => {
  const d = group();
  d.do("sale-1", {
    op: "create",
    id: "n2",
    name: "Có công trình",
    members: ["dl-1"],
    link: { kind: "project", id: "ct-1" },
  });
  const say = (project: string, internal: boolean, id: string) =>
    d.do("sale-1", {
      op: "say",
      room: "n2",
      id,
      text: "",
      internal,
      part: { kind: "place", project, name: "Nhà mẫu", address: "Hà Nội" },
    });
  say("ct-1", false, "v1");
  say("ct-2", true, "v2");
  assert.throws(() => say("ct-2", false, "v3"), /phòng này/);
  const g = withGuest();
  g.s.rooms[0].link = { kind: "project", id: "ct-1" };
  g.send(
    "sale-1",
    { kind: "place", project: "ct-1", name: "Nhà mẫu", address: "Hà Nội" },
    false,
  );
  const seen = JSON.stringify(guestView(g.s, token, "kh-1", now));
  assert.match(seen, /Nhà mẫu/);
  assert.doesNotMatch(seen, /ct-1/);
  assert.equal(
    new URL(mapUrl("Hồ Tây & x")).searchParams.get("query"),
    "Hồ Tây & x",
  );
});
test("Giao việc có hạn: thêm vào danh sách, nhắc người nhận, thu hồi thì bỏ", () => {
  const d = group(),
    id = d.send("sale-1", {
      kind: "task",
      text: "Đo lại ô cửa",
      owner: "kho-1",
      due: "2026-12-24",
    }),
    due = (who: string) =>
      dueToday(
        [{ room: d.room, title: "Nhóm thử", review: false }],
        [],
        who,
        { now, position: "sale" },
        now,
      );
  assert.equal(d.room.todos[0].due, "2026-12-24");
  assert.deepEqual(
    due("kho-1").map((x) => [x.kind, x.late]),
    [["todo", true]],
  );
  assert.equal(due("sale-1").length, 0);
  d.do("kho-1", { op: "todoDone", room: "n1", item: d.room.todos[0].id });
  assert.equal(due("kho-1").length, 0);
  d.do("sale-1", { op: "recall", room: "n1", message: id });
  assert.equal(d.room.todos.length, 0);
});
test("Xin duyệt nhanh: đúng người, một lần, có lý do khi từ chối", () => {
  const d = group(),
    ask = (to: string): PartIn => ({ kind: "ask", text: "Đi đo thứ hai", to }),
    id = d.send("sale-1", ask("gd")),
    decide = (me: string, message: string, ok: boolean, reason?: string) =>
      d.do(me, {
        op: "decide",
        room: "n1",
        message,
        ok,
        ...(reason ? { reason } : {}),
      });
  assert.throws(() => d.send("sale-1", ask("sale-1")), /tự duyệt/);
  const waits = () =>
    dueToday(
      [{ room: d.room, title: "Nhóm thử", review: false }],
      [],
      "gd",
      { now, position: "director" },
      now,
    ).map((x) => x.key);
  assert.deepEqual(waits(), [id]);
  assert.throws(() => decide("sale-1", id, true), /Chỉ người được hỏi/);
  assert.throws(() => decide("kho-1", id, true), /Chỉ người được hỏi/);
  assert.throws(() => decide("gd", id, false), /lý do/);
  decide("gd", id, false, "Chờ khách xác nhận");
  assert.deepEqual(d.part(id), {
    kind: "ask",
    text: "Đi đo thứ hai",
    to: "gd",
    state: "no",
    at: now,
    reason: "Chờ khách xác nhận",
  });
  assert.deepEqual(waits(), []);
  assert.throws(() => decide("gd", id, true), /đã được trả lời/);
  assert.throws(
    () => d.do("sale-1", { op: "recall", room: "n1", message: id }),
    /không thu hồi/,
  );
  // Nobody can send a request that is already answered.
  assert.throws(() =>
    d.send("sale-1", { ...ask("gd"), state: "yes" } as unknown as PartIn),
  );
  const second = d.send("sale-1", ask("gd"));
  d.do("sale-1", { op: "recall", room: "n1", message: second });
  assert.equal(d.part(second), undefined);
});
test("Phiếu đo và danh thiếp: chữ để chép, để tìm; số điện thoại không vào dòng tóm tắt", () => {
  const d = group(),
    slip: PartIn = {
      kind: "measure",
      place: "Tầng 2",
      rows: [
        { name: "Ô 1", w: 1200, h: 2400, count: 2 },
        { name: "Ô 2", w: 1000, h: 1000, count: 1 },
      ],
      note: "Mở quay trái",
    },
    id = d.send("sale-1", slip);
  assert.equal(partText(slip), "Phiếu đo: Tầng 2 · 3 bộ");
  assert.match(partLines(d.part(id)!), /1200 × 2400 mm · 2 bộ/);
  assert.match(partLines(d.part(id)!), /6,76 m²/);
  const items = itemsOf(d.room, "gd", noProjects);
  assert.equal(findIn(items, { text: "mo quay trai" }).length, 1);
  assert.equal(findIn(items, { kind: "measure" }).length, 1);
  for (const w of [0, 20001, 12.5])
    assert.throws(() =>
      d.send("sale-1", {
        ...slip,
        rows: [{ name: "Ô", w, h: 1000, count: 1 }],
      } as PartIn),
    );
  const card: PartIn = { kind: "contact", name: "Tổ lắp", phone: "0900000000" };
  assert.equal(partText(card), "Danh thiếp: Tổ lắp");
  d.send("sale-1", card);
  assert.throws(() => d.send("sale-1", { ...card, phone: "javascript:1" }));
  assert.throws(() => d.send("sale-1", card, true, "kèm chữ"), /không kèm chữ/);
  assert.throws(
    () => d.do("sale-1", { op: "edit", room: "n1", message: id, text: "sửa" }),
    /không sửa được/,
  );
});
test("Máy chủ thử giữ tệp: không ghi đè, có hạn mức, thu hồi là xóa", () => {
  const home = mkdtempSync(join(tmpdir(), "vk-tep-"));
  try {
    const shelf = new TrialFiles(home, 30),
      a = Buffer.from("noi dung a");
    assert.equal(shelf.put("anh-0001", a), 200);
    assert.equal(shelf.put("anh-0001", a), 200);
    assert.equal(shelf.put("anh-0001", Buffer.from("khac")), 409);
    assert.equal(shelf.put("anh-0002", Buffer.alloc(25)), 507);
    assert.equal(shelf.put("..", a), 400);
    assert.equal(shelf.put("../data.json", a), 400);
    assert.equal(shelf.get("../data.json"), undefined);
    assert.deepEqual(shelf.get("anh-0001"), a);
    const d = group(),
      id = d.send("sale-1", files("anh-0001")),
      before = JSON.stringify(d.s);
    d.do("sale-1", { op: "recall", room: "n1", message: id });
    shelf.tidy(before, before);
    assert.equal(readdirSync(home).length, 1);
    shelf.tidy(before, JSON.stringify(d.s));
    assert.equal(readdirSync(home).length, 0);
    assert.equal(shelf.put("anh-0002", Buffer.alloc(25)), 200);
  } finally {
    rmSync(home, { recursive: true });
  }
});
