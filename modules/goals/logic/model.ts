import { z } from "zod";
export const types = ["MBO", "KPI", "OKR", "BSC"] as const;
export const faces = [
  "Tài chính",
  "Khách hàng",
  "Quy trình",
  "Học tập phát triển",
];
export const colors = ["#10b981", "#06b6d4", "#2080e0", "#8055d8"];
export const strategies = [
  "Tăng trưởng",
  "Trải nghiệm khách hàng",
  "Năng lực vận hành",
];
export const orgs = [
  { id: "ct", name: "VinaKIN", parent: "" },
  { id: "kd", name: "Phòng Kinh doanh", parent: "ct" },
  { id: "vh", name: "Phòng Vận hành", parent: "ct" },
];
export const staff = [
  { id: "NV01", name: "Mai Anh", job: "Giám đốc", org: "ct" },
  { id: "NV02", name: "Khánh Linh", job: "Trưởng phòng", org: "kd" },
  { id: "NV03", name: "Minh Quân", job: "Phụ trách dự án", org: "kd" },
  { id: "NV04", name: "Gia Hân", job: "Quản lý vận hành", org: "vh" },
  { id: "NV05", name: "Bảo Nam", job: "Chuyên viên kỹ thuật", org: "vh" },
  { id: "NV06", name: "Thảo Vy", job: "Chuyên viên tư vấn", org: "kd" },
];
export const who = (id: string) =>
  staff.find((p) => p.id === id)?.name ||
  orgs.find((p) => p.id === id)?.name ||
  "—";
export const initialUnits = ["Giờ", "Lần", "Ngày", "Người", "Phần trăm", "VNĐ"];
export const measures = [
  "Không đo",
  "Tối thiểu",
  "Tối đa",
  "Trong khoảng",
] as const;
export const periods = ["Tuần", "Tháng", "Quý", "Năm", "Tùy chọn"] as const;
export const methods = [
  "Tự nhập",
  "Tổng kết quả mục tiêu con",
  "Trung bình cộng kết quả mục tiêu con",
  "Tổng kết quả mục tiêu liên kết",
  "Trung bình cộng kết quả mục tiêu liên kết",
  "Tính theo trường tùy chỉnh",
] as const;
export const columns = [
  "Mã",
  "Tên mục tiêu/chỉ tiêu",
  "Kỳ thực hiện",
  "Đối tượng thực hiện",
  "Người tạo",
  "Loại mục tiêu",
  "Viễn cảnh",
  "Kiểu giá trị",
  "Mục tiêu cần đạt",
  "Kết quả thực hiện",
  "Đơn vị tính",
  "Trọng số",
  "Tỷ lệ hoàn thành",
  "Trạng thái",
  "Đồng bộ dữ liệu",
  "Ngày tạo",
];
export const cards = [
  "Mã mục tiêu",
  "Tên mục tiêu",
  "ĐVT + Cách đo + Kết quả",
  "Mục tiêu con",
  "Đối tượng thực hiện",
];
export const statuses = ["Đang thực hiện", "Đã hoàn thành", "Chưa bắt đầu"];
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .trim();
export const uid = () => crypto.randomUUID();
export const nf = (x: number | null) =>
  x === null ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
export const date = (s: string) =>
  s.slice(0, 10).split("-").reverse().join("/");
export function iso(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
}
export const today = () =>
  new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export const year = () => Number(today().slice(0, 4));
export const isDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
export type Period = (typeof periods)[number];
export function range(type: Period, y: number, m = 0, n = 1) {
  let start = iso(y, 0, 1),
    end = iso(y, 11, 31);
  if (type === "Tuần") {
    const last = Number(iso(y, m + 1, 0).slice(-2));
    if (n < 1 || n > 5 || 7 * (n - 1) >= last)
      throw Error("Tuần không tồn tại");
    start = iso(y, m, 1 + (n - 1) * 7);
    end = iso(y, m, Math.min(7 * n, last));
  } else if (type === "Tháng") {
    start = iso(y, m, 1);
    end = iso(y, m + 1, 0);
  } else if (type === "Quý") {
    const q = 3 * Math.floor(m / 3);
    start = iso(y, q, 1);
    end = iso(y, q + 3, 0);
  }
  return { period: type, start, end };
}
export function periodName(g: Pick<Goal, "start" | "end" | "period">) {
  const y = g.start.slice(0, 4),
    m = g.start.slice(5, 7);
  if (!g.start) return "Chọn kỳ thực hiện";
  return g.period === "Năm"
    ? "Năm " + y
    : g.period === "Quý"
      ? "Quý " + Math.ceil(+m / 3) + "/" + y
      : g.period === "Tháng"
        ? "Tháng " + m + "/" + y
        : (g.period === "Tuần"
            ? "Tuần " + Math.ceil(+g.start.slice(8) / 7) + " · "
            : "") +
          date(g.start) +
          " – " +
          date(g.end);
}
const id = z
  .string()
  .max(90)
  .regex(/^[A-Za-z0-9-]*$/);
const num = z.number().finite().min(0).max(1e15).nullable();
export const fileInfo = z.object({
  id: id.min(1),
  name: z.string().min(1).max(220),
  size: z
    .number()
    .int()
    .positive()
    .max(25 * 1024 * 1024),
});
export const validFile = (name: string) =>
  /\.(pdf|xlsx?|docx?|pptx?|png|jpe?g|txt|csv)$/i.test(name);
const spec = z.strictObject({
  id: id.min(1),
  code: z.string().trim().max(60),
  name: z.string().trim().max(240),
  type: z.enum([...types, "KR"]),
  metric: z.boolean(),
  face: z.number().int().min(0).max(3),
  strategy: z.string().max(80),
  measure: z.enum(measures),
  min: num,
  max: num,
  unit: z.string().max(60),
  period: z.enum(periods),
  start: z.string().max(10),
  end: z.string().max(10),
  owner: id,
  rep: id,
  weight: num,
  method: z.enum(methods),
  links: z.array(id).max(500),
  supports: z.array(id).max(500),
  parent: id,
  description: z.string().max(5000),
  files: z.array(fileInfo).max(20),
  actual: num,
  creator: id,
  created: z.string().max(40),
});
export type Goal = z.infer<typeof spec>;
export type Kind = Goal["type"];
export const layoutSchema = z.array(
  z.object({ i: z.number().int(), on: z.boolean() }),
);
export type Layout = z.infer<typeof layoutSchema>;
export function layout(card = false): Layout {
  return (card ? cards : columns).map((_, i) => ({
    i,
    on: !(card ? [0, 3] : [4, 5, 6, 7, 14, 15]).includes(i),
  }));
}
export const prefs = () => ({
  cols: layout(),
  card: layout(true),
  read: [] as string[],
  language: "vi",
});
export const command = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("save"),
    goals: z.array(spec).min(1).max(400),
  }),
  z.strictObject({ op: z.literal("remove"), ids: z.array(id).min(1) }),
  z.strictObject({
    op: z.literal("units"),
    items: z.array(z.string().trim().min(1).max(60)).max(100),
  }),
  z.strictObject({
    op: z.literal("display"),
    card: z.boolean(),
    layout: layoutSchema,
    lock: z.boolean(),
  }),
  z.strictObject({ op: z.literal("read"), ids: z.array(id) }),
  z.strictObject({ op: z.literal("language"), value: z.enum(["vi", "en"]) }),
]);
export type Action = z.infer<typeof command>;
export type State = {
  version: number;
  goals: Goal[];
  units: string[];
  preferences: Record<string, ReturnType<typeof prefs>>;
  locked: Layout | null;
  notices: { id: string; kind: string; text: string; time: string }[];
};
export type Snapshot = Omit<State, "preferences"> & {
  pref: ReturnType<typeof prefs>;
  user: string;
};
export const project = (s: State, user: string): Snapshot => ({
  version: s.version,
  goals: s.goals,
  units: s.units,
  locked: s.locked,
  notices: s.notices,
  pref: s.preferences[user] ?? prefs(),
  user,
});
export function blank(
  type: Kind = "MBO",
  owner = "",
  creator = "NV01",
  metric = false,
): Goal {
  return {
    id: uid(),
    name: "",
    type,
    metric,
    code: "",
    face: 0,
    strategy: "",
    measure: type === "BSC" || type === "OKR" ? "Không đo" : "Tối thiểu",
    min: null,
    max: null,
    unit: "",
    start: "",
    end: "",
    period: "Năm",
    owner,
    rep: "",
    weight: null,
    method: methods[0],
    links: [],
    supports: [],
    parent: "",
    description: "",
    files: [],
    actual: null,
    creator,
    created: today(),
  };
}
export function target(g: Goal) {
  return g.measure === "Không đo"
    ? "—"
    : g.measure === "Trong khoảng"
      ? nf(g.min) + " – " + nf(g.max)
      : nf(g.measure === "Tối đa" ? g.max : g.min);
}
export function score(g: Goal, value: number | null) {
  if (value === null || g.measure === "Không đo") return null;
  if (g.measure === "Tối thiểu") return g.min ? (value / g.min) * 100 : null;
  if (g.max === null || g.max === 0) return null;
  return value <= g.max &&
    (g.measure !== "Trong khoảng" || value >= (g.min ?? 0))
    ? 100
    : 0;
}
export function weighted(
  values: { progress: number | null; weight: number | null }[],
) {
  const list = values.filter((x) => x.progress !== null);
  if (!list.length) return null;
  const total = list.reduce((s, r) => s + (r.weight ?? 0), 0);
  return (
    list.reduce(
      (s, r) => s + (r.progress ?? 0) * (total ? (r.weight ?? 0) : 1),
      0,
    ) / (total || list.length)
  );
}
export type Result = {
  value: number | null;
  progress: number | null;
  status: string;
};
export function calculate(goals: Goal[]) {
  const by = new Map(goals.map((g) => [g.id, g])),
    visiting = new Set<string>(),
    done = new Map<string, Result>();
  function visit(g: Goal): Result {
    const cached = done.get(g.id);
    if (cached) return cached;
    if (visiting.has(g.id))
      throw Error(
        "Liên kết tạo vòng lặp. Hãy chọn lại mục tiêu cha hoặc chỉ tiêu liên kết.",
      );
    visiting.add(g.id);
    const direct = goals.filter((x) => x.parent === g.id);
    const children = direct.map((c) => ({ ...visit(c), weight: c.weight }));
    const linked = g.links.map((k) => {
      const item = by.get(k);
      if (!item) throw Error("Không tìm thấy mục tiêu liên kết.");
      return visit(item);
    });
    const m = methods.indexOf(g.method);
    let value = g.actual;
    if (m === 5) value = null;
    else if (m) {
      const vals = (m <= 2 ? children : linked).flatMap((v) =>
        v.value === null ? [] : [v.value],
      );
      value = vals.length
        ? vals.reduce((a, b) => a + b, 0) / (m % 2 ? 1 : vals.length)
        : null;
    }
    const members = children.length
      ? children
      : linked.map((v) => ({ ...v, weight: null }));
    const progress =
      g.measure === "Không đo" ? weighted(members) : score(g, value);
    const r = {
      value: g.measure === "Không đo" ? null : value,
      progress,
      status: statuses[(progress ?? 0) >= 100 ? 1 : g.start > today() ? 2 : 0],
    };
    visiting.delete(g.id);
    done.set(g.id, r);
    return r;
  }
  goals.forEach(visit);
  return done;
}
export function validate(g: Goal, all: Goal[], units: string[]) {
  const e: Record<string, string> = {};
  if (!g.name.trim()) e.name = "Vui lòng nhập tên.";
  if (
    !g.code.trim() ||
    all.some((x) => x.id !== g.id && fold(x.code) === fold(g.code))
  )
    e.code = "Mã đã tồn tại hoặc chưa được tạo.";
  if (!isDate(g.start) || !isDate(g.end)) e.period = "Chưa chọn kỳ thực hiện";
  else if (g.end < g.start)
    e.period = "Ngày kết thúc không được trước ngày bắt đầu.";
  else if (g.period !== "Tùy chọn") {
    const r = range(
      g.period,
      +g.start.slice(0, 4),
      +g.start.slice(5, 7) - 1,
      Math.ceil(+g.start.slice(-2) / 7),
    );
    if (g.start !== r.start || g.end !== r.end)
      e.period = "Kỳ thực hiện không hợp lệ.";
  }
  if (![...orgs, ...staff].some((x) => x.id === g.owner))
    e.owner = "Hãy chọn đối tượng thực hiện.";
  if (
    g.rep &&
    (!orgs.some((x) => x.id === g.owner) || !staff.some((x) => x.id === g.rep))
  )
    e.rep = "Đại diện không hợp lệ.";
  if (g.weight !== null && (g.weight < 0 || g.weight > 100))
    e.weight = "Trọng số phải từ 0 đến 100.";
  if (g.measure !== "Không đo") {
    if (g.measure !== "Tối đa" && (g.min === null || g.min < 0))
      e.min = "Nhập mức mục tiêu không âm.";
    if (
      ["Tối đa", "Trong khoảng"].includes(g.measure) &&
      (g.max === null ||
        g.max < 0 ||
        (g.measure === "Trong khoảng" && g.max < (g.min ?? 0)))
    )
      e.max = "Nhập mức tối đa hợp lệ.";
  }
  if (g.unit && !units.includes(g.unit)) e.unit = "Đơn vị tính không tồn tại.";
  const p = all.find((x) => x.id === g.parent);
  if (g.parent && (!p || p.metric)) e.parent = "Mục tiêu cha không hợp lệ.";
  if (
    g.metric &&
    (!p ||
      !(p.type === "OKR"
        ? g.type === "KR"
        : ["BSC", "KPI"].includes(p.type) && g.type === "KPI"))
  )
    e.parent = "Loại chỉ tiêu không khớp với mục tiêu cha.";
  if (g.type === "KR" && !g.metric) e.type = "KR cần gắn với OKR.";
  if (g.type === "OKR" && (g.measure !== "Không đo" || g.weight !== null))
    e.type = "OKR được đo qua kết quả then chốt.";
  if (g.strategy && !strategies.includes(g.strategy))
    e.strategy = "Chiến lược không hợp lệ.";
  if (
    g.supports.some(
      (k) => k === g.id || !all.some((x) => x.id === k && !x.metric),
    ) ||
    (g.type !== "BSC" && g.supports.length)
  )
    e.supports = "Mục tiêu bổ trợ không hợp lệ.";
  if (
    g.links.some(
      (k) =>
        k === g.id ||
        !all.some(
          (x) =>
            x.id === k &&
            x.metric === g.metric &&
            (!g.metric || x.type === g.type),
        ),
    )
  )
    e.links = "Liên kết không hợp lệ.";
  if (
    methods.indexOf(g.method) > 2 &&
    methods.indexOf(g.method) < 5 &&
    !g.links.length
  )
    e.links = "Hãy chọn ít nhất một liên kết.";
  if (g.metric && [1, 2].includes(methods.indexOf(g.method)))
    e.method = "Chỉ tiêu không lấy kết quả của mục tiêu con.";
  if (g.files.some((f) => f.size > 25 * 1024 * 1024 || !validFile(f.name)))
    e.files = "Tệp không hợp lệ hoặc vượt quá 25 MB.";
  return e;
}
export function reduce(s: State, action: Action, user: string): State {
  const a = command.safeParse(action);
  if (!a.success)
    throw Error("Dữ liệu không hợp lệ. Kiểm tra lại định dạng và giới hạn.");
  if (!staff.some((x) => x.id === user)) throw Error("Bạn không có quyền.");
  const next = structuredClone(s);
  const c = a.data;
  const pref = (next.preferences[user] ??= prefs());
  if (c.op === "save") {
    const map = new Map(next.goals.map((g) => [g.id, g]));
    for (const item of c.goals) {
      const prior = map.get(item.id);
      if (prior?.metric !== undefined && prior.metric !== item.metric)
        throw Error("Không thể đổi cấp chỉ tiêu.");
      map.set(item.id, {
        ...item,
        created: prior?.created ?? today(),
        creator: prior?.creator ?? user,
        actual: prior?.actual ?? null,
      });
    }
    next.goals = Array.from(map.values());
  } else if (c.op === "remove") {
    const ids = new Set(c.ids);
    for (const g of next.goals)
      if (ids.has(g.parent) && g.metric) ids.add(g.id);
    if (next.goals.some((g) => !ids.has(g.id) && ids.has(g.parent)))
      throw Error("Còn mục tiêu con. Hãy chuyển hoặc chọn cả mục tiêu con.");
    if (
      next.goals.some((g) => !ids.has(g.id) && g.links.some((k) => ids.has(k)))
    )
      throw Error("Còn công thức liên kết đến mục tiêu này.");
    next.goals = next.goals
      .filter((g) => !ids.has(g.id))
      .map((g) => ({ ...g, supports: g.supports.filter((k) => !ids.has(k)) }));
  } else if (c.op === "units") {
    if (
      initialUnits.some((x) => !c.items.includes(x)) ||
      new Set(c.items.map(fold)).size !== c.items.length
    )
      throw Error("Kiểm tra đơn vị mặc định hoặc trùng tên.");
    next.units = c.items;
  } else if (c.op === "read") {
    pref.read = Array.from(new Set([...pref.read, ...c.ids]));
  } else if (c.op === "language") {
    pref.language = c.value;
  } else {
    const n = c.card ? cards.length : columns.length;
    if (
      c.layout.length !== n ||
      c.layout.some((x) => x.i < 0 || x.i >= n) ||
      new Set(c.layout.map((x) => x.i)).size !== n ||
      !c.layout.find((x) => x.i === 1)?.on
    )
      throw Error("Phải giữ cột tên.");
    if (c.card) {
      if (user !== "NV01" && (next.locked || c.lock))
        throw Error("Chỉ quản trị viên có thể khóa hoặc mở khóa.");
      pref.card = c.layout;
      if (user === "NV01") next.locked = c.lock ? c.layout : null;
    } else pref.cols = c.layout;
  }
  for (const g of next.goals) {
    const error = Object.values(validate(g, next.goals, next.units))[0];
    if (error) throw Error(g.name + " · " + error);
  }
  calculate(next.goals);
  if (c.op === "save" || c.op === "remove")
    next.notices.unshift({
      id: uid(),
      time: new Date().toISOString(),
      kind: "Hoạt động",
      text:
        who(user) +
        (c.op === "save"
          ? " đã lưu " + c.goals[0].name
          : " đã xóa " + c.ids.length + " mục tiêu"),
    });
  next.version++;
  return next;
}
