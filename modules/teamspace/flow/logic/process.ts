import { z } from "zod";
export const people = {
  sale: "Kinh doanh",
  plant: "Mua hàng",
  tech: "Kỹ thuật",
  accounts: "Kế toán",
  store: "Kho",
  ship: "Giao nhận",
  manager: "Quản lý",
} as const;
export type Person = keyof typeof people;
export const identities = Object.keys(people) as Person[];
const person = z.enum(identities as [Person, ...Person[]]);
const word = z.string().trim().min(1).max(96);
const lane = z.enum(["all", "stock", "factory"]);
const node = z
  .object({
    id: word,
    label: word,
    owner: person,
    second: person.optional(),
    branch: lane,
    hours: z.number().int().min(1).max(720),
    approval: z.boolean(),
    output: word,
  })
  .strict();
const field = z
  .object({
    id: word,
    label: word,
    type: z.enum(["text", "number", "date"]),
    required: z.boolean(),
    branch: lane,
  })
  .strict();
export const blueprint = z
  .object({
    name: word,
    send: z.boolean(),
    warn: z.boolean(),
    escalate: z.boolean(),
    lead: z.number().int().min(0).max(168),
    nodes: z.array(node).min(1).max(28),
    fields: z.array(field).max(16),
  })
  .strict();
export type Design = z.infer<typeof blueprint>;
export type NodeSpec = Design["nodes"][number];
export const lanes = {
  all: "Cả hai nhánh",
  stock: "Có sẵn",
  factory: "Đặt nhà máy",
};
export const locks: Record<string, Person> = {
  factory: "plant",
  request: "sale",
  debt: "accounts",
  export: "store",
  deliver: "ship",
  review: "manager",
};
export const step = (
  id: string,
  label: string,
  owner: Person,
  output: string,
  extra: Partial<NodeSpec> = {},
): NodeSpec => ({
  id,
  label,
  owner,
  branch: "all",
  hours: 8,
  approval: false,
  output,
  ...extra,
});
export const skeleton: Design = {
  name: "Đặt hàng phát sinh và tồn kho",
  send: true,
  warn: true,
  escalate: true,
  lead: 2,
  fields: [
    {
      id: "quote",
      label: "Mã báo giá",
      type: "text",
      required: true,
      branch: "all",
    },
    {
      id: "schedule",
      label: "Ngày hẹn nhà máy",
      type: "date",
      required: true,
      branch: "factory",
    },
  ],
  nodes: [
    step("check", "Đối chiếu tồn", "store", "Vị trí hàng", { branch: "stock" }),
    step("factory", "Xác nhận lịch nhà máy", "plant", "Mã đặt hàng", {
      branch: "factory",
    }),
    step("request", "Đề nghị xuất kho", "sale", "Phiếu đề nghị"),
    step("debt", "Duyệt công nợ", "accounts", "Căn cứ duyệt", {
      approval: true,
    }),
    step("export", "Xuất kho", "store", "Mã phiếu xuất"),
    step("deliver", "Giao hàng", "ship", "Mã bàn giao"),
    step("review", "Duyệt doanh số", "manager", "Căn cứ duyệt", {
      approval: true,
    }),
  ],
};
export const families = [
  ["Báo giá", "Xác minh bản vẽ", "tech", "Mã bản vẽ"],
  ["Mua hàng", "Đối chiếu báo giá đầu vào", "plant", "Phiếu đối chiếu"],
  ["Kho", "Kiểm tra quy cách đóng gói", "store", "Mã kiện"],
  ["Kỹ thuật", "Nghiệm thu thông số", "tech", "Phiếu kỹ thuật"],
  ["Giao nhận", "Xác nhận tuyến giao", "ship", "Mã tuyến"],
  ["Kinh doanh", "Xác nhận điểm nhận", "sale", "Mã điểm nhận"],
] as const;
const variants = [
  ["giao tiêu chuẩn", "Xác nhận người nhận", "sale", "Mã xác nhận"],
  ["giao nhiều đợt", "Lập lịch từng đợt", "ship", "Ngày giao đầu"],
  ["có lắp đặt", "Xếp lịch lắp", "tech", "Tổ thực hiện"],
  ["qua đại lý", "Kiểm tra đại lý", "sale", "Mã đại lý"],
  ["giao công trình", "Chốt khung giờ vào công trường", "ship", "Giờ vào"],
] as const;
export const library = families.flatMap(([group, name, role, result]) =>
  variants.map(([title, extra, owner, output], i) => {
    const d = structuredClone(skeleton);
    d.name = group + " · " + title;
    d.nodes.splice(
      2,
      0,
      step(
        "verify",
        name,
        i === 2 && role === "sale" ? "tech" : role,
        result,
        i === 2 ? { approval: true, second: "manager" } : {},
      ),
    );
    d.nodes.splice(-2, 0, step("arrange", extra, owner, output));
    d.fields.push({
      id: "reference",
      label: result,
      type: "text",
      required: false,
      branch: "all",
    });
    return { group, design: d };
  }),
);
export type Route = "stock" | "factory";
export const pathFor = (d: Design, route: Route) =>
  d.nodes.filter((n) => n.branch === "all" || n.branch === route);
export function inspect(d: Design) {
  const errors = new Set<string>();
  if (!blueprint.safeParse(d).success)
    errors.add(
      "Điền đủ tên, đầu ra và thời hạn từ 1 đến 720 giờ. Kiểm tra trường nhập.",
    );
  if (new Set(d.nodes.map((n) => n.id)).size !== d.nodes.length)
    errors.add("Trùng mã bước.");
  if (
    new Set(d.fields.map((f) => f.label.trim().toLowerCase())).size !==
      d.fields.length ||
    new Set(d.fields.map((f) => f.id)).size !== d.fields.length
  )
    errors.add("Trùng trường dữ liệu.");
  if (
    !d.fields.some(
      (f) =>
        f.id === "quote" &&
        f.required &&
        f.branch === "all" &&
        f.type === "text",
    )
  )
    errors.add("Cần mã báo giá ở cả hai nhánh.");
  for (const n of d.nodes) {
    if (
      Object.hasOwn(locks, n.id) &&
      (locks[n.id] !== n.owner ||
        n.branch !== (n.id === "factory" ? "factory" : "all") ||
        n.approval !== ["review", "debt"].includes(n.id))
    )
      errors.add(
        "Không được đổi vai, phạm vi hoặc kiểu duyệt của bước bắt buộc.",
      );
    if (n.second === n.owner) errors.add("Hai người duyệt phải khác nhau.");
    if (n.approval && (n.owner === "sale" || n.second === "sale"))
      errors.add("Người lập không thể tự duyệt.");
    if (n.second && !n.approval)
      errors.add("Chỉ thêm người duyệt thứ hai ở bước duyệt.");
    if (d.warn && d.lead >= n.hours)
      errors.add("Thời gian báo trước phải ngắn hơn hạn của từng bước.");
  }
  for (const route of ["stock", "factory"] as const) {
    const ids = pathFor(d, route).map((n) => n.id);
    const required = Object.keys(locks).filter(
      (id) => id !== "factory" || route === "factory",
    );
    if (
      ids.filter((id) => Object.hasOwn(locks, id)).join() !== required.join() ||
      ids.at(-1) !== "review"
    )
      errors.add(
        lanes[route] +
          " cần đúng thứ tự từ đề nghị, duyệt nợ, xuất, giao đến duyệt doanh số. Nhánh nhà máy phải có bước đặt hàng trước đề nghị.",
      );
  }
  return [...errors];
}
const positive = z.number().int().positive().max(1e12);
const route = z.enum(["stock", "factory"]);
const form = z
  .object({
    doc: word,
    title: word,
    route,
    qty: positive,
    amount: positive,
    answers: z.record(z.string(), z.string().trim().max(160)),
  })
  .strict();
export type FormDataSet = z.infer<typeof form>;
const ticket = form.extend({
  id: word,
  author: person,
  version: positive,
  index: z.number().int().nonnegative(),
  delivered: z.number().int().nonnegative(),
  signed: z.array(person),
  entered: z.number(),
  state: z.enum(["open", "returned", "done"]),
  posted: z.number().optional(),
});
export type Ticket = z.infer<typeof ticket>;
const notice = z.object({
  key: z.string(),
  ticket: word,
  to: person,
  body: z.string(),
  at: z.number(),
  state: z.enum(["sent", "failed", "read"]),
  retries: z.number(),
});
export const roomSchema = z.object({
  rev: z.number().int(),
  shift: z.number(),
  draft: blueprint.optional(),
  versions: z.array(blueprint).min(1),
  tickets: z.array(ticket),
  notices: z.array(notice),
  audit: z.array(
    z.object({
      at: z.number(),
      user: person,
      what: z.string(),
      ref: z.string(),
    }),
  ),
});
export type Room = z.infer<typeof roomSchema>;
const commandId = { id: word };
export const command = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draft"), design: blueprint }).strict(),
  z.object({ kind: z.literal("publish"), design: blueprint }).strict(),
  z.object({ kind: z.literal("create"), data: form }).strict(),
  z
    .object({
      kind: z.literal("advance"),
      ...commandId,
      note: word,
      qty: positive.optional(),
    })
    .strict(),
  z.object({ kind: z.literal("return"), ...commandId, note: word }).strict(),
  z.object({ kind: z.literal("resume"), ...commandId, note: word }).strict(),
  z
    .object({
      kind: z.literal("tick"),
      hours: z.number().int().min(0).max(168),
    })
    .strict(),
  z.object({ kind: z.literal("retry"), ...commandId }).strict(),
  z.object({ kind: z.literal("read"), ...commandId }).strict(),
]);
export type Command = z.infer<typeof command>;
export function initialRoom(): Room {
  return {
    rev: 0,
    shift: 0,
    versions: [structuredClone(skeleton)],
    tickets: [],
    notices: [],
    audit: [],
  };
}
export function currentNode(s: Room, t: Ticket) {
  return pathFor(s.versions[t.version - 1], t.route)[t.index];
}
export function assignees(s: Room, t: Ticket): Person[] {
  if (t.state === "done") return [];
  if (t.state === "returned") return [t.author];
  const n = currentNode(s, t);
  return [n.owner, ...(n.second ? [n.second] : [])].filter(
    (x) => !t.signed.includes(x),
  );
}
export const hour = 3600000;
export const dueAt = (s: Room, t: Ticket) =>
  t.entered + currentNode(s, t).hours * hour;
function demand(condition: unknown, msg: string): asserts condition {
  if (!condition) throw Error(msg);
}
function send(
  s: Room,
  t: Ticket,
  tag: string,
  to: Person,
  body: string,
  at: number,
) {
  const key = [t.id, t.index, t.entered, tag, to].join("-");
  if (!s.notices.some((n) => n.key === key))
    s.notices.unshift({
      key,
      ticket: t.id,
      to,
      body,
      at,
      state: "sent",
      retries: 0,
    });
}
export function validateAnswers(d: Design, data: FormDataSet) {
  const fields = d.fields.filter(
    (f) => f.branch === "all" || f.branch === data.route,
  );
  for (const f of fields) {
    const val = data.answers[f.id]?.trim() ?? "";
    if (f.required) demand(val, "Cần điền " + f.label);
    if (val && f.type === "number")
      demand(
        Number.isFinite(Number(val)) && Number(val) >= 0,
        "Kiểm tra " + f.label,
      );
    if (val && f.type === "date")
      demand(
        z.iso.date().safeParse(val).success,
        "Kiểm tra ngày của " + f.label,
      );
  }
  demand(
    Object.keys(data.answers).every((k) => fields.some((f) => f.id === k)),
    "Có trường không thuộc nhánh này.",
  );
}
export function execute(
  prev: Room,
  raw: Command,
  who: Person,
  rev: number,
  now: number,
): Room {
  demand(prev.rev === rev, "Dữ liệu đã đổi. Tải lại trước khi tiếp tục.");
  const parsed = command.safeParse(raw);
  demand(
    parsed.success,
    "Điền đủ thông tin, số lượng và giá trị nguyên dương.",
  );
  const a = parsed.data,
    s = structuredClone(prev);
  const admin = who === "manager";
  s.rev++;
  const at = now + s.shift;
  function log(what: string, ref = "") {
    s.audit.unshift({ at: now + s.shift, user: who, what, ref });
  }
  const handoff = (t: Ticket) => {
    t.entered = at;
    t.signed = [];
    if (s.versions[t.version - 1].send && t.state !== "done")
      for (const p of assignees(s, t))
        send(
          s,
          t,
          "step" + s.rev,
          p,
          t.state === "returned"
            ? "Cần bổ sung hồ sơ"
            : currentNode(s, t).label,
          at,
        );
  };
  if (a.kind === "draft" || a.kind === "publish") {
    demand(admin, "Cần quyền quản lý.");
    if (a.kind === "draft") {
      s.draft = a.design;
      log("Lưu nháp · " + a.design.name);
    } else {
      const errors = inspect(a.design);
      demand(!errors.length, errors.join(" "));
      s.versions.push(a.design);
      delete s.draft;
      log("Áp dụng v" + s.versions.length + " · " + a.design.name);
    }
  } else if (a.kind === "create") {
    demand(who === "sale", "Kinh doanh lập phiếu.");
    demand(
      !s.tickets.some((t) => t.doc.toUpperCase() === a.data.doc.toUpperCase()),
      "Mã đơn đã có phiếu.",
    );
    validateAnswers(s.versions.at(-1)!, a.data);
    const t: Ticket = {
      ...a.data,
      id: "PX-" + String(s.tickets.length + 1).padStart(3, "0"),
      author: who,
      version: s.versions.length,
      index: 0,
      delivered: 0,
      signed: [],
      entered: at,
      state: "open",
    };
    s.tickets.unshift(t);
    handoff(t);
    log("Lập " + t.doc + " · " + lanes[t.route], t.id);
  } else if (a.kind === "tick") {
    demand(admin, "Chỉ quản lý thử thời gian.");
    s.shift += a.hours * hour;
    const time = now + s.shift;
    for (const t of s.tickets) {
      if (t.state !== "open") continue;
      const d = s.versions[t.version - 1],
        deadline = dueAt(s, t),
        n = currentNode(s, t);
      if (time >= deadline && d.escalate)
        send(s, t, "over", "manager", "Quá hạn · " + n.label, time);
      else if (d.warn && time < deadline && time >= deadline - d.lead * hour)
        for (const p of assignees(s, t))
          send(s, t, "near", p, "Sắp đến hạn · " + n.label, time);
    }
    if (a.hours) log("Tăng đồng hồ mẫu " + a.hours + " giờ");
    else if (s.notices.length === prev.notices.length) return prev;
    else log("Rà soát hạn xử lý");
  } else if (a.kind === "read" || a.kind === "retry") {
    const n = s.notices.find((x) => x.key === a.id);
    demand(n && (n.to === who || admin), "Không có thông báo.");
    if (a.kind === "retry") {
      demand(admin && n.state === "failed", "Chỉ thử lại thông báo lỗi.");
      n.state = "sent";
      n.retries++;
      log("Thử lại thông báo · " + n.body, n.ticket);
    } else {
      demand(
        n.state === "sent" && n.to === who,
        "Chỉ người nhận xác nhận thông báo.",
      );
      n.state = "read";
      log("Đã đọc · " + n.body, n.ticket);
    }
  } else {
    const t = s.tickets.find((t) => t.id === a.id);
    demand(
      t && assignees(s, t).includes(who),
      "Chưa đến lượt hoặc không có quyền.",
    );
    const n = currentNode(s, t);
    if (a.kind === "resume") {
      demand(
        t.state === "returned" && t.author === who,
        "Chỉ người lập bổ sung.",
      );
      t.state = "open";
      handoff(t);
      log("Bổ sung · " + a.note, t.id);
    } else {
      demand(t.state === "open", "Phiếu đang chờ bổ sung.");
      if (a.kind === "return") {
        demand(n.approval && t.author !== who, "Chỉ người duyệt được trả lại.");
        t.state = "returned";
        handoff(t);
        log("Trả lại · " + a.note, t.id);
      } else {
        demand(!n.approval || t.author !== who, "Không tự duyệt.");
        if (n.id === "deliver") {
          demand(
            a.qty && t.delivered + a.qty <= t.qty,
            "Số lượng vượt phần còn thiếu.",
          );
          t.delivered += a.qty;
          log("Giao " + a.qty + " · " + a.note, t.id);
          if (t.delivered < t.qty) return roomSchema.parse(s);
        } else {
          demand(!a.qty, "Chỉ nhập số lượng ở bước giao.");
          log(n.label + " · " + a.note, t.id);
        }
        t.signed.push(who);
        if (assignees(s, t).length === 0) {
          if (n.id === "review") {
            demand(
              t.delivered === t.qty && t.posted === undefined,
              "Chưa giao đủ hoặc đã ghi nhận.",
            );
            t.state = "done";
            t.posted = at;
            log("Hoàn tất mô phỏng", t.id);
          } else {
            t.index++;
            demand(currentNode(s, t), "Không có bước tiếp theo.");
            handoff(t);
          }
        }
      }
    }
  }
  return roomSchema.parse(s);
}
export function seedRoom(now: number): Room {
  let s = initialRoom();
  s = execute(
    s,
    {
      kind: "create",
      data: {
        doc: "DH-052",
        title: "Vách ngăn phòng họp",
        route: "stock",
        qty: 4,
        amount: 48000000,
        answers: { quote: "BG-002" },
      },
    },
    "sale",
    0,
    now,
  );
  s = execute(
    s,
    { kind: "advance", id: "PX-001", note: "Kệ mẫu A" },
    "store",
    1,
    now,
  );
  s = execute(
    s,
    { kind: "advance", id: "PX-001", note: "Đề nghị mẫu 02" },
    "sale",
    2,
    now,
  );
  s.notices[0].state = "failed";
  return s;
}
export function forUser(s: Room, user: Person): Room {
  if (user === "manager") return s;
  const tickets = s.tickets.filter(
    (t) => t.author === user || assignees(s, t).includes(user),
  );
  const ids = new Set(tickets.map((t) => t.id));
  return {
    ...s,
    tickets,
    draft: undefined,
    audit: s.audit.filter((x) => ids.has(x.ref)),
    notices: s.notices.filter((n) => n.to === user && ids.has(n.ticket)),
  };
}
