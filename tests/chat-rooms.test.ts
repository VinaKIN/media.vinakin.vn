import test from "node:test";
import assert from "node:assert/strict";
import {
  applyRoom,
  askToJoin,
  guestOps,
  guestView,
  hasOutside,
  memberOf,
  mentions,
  readable,
  readRooms,
  seedRooms,
  type RoomCommand,
  type Rooms,
} from "../lib/group/chat-rooms";
import { meOf, people, personas } from "../lib/group/chat-people";
import {
  dialUrl,
  emptyPrefs,
  phoneOf,
  quiet,
  readDevice,
  readPrefs,
  zaloUrl,
} from "../lib/group/chat-prefs";
import { qr } from "../lib/group/qr";
import { itemsOf, onSide, seenBy, unreadBySide } from "../lib/group/chat-view";
import { demoView, initialDemo } from "../lib/group/demo";

const now = "2026-12-24T03:00:00.000Z",
  later = "2026-12-25T03:00:00.000Z",
  token = "ma-moi-dung-de-kiem-thu-0001";
function desk(s: Rooms = { rooms: [] }) {
  return {
    s,
    do(me: string, c: RoomCommand, at = now) {
      this.s = applyRoom(this.s, me, c, at);
      return this;
    },
    room(id = "n1") {
      return this.s.rooms.find((r) => r.id === id)!;
    },
    say(by: string, id: string, text: string, internal = false) {
      return this.do(by, { op: "say", room: "n1", id, text, internal });
    },
  };
}
const group = () =>
  desk().do("sale-1", {
    op: "create",
    id: "n1",
    name: "Nhóm thử",
    members: ["ql-1", "sale-2"],
  });
const invited = (max = 2) =>
  group().do("sale-1", {
    op: "invite",
    room: "n1",
    id: "moi-1",
    token,
    until: later,
    max,
  });
function withGuest() {
  const d = invited();
  d.say("sale-1", "t1", "Giá nhập nội bộ");
  d.s = askToJoin(d.s, token, "kh-1", "Chị Lan", now);
  return d.do("sale-1", {
    op: "answer",
    room: "n1",
    guest: "kh-1",
    accept: true,
  });
}
const refuse = (f: () => unknown, text: RegExp) => assert.throws(f, text);

test("Dữ liệu mẫu đọc lại được, tên người chơi thử khớp vai trò", () => {
  const s = seedRooms();
  assert.deepEqual(readRooms(JSON.stringify(s)), s);
  assert.equal(readRooms("{"), null);
  assert.equal(readRooms('{"rooms":[{}]}'), null);
  assert.equal(new Set(people.map((p) => p.id)).size, people.length);
  for (const role of ["director", "manager", "sale", "dealer"] as const)
    assert.ok(personas(role).length);
  assert.equal(meOf("sale", "gd").id, "sale-1");
});
test("Nhân viên tạo nhóm và thêm người công ty; đại lý thì không", () => {
  const d = group();
  assert.equal(memberOf(d.room(), "sale-1")?.rank, "lead");
  d.do("sale-2", { op: "add", room: "n1", members: ["kho-1"] });
  assert.ok(memberOf(d.room(), "kho-1"));
  refuse(
    () => d.do("sale-2", { op: "add", room: "n1", members: ["dl-1"] }),
    /trưởng nhóm được thêm người ngoài/,
  );
  refuse(
    () => d.do("sale-4", { op: "add", room: "n1", members: ["kho-2"] }),
    /không ở trong nhóm/,
  );
  refuse(
    () =>
      d.do("dl-1", { op: "create", id: "n2", name: "Nhóm lạ", members: [] }),
    /Chỉ nhân viên/,
  );
  refuse(
    () => d.do("sale-1", { op: "add", room: "n1", members: ["nguoi-la"] }),
    /danh bạ/,
  );
});
test("Phó nhóm xóa được thành viên, không đụng tới trưởng nhóm hay người ngoài", () => {
  const d = withGuest().do("sale-1", {
    op: "rank",
    room: "n1",
    member: "ql-1",
    rank: "deputy",
  });
  for (const member of ["sale-1", "kh-1"])
    refuse(
      () => d.do("ql-1", { op: "remove", room: "n1", member }),
      /chưa có quyền/,
    );
  refuse(
    () => d.do("sale-2", { op: "remove", room: "n1", member: "ql-1" }),
    /chưa có quyền/,
  );
  d.do("ql-1", { op: "remove", room: "n1", member: "sale-2" });
  assert.equal(memberOf(d.room(), "sale-2"), undefined);
  refuse(
    () => d.do("sale-1", { op: "leave", room: "n1" }),
    /Chuyển trưởng nhóm/,
  );
  d.do("sale-1", { op: "rank", room: "n1", member: "ql-1", rank: "lead" });
  d.do("sale-1", { op: "leave", room: "n1" });
  assert.equal(d.room().members.filter((m) => m.rank === "lead").length, 1);
});
test("Chỉ trưởng nhóm tạo mã mời, duyệt và tắt mã", () => {
  const d = invited();
  d.s = askToJoin(d.s, token, "kh-1", "Chị Lan", now);
  assert.equal(guestView(d.s, token, "kh-1", now).status, "wait");
  for (const c of [
    { op: "answer", room: "n1", guest: "kh-1", accept: true },
    { op: "inviteOff", room: "n1", invite: "moi-1" },
    {
      op: "invite",
      room: "n1",
      id: "moi-2",
      token: token + "x",
      until: later,
      max: 1,
    },
  ] as RoomCommand[])
    refuse(() => d.do("ql-1", c), /Chỉ trưởng nhóm/);
  d.do("sale-1", { op: "answer", room: "n1", guest: "kh-1", accept: true });
  assert.equal(guestView(d.s, token, "kh-1", now).status, "in");
});
test("Mã hết hạn, hết lượt, bị tắt hoặc sai đều không vào được", () => {
  const d = invited(1),
    ask = (s: Rooms, who: string, at = now, t = token) =>
      askToJoin(s, t, who, "Khách " + who, at);
  refuse(() => ask(d.s, "kh-1", "2026-12-26T00:00:00.000Z"), /không dùng được/);
  refuse(
    () => ask(d.s, "kh-1", now, "ma-khong-co-that-0000000000"),
    /không đúng/,
  );
  const full = ask(d.s, "kh-1");
  refuse(() => ask(full, "kh-2"), /không dùng được/);
  assert.equal(ask(full, "kh-1"), full, "quét lại không tốn thêm lượt");
  d.do("sale-1", { op: "inviteOff", room: "n1", invite: "moi-1" });
  refuse(() => ask(d.s, "kh-1"), /không dùng được/);
  assert.equal(guestView(d.s, token, undefined, now).status, "over");
  const closed = invited().do("sale-1", {
    op: "rule",
    room: "n1",
    closed: true,
  });
  refuse(() => ask(closed.s, "kh-1"), /không dùng được/);
});
test("Khách không mang tên trùng nhân viên trong nhóm", () => {
  const d = invited();
  refuse(
    () => askToJoin(d.s, token, "kh-1", " hoàng anh ", now),
    /đã có trong nhóm/,
  );
});
test("Người ngoài không đọc được tin nội bộ và tin trước khi vào", () => {
  const d = withGuest()
    .say("sale-1", "t2", "Chào chị Lan")
    .say("sale-2", "t3", "Chiết khấu tối đa bàn riêng", true)
    .say("kh-1", "t4", "Chào cả nhóm")
    .do("sale-1", { op: "pin", room: "n1", message: "t3" })
    .do("sale-1", {
      op: "note",
      room: "n1",
      id: "g1",
      list: "notes",
      text: "Ghi chú bí mật",
    })
    .do("sale-1", {
      op: "note",
      room: "n1",
      id: "q1",
      list: "decisions",
      text: "Quyết định bí mật",
    });
  assert.deepEqual(
    readable(d.room(), "kh-1").map((m) => m.id),
    ["t2", "t4"],
  );
  assert.equal(readable(d.room(), "ql-1").length, 4);
  assert.equal(readable(d.room(), "sale-4").length, 0);
  const seen = JSON.stringify(guestView(d.s, token, "kh-1", now));
  assert.match(seen, /Chào chị Lan/);
  assert.doesNotMatch(seen, /Giá nhập|Chiết khấu|bí mật|"t1"|"t3"/);
  // A lost mark hides everything instead of opening everything.
  memberOf(d.room(), "kh-1")!.after = "khong-co";
  assert.equal(readable(d.room(), "kh-1").length, 0);
});
test("Không lộ tin nội bộ qua trích dẫn, chuyển tiếp, thẻ hồ sơ", () => {
  const d = withGuest().say("sale-2", "t2", "Chỉ nội bộ biết", true);
  refuse(
    () =>
      d.do("sale-1", {
        op: "say",
        room: "n1",
        id: "t3",
        text: "Xem tin này",
        internal: false,
        reply: "t2",
      }),
    /không được trích/,
  );
  refuse(
    () =>
      d.do("sale-1", {
        op: "say",
        room: "n1",
        id: "t3",
        text: "",
        internal: false,
        card: { kind: "order", id: "ĐH-1205" },
      }),
    /phạm vi Nội bộ/,
  );
  d.do("sale-1", {
    op: "forward",
    room: "n1",
    id: "t4",
    text: "Chuyển từ phòng khác",
    from: "Phòng Kinh doanh",
  });
  assert.equal(d.room().messages.at(-1)?.internal, true);
  for (const c of [
    { op: "react", room: "n1", message: "t2", emoji: "👍" },
    { op: "seen", room: "n1", message: "t2" },
    {
      op: "say",
      room: "n1",
      id: "t5",
      text: "a",
      internal: false,
      reply: "t1",
    },
  ] as RoomCommand[])
    refuse(() => d.do("kh-1", c), /Không tìm thấy/);
  refuse(() => d.say("kh-1", "t6", "a", true), /chỉ dành cho nhân viên/);
});
test("Khi chưa có người ngoài, mọi tin đều là nội bộ kể cả gửi nhầm phạm vi", () => {
  const d = group().say("sale-1", "t1", "Bàn trước khi mời khách", false);
  assert.equal(d.room().messages[0].internal, true);
  d.do("sale-1", { op: "add", room: "n1", members: ["dl-1"] });
  assert.ok(hasOutside(d.room()));
  assert.equal(readable(d.room(), "dl-1").length, 0);
});
test("Thu hồi xóa hẳn nội dung, kể cả chỗ đã trích và đã ghim", () => {
  const d = withGuest().say("sale-1", "t2", "Nhầm số điện thoại");
  d.do("kh-1", {
    op: "say",
    room: "n1",
    id: "t3",
    text: "Số này đúng không?",
    internal: false,
    reply: "t2",
  });
  d.do("sale-1", { op: "pin", room: "n1", message: "t2" });
  refuse(
    () => d.do("ql-1", { op: "recall", room: "n1", message: "t2" }),
    /Chỉ người gửi/,
  );
  d.do("sale-1", { op: "recall", room: "n1", message: "t2" });
  assert.doesNotMatch(JSON.stringify(d.s), /Nhầm số/);
  assert.deepEqual(d.room().pins, []);
  assert.match(
    JSON.stringify(guestView(d.s, token, "kh-1", now)),
    /Tin đã thu hồi/,
  );
  refuse(
    () =>
      d.do("sale-1", { op: "edit", room: "n1", message: "t2", text: "lại" }),
    /đã thu hồi/,
  );
});
test("Sửa tin, cảm xúc và bình chọn", () => {
  const d = withGuest().say("sale-1", "t2", "Hẹn 9 giờ");
  d.do("sale-1", { op: "edit", room: "n1", message: "t2", text: "Hẹn 10 giờ" });
  assert.equal(d.room().messages.at(-1)?.edited, now);
  const react = (emoji: "👍" | "❤️") =>
    d.do("kh-1", { op: "react", room: "n1", message: "t2", emoji });
  react("👍");
  react("❤️");
  assert.deepEqual(d.room().reactions.t2, { "kh-1": "❤️" });
  react("❤️");
  assert.equal(d.room().reactions.t2, undefined);
  d.do("sale-1", {
    op: "say",
    room: "n1",
    id: "t3",
    text: "",
    internal: false,
    poll: { question: "Chọn màu", many: false, options: ["Xám", "Nâu"] },
  });
  const vote = (me: string, option: string) =>
    d.do(me, { op: "vote", room: "n1", message: "t3", option });
  vote("kh-1", "lc-1");
  vote("kh-1", "lc-2");
  vote("ql-1", "lc-2");
  assert.deepEqual(
    d
      .room()
      .messages.at(-1)
      ?.poll?.options.map((o) => o.votes.length),
    [0, 2],
  );
  refuse(
    () => d.do("ql-1", { op: "endPoll", room: "n1", message: "t3" }),
    /người tạo hoặc trưởng nhóm/,
  );
  d.do("sale-1", { op: "endPoll", room: "n1", message: "t3" });
  refuse(() => vote("ql-1", "lc-1"), /đã kết thúc/);
  // The guest sees how many, never who.
  assert.doesNotMatch(
    JSON.stringify(guestView(d.s, token, "kh-1", now)),
    /ql-1|sale-1/,
  );
});
test("Xóa khỏi nhóm là mất quyền xem ngay; bị chặn thì mã khác cũng không vào", () => {
  const d = withGuest().say("sale-1", "t2", "Chào chị");
  d.do("sale-1", { op: "remove", room: "n1", member: "kh-1" });
  assert.notEqual(guestView(d.s, token, "kh-1", now).status, "in");
  d.s = askToJoin(d.s, token, "kh-1", "Chị Lan", now);
  d.do("sale-1", { op: "answer", room: "n1", guest: "kh-1", accept: true });
  const view = guestView(d.s, token, "kh-1", now);
  assert.ok(view.status === "in" && !view.messages.length);
  d.do("sale-1", { op: "block", room: "n1", member: "kh-1" });
  d.do("sale-1", {
    op: "invite",
    room: "n1",
    id: "moi-2",
    token: token + "moi",
    until: later,
    max: 9,
  });
  refuse(
    () => askToJoin(d.s, token + "moi", "kh-1", "Tên khác", now),
    /không dùng được/,
  );
  assert.equal(guestView(d.s, token + "moi", "kh-1", now).status, "over");
});
test("Chỉ trưởng nhóm được gửi; nhóm đóng thì khóa gửi và khóa mã, giữ lịch sử", () => {
  const d = withGuest().do("sale-1", {
    op: "rule",
    room: "n1",
    onlyLead: true,
  });
  refuse(() => d.say("ql-1", "t2", "a"), /chỉ trưởng nhóm/);
  refuse(() => d.say("kh-1", "t2", "a"), /chỉ trưởng nhóm/);
  d.say("sale-1", "t2", "Thông báo");
  d.do("sale-1", { op: "rule", room: "n1", closed: true });
  refuse(() => d.say("sale-1", "t3", "a"), /đã đóng/);
  assert.equal(readable(d.room(), "ql-1").length, 2);
  assert.ok(d.room().invites.every((i) => i.off));
  assert.match(
    d
      .room()
      .log.map((l) => l.text)
      .join("|"),
    /Hoàng Anh đóng nhóm/,
  );
});
test("Việc, nhắc hẹn, ghi chú chỉ dành cho nhân viên trong nhóm", () => {
  const d = withGuest();
  d.do("ql-1", {
    op: "todo",
    room: "n1",
    id: "v1",
    text: "Gọi khách",
    owner: "sale-1",
    due: "2026-12-26",
  }).do("sale-1", { op: "todoDone", room: "n1", item: "v1" });
  assert.equal(d.room().todos[0].done, true);
  refuse(
    () =>
      d.do("ql-1", {
        op: "todo",
        room: "n1",
        id: "v2",
        text: "a",
        owner: "kh-1",
      }),
    /nhân viên trong nhóm/,
  );
  refuse(
    () =>
      d.do("ql-1", { op: "remind", room: "n1", id: "h1", text: "a", at: now }),
    /phía sau hiện tại/,
  );
  refuse(
    () =>
      d.do("kh-1", {
        op: "note",
        room: "n1",
        id: "g1",
        list: "notes",
        text: "a",
      }),
    /Chỉ nhân viên/,
  );
  assert.ok(!(guestOps as readonly string[]).includes("note"));
});
test("Chat riêng chỉ giữa hai nhân viên, không tạo trùng", () => {
  const d = desk().do("sale-1", { op: "direct", id: "r1", with: "ql-1" });
  refuse(
    () => d.do("ql-1", { op: "direct", id: "r2", with: "sale-1" }),
    /Đã có/,
  );
  refuse(
    () => d.do("sale-1", { op: "direct", id: "r2", with: "dl-1" }),
    /giữa nhân viên/,
  );
  refuse(
    () => d.do("sale-1", { op: "add", room: "r1", members: ["gd"] }),
    /hai người/,
  );
});
test("Nhắc tên, tắt thông báo và thiết lập riêng", () => {
  assert.ok(mentions("@Hoàng Anh xem giúp", "Hoàng Anh"));
  assert.ok(mentions("@Tất cả họp 9 giờ", "Hoàng Anh"));
  assert.ok(!mentions("Hoàng Anh nghỉ", "Hoàng Anh"));
  const p = { ...emptyPrefs(), mute: { a: "luon" as const, b: later } };
  assert.ok(quiet(p, "a", now) && quiet(p, "b", now));
  assert.ok(!quiet(p, "b", "2026-12-26T00:00:00.000Z") && !quiet(p, "c", now));
  assert.equal(readPrefs('{"pins":1}'), null);
  const plain = readDevice("{");
  assert.deepEqual([plain.drafts, plain.phones, plain.pinned], [{}, {}, []]);
  assert.ok(!plain.roomy && plain.panel && !plain.sound && !plain.buzz);
  assert.equal(plain.size + plain.wall, "vuatron");
  // One bad value does not take the rest of the settings with it.
  const odd = readDevice('{"size":"to","wall":"am","hush":{"on":true}}');
  assert.equal(odd.size + odd.wall, "vuaam");
  assert.ok(!odd.hush.on);
  // Saved before phone numbers were kept.
  assert.deepEqual(
    readDevice('{"drafts":{},"roomy":true,"panel":false}').phones,
    {},
  );
});
test("Mã QR: khung đúng cỡ, ba ô định vị, liên kết quá dài thì báo", () => {
  for (const n of [5, 40, 90, 180, 213]) {
    const g = qr("a".repeat(n));
    assert.equal((g.length - 17) % 4, 0);
    for (const [x, y] of [
      [0, 0],
      [g.length - 7, 0],
      [0, g.length - 7],
    ])
      for (let i = 0; i < 7; i++) assert.ok(g[y][x + i] && g[y + 6][x + i]);
  }
  assert.throws(() => qr("a".repeat(214)), /quá dài/);
});

test("Hai ngăn đọc riêng: xem ngăn này không làm ngăn kia thành đã đọc", () => {
  const d = withGuest();
  d.say("ql-1", "t2", "Tin trong nhà", true);
  d.say("kh-1", "t3", "Chị cần thêm mẫu");
  d.say("ql-1", "t4", "Tin trong nhà nữa", true);
  const view = demoView(initialDemo(), "sale"),
    waits = (who = "sale-1") => {
      const u = unreadBySide(d.room(), itemsOf(d.room(), who, view), who);
      return [u.in.length, u.out.length, u.all.length];
    };
  assert.deepEqual(waits(), [2, 1, 3]);
  // Rooms saved before the two sides have one mark for both.
  assert.equal(d.room().seenOut, undefined);
  d.do("sale-1", { op: "seen", room: "n1", message: "t4", side: "in" });
  assert.deepEqual(waits(), [0, 1, 1]);
  d.do("sale-1", { op: "seen", room: "n1", message: "t3", side: "out" });
  assert.deepEqual(waits(), [0, 0, 0]);
  d.say("kh-1", "t5", "Còn màu nào nữa em?");
  assert.deepEqual(waits(), [0, 1, 1]);
  const items = itemsOf(d.room(), "sale-1", view);
  assert.ok(items.every((i) => onSide(i, "in") !== onSide(i, "out")));
  // An outsider never counts as a reader of an internal message.
  d.do("kh-1", { op: "seen", room: "n1", message: "t5" });
  assert.ok(!seenBy(d.room(), items, "t4").some((m) => m.id === "kh-1"));
});
test("Mời đại lý vào thẳng công trình: chỉ đọc ngăn chung, không thấy mẫu và báo giá", () => {
  const d = desk(seedRooms()),
    project = initialDemo().projects[0].id,
    ask = {
      op: "invite",
      room: project,
      id: "moi-ct",
      token,
      until: later,
      max: 2,
    } as const,
    say = (by: string, id: string, text: string, internal: boolean) =>
      d.do(by, { op: "say", room: project, id, text, internal });
  refuse(() => d.do("ql-1", ask), /Chỉ trưởng nhóm/);
  refuse(() => d.do("dl-1", ask), /Chỉ trưởng nhóm/);
  d.do("sale-1", ask);
  say("sale-1", "c1", "Gửi đại lý trước khi mời", false);
  d.s = askToJoin(d.s, token, "khach-tu", "Anh Tú", now);
  d.do("sale-1", {
    op: "answer",
    room: project,
    guest: "khach-tu",
    accept: true,
  });
  say("sale-1", "c2", "Giá nhập trong nhà", true);
  say("sale-1", "c3", "Mời anh xem giúp", false);
  const seen = guestView(d.s, token, "khach-tu", now);
  assert.equal(seen.status, "in");
  if (seen.status !== "in") return;
  assert.deepEqual(
    seen.messages.map((m) => m.text),
    ["Mời anh xem giúp"],
  );
  // Steps of the project are in another store and never reach this page.
  assert.doesNotMatch(JSON.stringify(seen), /mẫu|báo giá|Giá nhập|trước khi/i);
  refuse(() => say("khach-tu", "c4", "Thử gửi nội bộ", true), /nội bộ/);
  const steps = initialDemo().events.filter((e) => e.project === project);
  refuse(
    () =>
      d.do("khach-tu", {
        op: "react",
        room: project,
        message: steps[0].id,
        emoji: "👍",
      }),
    /Không tìm thấy/,
  );
  say("khach-tu", "c5", "Anh nhận được rồi", false);
  const view = demoView(initialDemo(), "sale"),
    items = itemsOf(
      d.s.rooms.find((r) => r.id === project)!,
      "sale-1",
      view,
    ),
    got = items.find((i) => i.id === "c5");
  assert.ok(got?.outside && !got.internal && got.who === "Anh Tú");
  assert.equal(items.at(-1), got);
  d.do("khach-tu", { op: "leave", room: project });
  assert.equal(guestView(d.s, token, "khach-tu", now).status, "ask");
  refuse(() => d.do("sale-2", { op: "leave", room: project }), /không ở trong/);
  refuse(() => d.do("ql-1", { op: "leave", room: project }), /không đổi được/);
});
test("Số điện thoại để gọi: nhận cách ghi quen dùng, bỏ số sai", () => {
  for (const s of ["0900 000 123", "+84 900 000 123", "0900.000.123"])
    assert.equal(phoneOf(s), "0900000123");
  for (const s of ["", "0900 00", "900000123", "tel:0900000123", "0900abc123"])
    assert.equal(phoneOf(s), "");
  assert.equal(dialUrl("0900000123"), "tel:0900000123");
  assert.equal(zaloUrl("0900000123"), "https://zalo.me/0900000123");
});
