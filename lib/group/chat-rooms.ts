import { z } from "zod";
import { fold } from "./chat-work";
import { demoNow, initialDemo } from "./demo";
import { person, staff } from "./chat-people";
import { part, partIn, partText, type Part, type PartOf } from "./chat-parts";

// Groups, members, guests and what is written in them. Every rule about who
// may do what is in applyRoom(); the chat, the guest page and the trial server
// all go through it. Project rooms keep their messages in vk.group.demo.v1 and
// only store here who wrote each one and what happened to it afterwards.
export const roomsKey = "vk.chat.rooms.v1";
export const maxText = 2000;

const id = z.string().regex(/^[\w-]{1,64}$/);
const at = z.iso.datetime();
const line = (max: number) => z.string().trim().min(1).max(max);
export const cardKinds = ["customer", "quote", "order", "product"] as const;
export type CardKind = (typeof cardKinds)[number];
const card = z.strictObject({ kind: z.enum(cardKinds), id: line(60) });
export type Card = z.infer<typeof card>;
const poll = z.strictObject({
  question: line(200),
  many: z.boolean(),
  closed: z.boolean(),
  options: z
    .array(z.strictObject({ id, text: line(100), votes: z.array(id) }))
    .min(2)
    .max(10),
});
const message = z.strictObject({
  id,
  by: id,
  at,
  text: z.string().max(maxText),
  internal: z.boolean(),
  reply: id.optional(),
  from: line(120).optional(),
  edited: at.optional(),
  recalled: z.literal(true).optional(),
  card: card.optional(),
  poll: poll.optional(),
  part: part.optional(),
});
export type Message = z.infer<typeof message>;
const member = z.strictObject({
  id,
  rank: z.enum(["lead", "deputy", "member"]),
  // Outsiders: name of a guest, and the last message before they came in.
  outside: z.literal(true).optional(),
  name: line(60).optional(),
  after: id.optional(),
});
export type Member = z.infer<typeof member>;
const invite = z.strictObject({
  id,
  token: z.string().regex(/^[\w-]{24,64}$/),
  by: id,
  at,
  until: at,
  max: z.number().int().min(1).max(200),
  used: z.number().int().min(0),
  off: z.boolean(),
});
export type Invite = z.infer<typeof invite>;
const note = z.strictObject({ id, by: id, at, text: line(1000) });
const room = z.strictObject({
  id,
  kind: z.enum(["group", "direct", "project"]),
  name: line(80),
  at,
  link: z
    .strictObject({
      kind: z.enum(["customer", "order", "project"]),
      id: line(60),
    })
    .optional(),
  members: z.array(member).min(1).max(200),
  waiting: z.array(z.strictObject({ id, name: line(60), at, invite: id })),
  blocked: z.array(z.strictObject({ id, name: line(60) })),
  invites: z.array(invite),
  messages: z.array(message),
  reactions: z.record(id, z.record(id, z.string().max(8))),
  seen: z.record(id, id),
  // Last message read on the side outsiders share. Missing in rooms saved
  // before the two sides were read apart: `seen` counts for both then.
  seenOut: z.record(id, id).optional(),
  pins: z.array(id).max(20),
  notes: z.array(note),
  decisions: z.array(note),
  todos: z.array(
    z.strictObject({
      id,
      by: id,
      text: line(180),
      owner: id.optional(),
      due: z.iso.date().optional(),
      done: z.boolean(),
    }),
  ),
  reminders: z.array(
    z.strictObject({ id, by: id, text: line(180), at, done: z.boolean() }),
  ),
  onlyLead: z.boolean(),
  closed: z.boolean(),
  log: z.array(z.strictObject({ at, by: id, text: line(240) })),
});
export type Room = z.infer<typeof room>;
const state = z.strictObject({ rooms: z.array(room) }).refine((s) => {
  const ids = s.rooms.map((r) => r.id);
  return new Set(ids).size === ids.length;
});
export type Rooms = z.infer<typeof state>;

export function readRooms(raw: string | null | undefined): Rooms | null {
  if (raw === null) return seedRooms();
  try {
    return raw ? (state.safeParse(JSON.parse(raw)).data ?? null) : null;
  } catch {
    return null;
  }
}

const blank = (
  r: Pick<Room, "id" | "kind" | "name" | "at" | "members" | "link">,
): Room => ({
  waiting: [],
  blocked: [],
  invites: [],
  messages: [],
  reactions: {},
  seen: {},
  pins: [],
  notes: [],
  decisions: [],
  todos: [],
  reminders: [],
  onlyLead: false,
  closed: false,
  log: [],
  ...r,
});
export function seedRooms(): Rooms {
  const demo = initialDemo(),
    time = (n: number) =>
      new Date(Date.parse(demoNow) - (60 - n) * 60000).toISOString();
  const projects = demo.projects.map((p): Room => {
    const last = demo.events.filter((e) => e.project === p.id).at(-1)!;
    const inside = ["sale-1", "gd", "ql-1"];
    return {
      ...blank({
        id: p.id,
        kind: "project",
        name: p.name,
        at: p.at,
        members: [
          ...inside.map((id, i): Member => ({
            id,
            rank: i ? "member" : "lead",
          })),
          { id: "dl-1", rank: "member", outside: true },
        ],
      }),
      seen: Object.fromEntries([...inside, "dl-1"].map((id) => [id, last.id])),
    };
  });
  let n = 0;
  const say = (by: string, text: string, internal = true): Message => ({
    id: "mau-" + ++n,
    by,
    at: time(n * 4),
    text,
    internal,
  });
  const team = blank({
    id: "nhom-kinh-doanh",
    kind: "group",
    name: "Phòng Kinh doanh",
    at: time(0),
    members: ["ql-1", "gd", "ql-2", "sale-1", "sale-2", "sale-3", "sale-4"].map(
      (id, i) => ({ id, rank: i ? "member" : "lead" }),
    ),
  });
  team.messages = [
    say("ql-1", "Cả nhóm cập nhật lịch gặp khách tuần này giúp mình nhé."),
    say("sale-2", "Em đã xếp xong, chiều nay em gửi bảng."),
    say("ql-1", "@Hoàng Anh nhớ gọi lại hai khách hẹn hôm qua."),
  ];
  team.seen = { "ql-1": "mau-3", "sale-2": "mau-2" };
  team.pins = ["mau-1"];
  const stock = blank({
    id: "nhom-giao-hang",
    kind: "group",
    name: "Giao hàng trong tuần",
    at: time(0),
    members: ["ql-1", "sale-1", "kho-1", "kho-2", "kt-1"].map((id, i) => ({
      id,
      rank: i ? "member" : "lead",
    })),
  });
  stock.messages = [
    say("kho-1", "Kho đã xếp xong hai chuyến sáng mai."),
    say("sale-1", "Khách hẹn nhận trước 10 giờ, nhờ anh đi chuyến đầu."),
  ];
  stock.seen = { "kho-1": "mau-4", "sale-1": "mau-5" };
  stock.todos = [
    {
      id: "mau-viec-1",
      by: "ql-1",
      text: "Kiểm phụ kiện trước khi xếp xe",
      owner: "kho-1",
      done: true,
    },
    {
      id: "mau-viec-2",
      by: "ql-1",
      text: "Gọi khách xác nhận giờ nhận",
      owner: "sale-1",
      done: false,
    },
  ];
  const outside = blank({
    id: "nhom-chu-nha",
    kind: "group",
    name: "Trao đổi với chủ nhà Hồ Tây",
    at: time(0),
    link: { kind: "project", id: demo.projects[0].id },
    members: [
      { id: "sale-1", rank: "lead" },
      { id: "tk-1", rank: "member" },
      { id: "kh-mau", rank: "member", outside: true, name: "Chị Mai Phương" },
    ],
  });
  outside.messages = [
    say("sale-1", "Em gửi chị lịch qua xem mẫu nhôm cuối tuần này ạ.", false),
    say("kh-mau", "Sáng thứ bảy chị rảnh em nhé.", false),
    say("tk-1", "Anh em mang theo hai màu mẫu để chị so."),
  ];
  outside.seen = { "sale-1": "mau-7", "kh-mau": "mau-7" };
  return { rooms: [...projects, team, stock, outside] };
}

export const allName = "@Tất cả";
export const memberName = (r: Room | undefined, who: string) =>
  r?.members.find((m) => m.id === who)?.name ??
  person(who)?.name ??
  r?.waiting.find((g) => g.id === who)?.name ??
  r?.blocked.find((g) => g.id === who)?.name ??
  "Người đã rời nhóm";
export const isOutside = (r: Room | undefined, who: string) =>
  r?.members.find((m) => m.id === who)?.outside === true || !staff(who);
export const memberOf = (r: Room, who: string) =>
  r.members.find((m) => m.id === who);
export const hasOutside = (r: Room) => r.members.some((m) => m.outside);
export const usable = (i: Invite, now: string) =>
  !i.off && i.used < i.max && now < i.until;

// What one person may read. An outsider never gets internal messages, nor
// anything written before they were let in.
export function readable(r: Room, who: string): Message[] {
  const m = memberOf(r, who);
  if (!m) return [];
  if (!m.outside) return r.messages;
  const last = m.after ? r.messages.findIndex((x) => x.id === m.after) : -1;
  // A lost mark hides everything instead of opening everything.
  if (m.after && last < 0) return [];
  return r.messages.slice(last + 1).filter((x) => !x.internal);
}
// The two sides of a room with outsiders: what stays in the company, and what
// the dealer or guest reads too.
export type Side = "in" | "out";
export const seenAt = (r: Room, who: string, side: Side) =>
  (side === "out" ? (r.seenOut ?? r.seen) : r.seen)[who];
export const mentions = (text: string, name: string) =>
  text.includes("@" + name) || text.includes(allName);

export const emojis = ["👍", "❤️", "😄", "😮", "🙏", "✅"] as const;
const newId = z.object({ id });
export const roomCommand = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("create"),
    ...newId.shape,
    name: line(80),
    members: z.array(id).max(199),
    link: room.shape.link,
  }),
  z.strictObject({ op: z.literal("direct"), ...newId.shape, with: id }),
  z.strictObject({
    op: z.literal("say"),
    room: id,
    ...newId.shape,
    text: z.string().trim().max(maxText),
    internal: z.boolean(),
    reply: id.optional(),
    card: card.optional(),
    poll: z
      .strictObject({
        question: line(200),
        many: z.boolean(),
        options: z.array(line(100)).min(2).max(10),
      })
      .optional(),
    part: partIn.optional(),
  }),
  z.strictObject({
    op: z.literal("forward"),
    room: id,
    ...newId.shape,
    text: line(maxText),
    from: line(120),
  }),
  z.strictObject({
    op: z.literal("edit"),
    room: id,
    message: id,
    text: line(maxText),
  }),
  z.strictObject({ op: z.literal("recall"), room: id, message: id }),
  z.strictObject({
    op: z.literal("react"),
    room: id,
    message: id,
    emoji: z.enum(emojis),
  }),
  z.strictObject({
    op: z.literal("vote"),
    room: id,
    message: id,
    option: id,
  }),
  z.strictObject({ op: z.literal("endPoll"), room: id, message: id }),
  z.strictObject({
    op: z.literal("decide"),
    room: id,
    message: id,
    ok: z.boolean(),
    reason: line(200).optional(),
  }),
  z.strictObject({
    op: z.literal("seen"),
    room: id,
    message: id,
    side: z.enum(["in", "out"]).optional(),
  }),
  z.strictObject({ op: z.literal("pin"), room: id, message: id }),
  z.strictObject({ op: z.literal("rename"), room: id, name: line(80) }),
  z.strictObject({
    op: z.literal("add"),
    room: id,
    members: z.array(id).min(1).max(199),
  }),
  z.strictObject({ op: z.literal("remove"), room: id, member: id }),
  z.strictObject({ op: z.literal("block"), room: id, member: id }),
  z.strictObject({ op: z.literal("unblock"), room: id, member: id }),
  z.strictObject({
    op: z.literal("rank"),
    room: id,
    member: id,
    rank: member.shape.rank,
  }),
  z.strictObject({ op: z.literal("leave"), room: id }),
  z.strictObject({
    op: z.literal("rule"),
    room: id,
    onlyLead: z.boolean().optional(),
    closed: z.boolean().optional(),
  }),
  z.strictObject({
    op: z.literal("invite"),
    room: id,
    ...newId.shape,
    token: invite.shape.token,
    until: at,
    max: invite.shape.max,
  }),
  z.strictObject({ op: z.literal("inviteOff"), room: id, invite: id }),
  z.strictObject({
    op: z.literal("answer"),
    room: id,
    guest: id,
    accept: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("note"),
    room: id,
    ...newId.shape,
    list: z.enum(["notes", "decisions"]),
    text: line(1000),
  }),
  z.strictObject({
    op: z.literal("noteOff"),
    room: id,
    item: id,
    list: z.enum(["notes", "todos", "reminders"]),
  }),
  z.strictObject({
    op: z.literal("todo"),
    room: id,
    ...newId.shape,
    text: line(180),
    owner: id.optional(),
    due: z.iso.date().optional(),
  }),
  z.strictObject({ op: z.literal("todoDone"), room: id, item: id }),
  z.strictObject({
    op: z.literal("remind"),
    room: id,
    ...newId.shape,
    text: line(180),
    at,
  }),
  z.strictObject({ op: z.literal("remindDone"), room: id, item: id }),
]);
export type RoomCommand = z.infer<typeof roomCommand>;
export const guestOps = [
  "say",
  "edit",
  "recall",
  "react",
  "vote",
  "seen",
  "leave",
] as const satisfies readonly RoomCommand["op"][];

function need(ok: unknown, text: string): asserts ok {
  if (!ok) throw Error(text);
}
// Ids of every file a room still holds. What is no longer here may be deleted.
export const fileIds = (s: Rooms) =>
  s.rooms.flatMap((r) =>
    r.messages.flatMap((m) =>
      m.part?.kind === "files" ? m.part.files.map((f) => f.id) : [],
    ),
  );
const cut = (s: string, max: number) =>
  s.length > max ? s.slice(0, max - 1) + "…" : s;

// Returns the next state or throws a sentence for the screen.
export function applyRoom(
  before: Rooms,
  me: string,
  input: RoomCommand,
  now: string,
): Rooms {
  const c = roomCommand.parse(input),
    next = structuredClone(before),
    insider = staff(me);
  const fresh = (value: string) =>
    need(
      !next.rooms.some(
        (r) =>
          r.id === value ||
          [r.messages, r.notes, r.decisions, r.todos, r.reminders, r.invites]
            .flat()
            .some((x) => x.id === value),
      ),
      "Nội dung này đã được lưu.",
    );
  if ("id" in c) fresh(c.id);
  if (c.op === "create" || c.op === "direct") {
    need(insider, "Chỉ nhân viên VinaKIN được tạo nhóm.");
    const others = [
      ...new Set(c.op === "direct" ? [c.with] : c.members),
    ].filter((x) => x !== me);
    need(
      others.every((x) => person(x)),
      "Có người không nằm trong danh bạ.",
    );
    need(others.length || c.op === "create", "Chọn người để nhắn.");
    if (c.op === "direct") {
      need(staff(c.with), "Chat riêng chỉ dùng giữa nhân viên.");
      need(
        !next.rooms.some(
          (r) =>
            r.kind === "direct" && memberOf(r, me) && memberOf(r, others[0]),
        ),
        "Đã có cuộc chat riêng với người này.",
      );
    }
    const made = blank({
      id: c.id,
      kind: c.op === "direct" ? "direct" : "group",
      name: c.op === "direct" ? person(c.with)!.name : c.name,
      at: now,
      members: [
        { id: me, rank: "lead" },
        ...others.map((x): Member => ({
          id: x,
          rank: "member",
          ...(staff(x) ? {} : { outside: true as const }),
        })),
      ],
    });
    if (c.op === "create" && c.link) made.link = c.link;
    made.log.push({
      at: now,
      by: me,
      text:
        person(me)!.name +
        (c.op === "direct"
          ? " bắt đầu cuộc chat riêng"
          : " tạo nhóm với " + others.length + " người"),
    });
    next.rooms.push(made);
    return state.parse(next);
  }

  const r = next.rooms.find((x) => x.id === c.room),
    mine = r && memberOf(r, me);
  need(r && mine, "Bạn không ở trong nhóm này.");
  const lead = mine.rank === "lead",
    helper = lead || mine.rank === "deputy",
    log = (text: string) =>
      // Names are written out: a person who left has no record to look up.
      r.log.push({
        at: now,
        by: me,
        text: cut(memberName(r, me) + " " + text, 240),
      }),
    name = (who: string) => memberName(r, who),
    // Project messages are in another store, so only their id is known here.
    known = (m: string) => {
      const found = readable(r, me).find((x) => x.id === m);
      need(
        found ||
          // Someone let in by a code only knows what they can read here.
          (r.kind === "project" &&
            !mine.name &&
            !r.messages.some((x) => x.id === m)),
        "Không tìm thấy tin nhắn.",
      );
      need(!found?.recalled, "Tin đã thu hồi.");
      return found;
    },
    open = () => need(!r.closed, "Nhóm đã đóng. Trưởng nhóm có thể mở lại."),
    inside = () => need(insider, "Chỉ nhân viên VinaKIN dùng được mục này."),
    group = () =>
      need(
        r.kind === "group",
        "Phòng này không đổi được thành viên theo cách này.",
      );

  switch (c.op) {
    case "say":
    case "forward": {
      open();
      need(!r.onlyLead || helper, "Nhóm đang để chỉ trưởng nhóm được gửi.");
      const said: Message = {
        id: c.id,
        by: me,
        at: now,
        text: c.text,
        // Forwarded text stays inside the company.
        internal: c.op === "forward" ? true : c.internal,
      };
      if (c.op === "forward") {
        inside();
        said.from = c.from;
      } else {
        need(insider || !c.internal, "Tin nội bộ chỉ dành cho nhân viên.");
        // Nobody outside is here yet: whoever joins later must not read it.
        if (insider && !hasOutside(r)) said.internal = true;
        if (c.reply) {
          const source = known(c.reply);
          need(
            !source?.internal || said.internal,
            "Tin nội bộ không được trích ra cho người ngoài.",
          );
          said.reply = c.reply;
        }
        if (c.card) {
          inside();
          need(said.internal, "Thẻ hồ sơ CRM chỉ gửi ở phạm vi Nội bộ.");
          said.card = c.card;
        }
        if (c.poll) {
          inside();
          const texts = c.poll.options.map((o) => o.toLowerCase());
          need(
            new Set(texts).size === texts.length,
            "Có hai lựa chọn giống nhau.",
          );
          said.poll = {
            ...c.poll,
            closed: false,
            options: c.poll.options.map((text, i) => ({
              id: "lc-" + (i + 1),
              text,
              votes: [],
            })),
          };
        }
        const p = c.part;
        if (p) {
          need(!c.card && !c.poll, "Mỗi tin chỉ gửi một loại nội dung.");
          if (p.kind === "files") {
            // A file belongs to one message, so nobody can reach another
            // person's file by naming it again.
            const old = new Set(fileIds(next)),
              ids = p.files.map((f) => f.id);
            need(
              new Set(ids).size === ids.length && !ids.some((x) => old.has(x)),
              "Tệp này đã được gửi.",
            );
            said.part = p;
          } else {
            need(!c.text, "Phần này không kèm chữ.");
            if (p.kind === "place") {
              const own = r.kind === "project" ? r.id : r.link?.id;
              need(
                said.internal || p.project === own,
                "Chỉ gửi ra ngoài vị trí công trình của phòng này.",
              );
              said.part = p;
            } else if (p.kind === "task" || p.kind === "ask") {
              inside();
              need(
                said.internal,
                "Việc và yêu cầu duyệt chỉ gửi ở phạm vi Nội bộ.",
              );
              const who = p.kind === "task" ? p.owner : p.to;
              need(
                memberOf(r, who) && !isOutside(r, who),
                "Chọn nhân viên trong phòng.",
              );
              if (p.kind === "task") {
                const todo = "v-" + c.id;
                fresh(todo);
                r.todos.push({
                  id: todo,
                  by: me,
                  text: p.text,
                  owner: p.owner,
                  due: p.due,
                  done: false,
                });
                said.part = { ...p, todo };
              } else {
                need(who !== me, "Không tự duyệt yêu cầu của mình.");
                said.part = { ...p, state: "wait" };
              }
            } else said.part = p;
          }
        }
        need(
          said.text || said.card || said.poll || said.part,
          "Nhập nội dung tin nhắn.",
        );
      }
      r.messages.push(said);
      if (r.kind !== "project") {
        if (!said.internal && r.seenOut) r.seenOut[me] = said.id;
        else r.seen[me] = said.id;
      }
      break;
    }
    case "edit":
    case "recall": {
      open();
      const m = known(c.message);
      need(m && m.by === me, "Chỉ người gửi được sửa hoặc thu hồi tin.");
      if (c.op === "edit") {
        need(
          !m.card && !m.poll && !m.part && !m.from,
          "Tin này không sửa được chữ.",
        );
        m.text = c.text;
        m.edited = now;
      } else {
        const p = m.part;
        need(
          p?.kind !== "ask" || p.state === "wait",
          "Yêu cầu đã có trả lời, không thu hồi được.",
        );
        if (p?.kind === "task")
          r.todos = r.todos.filter((t) => t.id !== p.todo);
        m.text = "";
        m.recalled = true;
        delete m.part;
        delete m.card;
        delete m.poll;
        delete m.from;
        delete m.reply;
        delete r.reactions[m.id];
        r.pins = r.pins.filter((x) => x !== m.id);
      }
      break;
    }
    case "react": {
      open();
      known(c.message);
      const all = (r.reactions[c.message] ??= {});
      if (all[me] === c.emoji) delete all[me];
      else all[me] = c.emoji;
      if (!Object.keys(all).length) delete r.reactions[c.message];
      break;
    }
    case "vote": {
      open();
      const m = known(c.message),
        option = m?.poll?.options.find((o) => o.id === c.option);
      need(m?.poll && option, "Không tìm thấy lựa chọn.");
      need(!m.poll.closed, "Bình chọn đã kết thúc.");
      const had = option.votes.includes(me);
      for (const o of m.poll.options)
        if (o === option || !m.poll.many)
          o.votes = o.votes.filter((x) => x !== me);
      if (!had) option.votes.push(me);
      break;
    }
    case "endPoll": {
      const m = known(c.message);
      need(m?.poll, "Không tìm thấy bình chọn.");
      need(m.by === me || lead, "Chỉ người tạo hoặc trưởng nhóm được chốt.");
      m.poll.closed = true;
      break;
    }
    case "decide": {
      inside();
      open();
      const p = known(c.message)?.part;
      need(p?.kind === "ask", "Không tìm thấy yêu cầu duyệt.");
      need(p.to === me, "Chỉ người được hỏi mới trả lời được.");
      need(p.state === "wait", "Yêu cầu này đã được trả lời.");
      need(c.ok || c.reason, "Ghi lý do khi chưa duyệt.");
      p.state = c.ok ? "yes" : "no";
      p.at = now;
      if (c.reason) p.reason = c.reason;
      log((c.ok ? "duyệt: " : "chưa duyệt: ") + p.text);
      break;
    }
    case "seen":
      if (r.kind !== "project")
        need(
          readable(r, me).some((x) => x.id === c.message),
          "Không tìm thấy tin nhắn.",
        );
      if (c.side && insider) {
        r.seenOut ??= { ...r.seen };
        if (c.side === "out") r.seenOut[me] = c.message;
        else r.seen[me] = c.message;
      } else {
        r.seen[me] = c.message;
        if (r.seenOut) r.seenOut[me] = c.message;
      }
      break;
    case "pin":
      inside();
      open();
      if (r.pins.includes(c.message))
        r.pins = r.pins.filter((x) => x !== c.message);
      else {
        known(c.message);
        need(r.pins.length < 20, "Mỗi phòng ghim tối đa 20 tin.");
        r.pins.unshift(c.message);
      }
      break;
    case "rename":
      group();
      need(helper, "Chỉ trưởng nhóm hoặc phó nhóm được đổi tên.");
      log("đổi tên nhóm thành “" + c.name + "”");
      r.name = c.name;
      break;
    case "add": {
      inside();
      open();
      need(r.kind !== "direct", "Chat riêng chỉ có hai người. Hãy tạo nhóm.");
      for (const who of new Set(c.members)) {
        need(person(who), "Có người không nằm trong danh bạ.");
        need(!memberOf(r, who), name(who) + " đã ở trong nhóm.");
        need(
          !r.blocked.some((b) => b.id === who),
          name(who) + " đang bị chặn.",
        );
        if (!staff(who)) {
          need(lead, "Chỉ trưởng nhóm được thêm người ngoài.");
          r.members.push({
            id: who,
            rank: "member",
            outside: true,
            ...(r.messages.length ? { after: r.messages.at(-1)!.id } : {}),
          });
        } else r.members.push({ id: who, rank: "member" });
        log("thêm " + name(who));
      }
      break;
    }
    case "remove":
    case "block": {
      const who = memberOf(r, c.member);
      need(r.kind !== "direct", "Chat riêng không xóa được người.");
      need(who && who.id !== me, "Không tìm thấy thành viên.");
      need(
        lead || (helper && who.rank === "member" && !who.outside),
        "Bạn chưa có quyền xóa người này.",
      );
      need(who.rank !== "lead", "Không xóa được trưởng nhóm.");
      const label = name(who.id);
      if (c.op === "block") {
        need(who.outside, "Chỉ chặn người ngoài.");
        r.blocked.push({ id: who.id, name: label });
      }
      r.members = r.members.filter((m) => m !== who);
      delete r.seen[who.id];
      delete r.seenOut?.[who.id];
      log((c.op === "block" ? "chặn " : "xóa ") + label);
      break;
    }
    case "unblock": {
      need(lead, "Chỉ trưởng nhóm được bỏ chặn.");
      const who = r.blocked.find((b) => b.id === c.member);
      need(who, "Không tìm thấy người này.");
      r.blocked = r.blocked.filter((b) => b !== who);
      log("bỏ chặn " + who.name);
      break;
    }
    case "rank": {
      need(lead, "Chỉ trưởng nhóm được phân quyền.");
      const who = memberOf(r, c.member);
      need(who && who !== mine, "Không tìm thấy thành viên.");
      need(!who.outside, "Người ngoài không giữ vai trò trong nhóm.");
      need(r.kind !== "direct", "Chat riêng không có trưởng nhóm.");
      if (c.rank === "lead") mine.rank = "member";
      who.rank = c.rank;
      log(
        c.rank === "lead"
          ? "chuyển trưởng nhóm cho " + name(who.id)
          : c.rank === "deputy"
            ? "đặt " + name(who.id) + " làm phó nhóm"
            : "bỏ quyền phó nhóm của " + name(who.id),
      );
      break;
    }
    case "leave":
      if (!mine.name) group();
      need(
        !lead || r.members.length === 1,
        "Chuyển trưởng nhóm cho người khác trước khi rời.",
      );
      log("rời nhóm");
      if (r.members.length === 1) r.closed = true;
      else r.members = r.members.filter((m) => m !== mine);
      break;
    case "rule":
      group();
      need(lead, "Chỉ trưởng nhóm được đổi cài đặt.");
      if (c.onlyLead !== undefined && c.onlyLead !== r.onlyLead) {
        r.onlyLead = c.onlyLead;
        log(
          c.onlyLead
            ? "bật chỉ trưởng nhóm được gửi"
            : "cho mọi người cùng gửi",
        );
      }
      if (c.closed !== undefined && c.closed !== r.closed) {
        r.closed = c.closed;
        // A closed group must not let anyone in through an old code.
        if (c.closed) for (const i of r.invites) i.off = true;
        log(c.closed ? "đóng nhóm" : "mở lại nhóm");
      }
      break;
    case "invite":
      // In a project room a guest only gets what is said on the shared side:
      // samples, quotes and files are kept in another store, see guestView().
      need(r.kind !== "direct", "Chat riêng không mời thêm người.");
      open();
      need(lead, "Chỉ trưởng nhóm được mời người ngoài.");
      need(c.until > now, "Hạn mời phải ở phía sau hiện tại.");
      r.invites.push({
        id: c.id,
        token: c.token,
        by: me,
        at: now,
        until: c.until,
        max: c.max,
        used: 0,
        off: false,
      });
      log("tạo mã mời cho " + c.max + " người");
      break;
    case "inviteOff": {
      need(lead, "Chỉ trưởng nhóm được tắt mã mời.");
      const i = r.invites.find((x) => x.id === c.invite);
      need(i, "Không tìm thấy mã mời.");
      i.off = true;
      log("tắt mã mời");
      break;
    }
    case "answer": {
      need(lead, "Chỉ trưởng nhóm được duyệt người ngoài.");
      const guest = r.waiting.find((g) => g.id === c.guest);
      need(guest, "Người này không còn chờ duyệt.");
      if (c.accept) open();
      r.waiting = r.waiting.filter((g) => g !== guest);
      if (c.accept)
        r.members.push({
          id: guest.id,
          name: guest.name,
          rank: "member",
          outside: true,
          ...(r.messages.length ? { after: r.messages.at(-1)!.id } : {}),
        });
      log((c.accept ? "duyệt " : "từ chối ") + guest.name);
      break;
    }
    case "note":
      inside();
      open();
      r[c.list].unshift({ id: c.id, by: me, at: now, text: c.text });
      break;
    case "noteOff": {
      inside();
      const list = r[c.list] as { id: string; by: string }[],
        item = list.find((x) => x.id === c.item);
      need(item, "Mục này đã được bỏ.");
      need(item.by === me || helper, "Chỉ người ghi hoặc trưởng nhóm được bỏ.");
      list.splice(list.indexOf(item), 1);
      break;
    }
    case "todo":
      inside();
      open();
      need(
        !c.owner || (memberOf(r, c.owner) && !isOutside(r, c.owner)),
        "Giao việc cho nhân viên trong nhóm.",
      );
      r.todos.push({
        id: c.id,
        by: me,
        text: c.text,
        done: false,
        ...(c.owner ? { owner: c.owner } : {}),
        ...(c.due ? { due: c.due } : {}),
      });
      break;
    case "todoDone":
    case "remindDone": {
      inside();
      const item = (c.op === "todoDone" ? r.todos : r.reminders).find(
        (x) => x.id === c.item,
      );
      need(item, "Mục này đã được bỏ.");
      item.done = !item.done;
      break;
    }
    case "remind":
      inside();
      open();
      need(c.at > now, "Giờ nhắc phải ở phía sau hiện tại.");
      r.reminders.push({
        id: c.id,
        by: me,
        text: c.text,
        at: c.at,
        done: false,
      });
      break;
  }
  return state.parse(next);
}

// ---- Outside people, by the code in the QR ----

export const inviteRoom = (s: Rooms, token: string) => {
  const r = s.rooms.find((x) => x.invites.some((i) => i.token === token));
  return r && { r, invite: r.invites.find((i) => i.token === token)! };
};
export function askToJoin(
  before: Rooms,
  token: string,
  guest: string,
  name: string,
  now: string,
): Rooms {
  const next = structuredClone(before),
    found = inviteRoom(next, token);
  need(found, "Mã mời không đúng.");
  const { r, invite: i } = found;
  need(!r.blocked.some((b) => b.id === guest), "Mã mời không dùng được nữa.");
  if (memberOf(r, guest) || r.waiting.some((g) => g.id === guest))
    return before;
  need(!r.closed && usable(i, now), "Mã mời không dùng được nữa.");
  // A guest never carries a staff name, so nobody mistakes one for the other.
  need(
    !r.members.some((m) => fold(memberName(r, m.id)) === fold(name.trim())),
    "Tên này đã có trong nhóm. Bạn ghi thêm họ hoặc đơn vị.",
  );
  i.used++;
  r.waiting.push({ id: guest, name: name.trim(), at: now, invite: i.id });
  r.log.push({
    at: now,
    by: guest,
    text: cut(name.trim(), 60) + " xin vào nhóm",
  });
  return state.parse(next);
}

export type GuestPart =
  PartOf<"files" | "contact" | "measure"> | Omit<PartOf<"place">, "project">;
export type GuestMessage = {
  id: string;
  who: string;
  mine: boolean;
  outside: boolean;
  at: string;
  text: string;
  edited: boolean;
  recalled: boolean;
  reply?: { id: string; who: string; text: string };
  part?: GuestPart;
  poll?: {
    question: string;
    many: boolean;
    closed: boolean;
    options: { id: string; text: string; votes: number; mine: boolean }[];
  };
  reactions: Record<string, number>;
  reacted?: string;
};
export type GuestView =
  | { status: "ask" | "wait" | "over" }
  | {
      status: "in";
      room: string;
      canSay: boolean;
      name: string;
      members: { name: string; outside: boolean }[];
      pins: string[];
      messages: GuestMessage[];
    };
function guestPart(p: Part): GuestPart | undefined {
  switch (p.kind) {
    case "files":
      return { kind: p.kind, files: p.files.map((f) => ({ ...f })) };
    case "contact":
      return {
        kind: p.kind,
        name: p.name,
        ...(p.job ? { job: p.job } : {}),
        ...(p.phone ? { phone: p.phone } : {}),
      };
    case "place":
      return { kind: p.kind, name: p.name, address: p.address };
    case "measure":
      return {
        kind: p.kind,
        place: p.place,
        rows: p.rows.map(({ name, w, h, count }) => ({ name, w, h, count })),
        ...(p.note ? { note: p.note } : {}),
      };
    // Work and approvals stay in the company.
    default:
      return undefined;
  }
}
// Everything a guest's page receives. Built field by field on purpose: a new
// field on a room must not reach outsiders by itself.
export function guestView(
  s: Rooms,
  token: string,
  guest: string | undefined,
  now: string,
): GuestView {
  const found = inviteRoom(s, token);
  if (!found) return { status: "over" };
  const { r, invite: i } = found;
  if (guest && r.blocked.some((b) => b.id === guest)) return { status: "over" };
  if (guest && r.waiting.some((g) => g.id === guest)) return { status: "wait" };
  const m = guest ? memberOf(r, guest) : undefined;
  if (!guest || !m?.outside)
    return { status: !r.closed && usable(i, now) ? "ask" : "over" };
  const list = readable(r, guest);
  return {
    status: "in",
    room: r.name,
    name: memberName(r, guest),
    canSay: !r.closed && !r.onlyLead,
    members: r.members.map((x) => ({
      name: memberName(r, x.id),
      outside: !!x.outside,
    })),
    pins: r.pins.filter((p) => list.some((x) => x.id === p)),
    messages: list.map((x): GuestMessage => {
      const source = x.reply ? list.find((y) => y.id === x.reply) : undefined,
        reactions = r.reactions[x.id] ?? {},
        // Only faces of people who can see the message count here.
        counts: Record<string, number> = {};
      for (const e of Object.values(reactions))
        counts[e] = (counts[e] ?? 0) + 1;
      const shared = x.part && guestPart(x.part);
      return {
        id: x.id,
        who: memberName(r, x.by),
        mine: x.by === guest,
        outside: isOutside(r, x.by),
        at: x.at,
        text: x.text,
        edited: !!x.edited,
        recalled: !!x.recalled,
        ...(x.reply
          ? {
              reply: source
                ? {
                    id: source.id,
                    who: memberName(r, source.by),
                    text: source.recalled
                      ? "Tin đã thu hồi"
                      : cut(
                          source.text ||
                            source.poll?.question ||
                            (source.part ? partText(source.part) : ""),
                          120,
                        ),
                  }
                : { id: "", who: "", text: "Tin trước khi bạn vào nhóm" },
            }
          : {}),
        ...(shared ? { part: shared } : {}),
        ...(x.poll
          ? {
              poll: {
                question: x.poll.question,
                many: x.poll.many,
                closed: x.poll.closed,
                options: x.poll.options.map((o) => ({
                  id: o.id,
                  text: o.text,
                  votes: o.votes.length,
                  mine: o.votes.includes(guest),
                })),
              },
            }
          : {}),
        reactions: counts,
        ...(reactions[guest] ? { reacted: reactions[guest] } : {}),
      };
    }),
  };
}
