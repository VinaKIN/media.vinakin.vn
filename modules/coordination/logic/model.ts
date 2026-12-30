import {
  allocate,
  demoPeriod,
  salesSample,
  checkGraph,
  criteria,
  evaluateRule,
  first,
  journalSchema,
  meta,
  pace,
  periodOf,
  periodSchema,
  proposalSchema,
  ruleOf,
  type Period,
  type Rule,
  type Proposal,
} from "./performance";
import { z } from "zod";
export const people = [
  { name: "Minh Anh", role: "Quản lý", team: "Vận hành" },
  { name: "Thu Hà", role: "Nhân viên", team: "Vận hành" },
  { name: "Quốc Bảo", role: "Giám đốc", team: "Công ty" },
  { name: "Tuấn Lâm", role: "Nhân viên", team: "Vận hành" },
  { name: "Hải Nam", role: "Nhân viên", team: "Kinh doanh" },
  { name: "Lan Chi", role: "Nhân sự", team: "Nhân sự" },
  { name: "Thanh Mai", role: "Kế toán", team: "Kế toán" },
  { name: "Hữu Đạt", role: "Nhân viên", team: "Kỹ thuật" },
  { name: "Bảo Trân", role: "Nhân viên", team: "Marketing" },
  { name: "Kim Ngân", role: "Giám đốc", team: "Công ty" },
];
export const today = 28;
export const faces = [
  "Tài chính",
  "Khách hàng",
  "Quy trình",
  "Học tập & phát triển",
];
export const stages = [
  "Tiếp nhận",
  "Phê duyệt",
  "Thi công",
  "Nghiệm thu",
  "Hoàn thành",
];
const num = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  positive = num.min(1),
  person = num.max(people.length - 1);
const title = z.string().trim().min(1).max(150),
  note = z.string().trim().max(500);
const goal = z.strictObject({
  ...meta,
  id: title,
  title,
  owner: person,
  unit: title,
  base: num,
  target: positive,
  weight: positive.max(100),
  face: num.max(3),
  parent: z.string().max(64),
  type: z.enum(["KPI", "OKR", "MBO", "BSC"]),
  past: z.array(num).length(2),
  trend: z.array(num).length(3),
  milestone: num,
  kr: z.array(title),
  checked: z.array(title),
  review: note,
  locked: z.boolean(),
});
const job = z.strictObject({
  id: title,
  title,
  owner: person,
  by: person,
  start: positive.max(31),
  due: positive.max(31),
  step: num.max(4),
  goal: z.string().max(64),
  round: positive,
  extra: z.string().max(64),
  flow: title,
  checks: z.array(title),
  done: z.array(title),
  watch: z.array(person),
  priority: z.boolean(),
  details: note,
  project: title,
  route: z.array(num.max(4)).min(2),
  amount: positive,
});
const record = z.strictObject({
  at: title,
  user: person,
  id: title,
  text: title,
  reason: note,
});
const credit = z.strictObject({
  job: title,
  goal: title,
  qty: positive,
  at: title,
  user: person,
});
const flow = z.strictObject({
  name: title,
  route: z.array(num.max(3)).min(2).max(4),
  fast: z.boolean(),
  sla: positive.max(31),
});
const formula = z.strictObject({
  goal: title,
  threshold: positive.max(200),
  weight: positive.max(100),
  target: positive,
  at: title,
  user: person,
  reason: note,
});
export const schema = z.strictObject({
  version: num,
  goals: z.array(goal),
  periods: z.array(periodSchema).min(1).default([first]),
  proposals: z.array(proposalSchema).default([]),
  undo: journalSchema.optional(),
  freezes: z
    .array(
      z.strictObject({
        cycle: title,
        at: title,
        user: person,
        reason: note,
        rows: z.array(
          z.strictObject({ id: title, score: num, value: num, rule: criteria }),
        ),
      }),
    )
    .default([]),
  access: z
    .array(z.enum(["Nhân sự", "Kế toán"]))
    .default(["Nhân sự", "Kế toán"]),
  corrections: z
    .array(
      z.strictObject({
        goal: title,
        at: title,
        by: person,
        delta: z.number().int(),
        reason: note,
        approved: person.optional(),
      }),
    )
    .default([]),
  jobs: z.array(job),
  log: z.array(record),
  credits: z.array(credit),
  flows: z.array(flow),
  rules: z.array(formula),
  auto: z.boolean(),
  extra: z.boolean(),
  capacity: positive.max(40),
  alert: num.max(10),
  connect: z.boolean(),
});
export type Model = z.infer<typeof schema>;
export type Goal = z.infer<typeof goal>;
export type Job = z.infer<typeof job>;
export type Route = z.infer<typeof flow>;
export const key = "vk.goal.workflow.review.3012.v1";
export const directorRole = (user: number) => people[user]?.role === "Giám đốc";
export const manager = (actor: number) => actor === 0 || directorRole(actor);
export function canSee(actor: number, owner: number) {
  return (
    directorRole(actor) ||
    owner === actor ||
    (actor === 0 && people[owner].team === people[0].team)
  );
}
export const assigned = (m: Model, a: number) =>
  m.jobs.filter((j) => canSee(a, j.owner) || j.by === a || j.watch.includes(a));
export const auditor = (m: Model, user: number) =>
  m.access.some((role) => role === people[user]?.role);
export const viewable = (m: Model, user: number, g: Goal) =>
  canSee(user, g.owner) || auditor(m, user);
export function actual(m: Model, g: Goal): number {
  if (g.split)
    return m.goals
      .filter((x) => x.parent === g.id)
      .reduce((n, x) => n + actual(m, x), 0);
  return (
    g.base +
    m.credits.filter((c) => c.goal === g.id).reduce((n, c) => n + c.qty, 0)
  );
}
export const percent = (n: number, d: number) =>
  d ? Math.round((n * 100) / d) : 0;
export const measured = (m: Model, g: Goal): boolean =>
  g.split
    ? m.goals.some((ch) => ch.parent === g.id && measured(m, ch))
    : g.measured || g.base > 0 || m.credits.some((c) => c.goal === g.id);
export const score = (m: Model, g: Goal) =>
  measured(m, g) ? evaluateRule(g, actual(m, g), g.milestone) : 0;
export const threshold = (m: Model, g: Goal) =>
  m.rules.find((f) => f.goal === g.id)?.threshold ?? 100;
export const behind = (m: Model, g: Goal) =>
  !measured(m, g) ||
  (g.mode === "Nghịch"
    ? actual(m, g) * 100 > g.target * threshold(m, g)
    : actual(m, g) * 100 < g.milestone * threshold(m, g));
export const waitingOn = (m: Model, g: Goal) =>
  m.goals.filter((x) => g.requires.includes(x.id) && score(m, x) < 100);
export const eligibleLink = (g: Goal) =>
  g.unit !== "đ" &&
  !g.locked &&
  !g.split &&
  g.cycle === first.id &&
  g.mode !== "Nghịch";
export const late = (j: Job) => j.step !== 4 && j.due < today;
export const next = (j: Job) => j.route[j.route.indexOf(j.step) + 1];
export const previous = (j: Job) => j.route[j.route.indexOf(j.step) - 1];
export const needsApproval = (j: Job) => j.step === 1 || next(j) === 4;
export function weighted(m: Model, gs: Goal[]) {
  const leaves = gs.filter((g) => !m.goals.some((x) => x.parent === g.id));
  return leaves.length
    ? Math.round(
        leaves.reduce((n, g) => n + score(m, g) * g.weight, 0) /
          leaves.reduce((n, g) => n + g.weight, 0),
      )
    : 0;
}
export function projected(m: Model, g: Goal) {
  return Math.round(actual(m, g) / pace(periodOf(m, g.cycle)));
}
export function pay(amount: number, progress: number) {
  return Math.round((amount * progress) / 100);
}
export function makeGoal(
  id: string,
  name: string,
  owner: number,
  unit: string,
  target: number,
): Goal {
  return {
    cycle: first.id,
    lineage: id,
    axis: "Cá nhân",
    scope: "",
    partners: [],
    requires: [],
    split: false,
    self: "",
    mode: "Thuận",
    expression: "",
    source: "",
    measured: false,
    id,
    title: name,
    owner,
    unit,
    target,
    weight: 25,
    base: 0,
    face: 2,
    parent: "",
    type: "KPI",
    past: [0, 0],
    trend: [0, 0, 0],
    milestone: Math.round((target * today) / 31),
    kr: [],
    checked: [],
    review: "",
    locked: false,
  };
}
export function makeJob(
  id: string,
  name: string,
  owner: number,
  actor: number,
  flow: Route,
  urgent: boolean,
): Job {
  const route = flow.route
    .filter((s) => !(urgent && flow.fast && s === 2))
    .concat(4);
  return {
    id,
    title: name,
    owner,
    by: actor,
    start: today,
    due: Math.min(31, today + flow.sla),
    step: route[0],
    route,
    goal: "",
    amount: 1,
    round: 1,
    extra: "",
    flow: flow.name,
    checks: [],
    done: [],
    watch: [],
    priority: urgent,
    details: "",
    project: id,
  };
}
export function seed(): Model {
  const flows: Route[] = [
    { name: "Triển khai công trình", route: [0, 1, 2, 3], fast: false, sla: 3 },
    { name: "Duyệt báo giá", route: [0, 1, 3], fast: false, sla: 2 },
    { name: "Bảo hành", route: [0, 2, 3], fast: true, sla: 2 },
  ];
  const goals: Goal[] = [
    {
      ...makeGoal("MT01", "Bàn giao công trình", 1, "công trình", 24),
      base: 18,
      milestone: 22,
      trend: [4, 9, 14],
      past: [19, 21],
      weight: 40,
      face: 1,
      kr: ["Đủ biên bản bàn giao", "Xác nhận của khách hàng"],
      checked: ["Đủ biên bản bàn giao"],
    },
    {
      ...makeGoal("MT02", "Nghiệm thu lắp đặt", 3, "hồ sơ", 22),
      base: 20,
      milestone: 20,
      trend: [6, 10, 16],
      past: [17, 20],
      weight: 30,
      type: "OKR",
      kr: ["Đối soát hồ sơ", "Kiểm tra tại công trình"],
    },
    {
      ...makeGoal("MT03", "Duyệt báo giá", 0, "báo giá", 20),
      base: 19,
      milestone: 18,
      trend: [5, 9, 15],
      past: [16, 18],
      weight: 20,
      type: "MBO",
    },
    {
      ...makeGoal("MT04", "Huấn luyện kỹ thuật", 0, "buổi", 10),
      base: 8,
      milestone: 9,
      trend: [2, 4, 7],
      past: [6, 7],
      weight: 10,
      face: 3,
      type: "BSC",
    },
    {
      ...makeGoal("MT05", "Doanh số ký mới", 4, "đ", 10000000000),
      axis: "Showroom",
      scope: "Hà Nội",
      source: "CRM · Hợp đồng ký mới",
      base: 8400000000,
      milestone: 9000000000,
      trend: [2100000000, 3900000000, 6600000000],
      past: [7400000000, 8100000000],
      weight: 100,
      face: 0,
    },
  ];
  const entries: [
    string,
    string,
    number,
    number,
    number,
    string,
    number,
    string,
  ][] = [
    [
      "CT-028",
      "Duyệt bản vẽ hoàn công",
      1,
      1,
      26,
      "MT01",
      0,
      "Đối chiếu kích thước cửa với bản đo đã sửa.",
    ],
    [
      "CT-041",
      "Xác nhận vật liệu",
      3,
      1,
      27,
      "MT02",
      0,
      "Chờ khách xác nhận mã màu.",
    ],
    [
      "CT-036",
      "Kiểm tra phụ kiện",
      1,
      2,
      28,
      "MT01",
      0,
      "Kiểm tra phụ kiện theo phiếu xuất.",
    ],
    [
      "CT-052",
      "Nhận hồ sơ khảo sát",
      0,
      0,
      28,
      "MT02",
      0,
      "Bổ sung ảnh mặt bằng.",
    ],
    [
      "CT-061",
      "Xác nhận khối lượng",
      3,
      1,
      29,
      "MT02",
      0,
      "Đối chiếu phụ lục hợp đồng.",
    ],
    [
      "CT-073",
      "Ký biên bản bàn giao",
      1,
      3,
      30,
      "MT01",
      0,
      "Đã đủ hồ sơ, chờ quản lý nghiệm thu.",
    ],
    [
      "BG-008",
      "Chốt báo giá cửa kính",
      0,
      1,
      31,
      "MT03",
      1,
      "Kiểm tra hiệu lực báo giá.",
    ],
    [
      "BH-012",
      "Kiểm tra sau lắp đặt",
      3,
      2,
      30,
      "MT02",
      2,
      "Kiểm tra ray trượt.",
    ],
    ["CT-099", "Theo dõi hợp đồng mới", 4, 0, 31, "", 0, "Chờ hồ sơ hợp đồng."],
  ];
  const jobs = entries.map(
    ([id, name, owner, step, due, link, idx, details], i) => {
      const j = makeJob(id, name, owner, owner, flows[idx], i < 2);
      return {
        ...j,
        step,
        due,
        goal: link,
        start: due - 4,
        details,
        round: i === 0 ? 2 : 1,
        checks: ["Đối chiếu hồ sơ", "Đủ minh chứng"],
        done:
          step === 3
            ? ["Đối chiếu hồ sơ", "Đủ minh chứng"]
            : ["Đối chiếu hồ sơ"],
        watch: [owner],
      };
    },
  );
  return schema.parse({
    version: 0,
    jobs,
    goals,
    flows,
    rules: [],
    credits: [],
    log: jobs.map((j) => ({
      at: "2026-12-" + j.start + "T09:00:00+07:00",
      user: j.by,
      id: j.id,
      text: j.round === 2 ? "Trả lại · lần 2" : "Tiếp nhận",
      reason: j.details,
    })),
    auto: true,
    extra: true,
    capacity: 3,
    alert: 1,
    connect: true,
  });
}
export type Entry =
  { kind: "newGoal"; value: Goal } | { kind: "newJob"; value: Job };
export type Action =
  | { kind: "example" }
  | { kind: "period"; value: Period; copy: string }
  | { kind: "advance"; id: string; date: string }
  | { kind: "freeze"; id: string; reason: string }
  | { kind: "correct"; id: string; reason: string; delta: number }
  | { kind: "validateCorrection"; index: number }
  | { kind: "access"; value: Model["access"] }
  | {
      kind: "proposal";
      id: string;
      rule: Rule;
      reason: string;
      date: string;
      draft: boolean;
    }
  | { kind: "sign"; id: string; approve: boolean; reason: string }
  | {
      kind: "scope";
      id: string;
      axis: Goal["axis"];
      scope: string;
      partners: string[];
      requires: string[];
    }
  | {
      kind: "allocate";
      id: string;
      rows: {
        owner: number;
        ratio: number;
        axis: Goal["axis"];
        scope: string;
      }[];
    }
  | { kind: "comment" | "self"; id: string; reason: string }
  | { kind: "sheet"; rows: { id: string; value: number; reason: string }[] }
  | { kind: "undo" }
  | {
      kind: "remedy";
      id: string;
      title: string;
      reason: string;
      owner: number;
      due: number;
    }
  | { kind: "krAdd"; id: string; value: string }
  | { kind: "bulk"; rows: Entry[] }
  | { kind: "export"; count: number; goal: boolean }
  | { kind: "newGoal"; value: Goal }
  | { kind: "newJob"; value: Job }
  | { kind: "checkin"; id: string; value: number; reason: string }
  | { kind: "review"; id: string; reason: string; lock: boolean }
  | {
      kind: "rule";
      id: string;
      target: number;
      weight: number;
      threshold: number;
      reason: string;
    }
  | { kind: "link"; id: string; parent: string }
  | { kind: "kr"; id: string; value: string }
  | { kind: "step"; id: string; to: number; reason: string }
  | { kind: "assign"; id: string; owner: number }
  | { kind: "check" | "follow" | "bind"; id: string; value: string }
  | { kind: "flow"; value: Route }
  | {
      kind: "settings";
      capacity: number;
      alert: number;
      auto: boolean;
      extra: boolean;
      connect: boolean;
    };
export function toggle<T>(arr: T[], v: T) {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}
export function execute(
  input: Model,
  user: number,
  action: Action,
  at: string,
  version: number,
): Model {
  if (version !== input.version)
    throw Error("Dữ liệu đã thay đổi. Hãy tải lại để đối chiếu.");
  const m = structuredClone(input),
    a = action;
  function ensure(
    ok: unknown,
    msg = "Không đủ quyền thực hiện thao tác này.",
  ): asserts ok {
    if (!ok) throw Error(msg);
  }
  const managerHere = manager(user);
  const log = (id: string, text: string, reason = "") => {
    m.log.unshift({ id, text, reason, user, at });
  };
  function findGoal(id: string) {
    const g = m.goals.find((x) => x.id === id);
    ensure(
      g && canSee(user, g.owner) && !g.locked && !periodOf(m, g.cycle).locked,
      "Mục tiêu đã khóa hoặc ngoài phạm vi.",
    );
    return g;
  }
  function getJob(id: string) {
    const j = assigned(m, user).find((x) => x.id === id);
    ensure(j && j.step !== 4, "Phiếu đã đóng hoặc ngoài phạm vi.");
    return j;
  }
  function apply(p: Proposal) {
    const g = findGoal(p.goal),
      r = p.after;
    ensure(
      (Object.keys(p.before) as (keyof Rule)[]).every(
        (k) => ruleOf(m, g)[k] === p.before[k],
      ),
      "Quy tắc gốc đã đổi, cần lập đề nghị khác.",
    );
    g.milestone = Math.round((g.milestone * r.target) / g.target);
    Object.assign(g, {
      mode: r.mode,
      expression: r.expression,
      target: r.target,
      weight: r.weight,
    });
    m.rules.unshift({
      goal: g.id,
      user,
      at,
      reason: p.reason,
      weight: r.weight,
      target: r.target,
      threshold: r.threshold,
    });
    p.state = "Áp dụng";
    log(g.id, "Áp dụng " + p.id, p.reason);
  }
  switch (a.kind) {
    case "bulk": {
      ensure(
        managerHere && a.rows.length > 0 && a.rows.length <= 100,
        "Chỉ nhập 1–100 dòng.",
      );
      let result = input;
      for (const row of a.rows)
        result = execute(result, user, row, at, result.version);
      return result;
    }
    case "export": {
      ensure(managerHere);
      log(a.goal ? "GOAL" : "FLOW", "Xuất bảng · " + a.count + " dòng");
      break;
    }
    case "newGoal": {
      const g = a.value;
      ensure(managerHere && canSee(user, g.owner));
      ensure(
        !m.goals.some(
          (x) =>
            x.id === g.id ||
            (x.cycle === g.cycle &&
              x.scope === g.scope &&
              x.title.toLowerCase() === g.title.toLowerCase() &&
              x.owner === g.owner),
        ),
        "Trùng mã hoặc tên mục tiêu.",
      );
      ensure(
        !g.parent && !g.locked && g.base === 0 && g.milestone <= g.target,
        "Kiểm tra lại mốc kế hoạch.",
      );
      ensure(
        m.periods.some((p) => p.id === g.cycle && !p.locked) &&
          !g.split &&
          !g.measured &&
          !g.requires.length &&
          !g.review &&
          !g.self,
        "Chọn kỳ đang mở và mục tiêu mới.",
      );
      ensure(
        g.mode === "Thuận" || g.mode === "Nghịch",
        "Gửi duyệt công thức từ chi tiết mục tiêu.",
      );
      m.goals.unshift(g);
      log(g.id, "Tạo mục tiêu");
      break;
    }
    case "newJob": {
      const j = a.value;
      ensure(canSee(user, j.owner) && j.by === user);
      const flow = m.flows.find((x) => x.name === j.flow);
      ensure(flow, "Quy trình không tồn tại.");
      ensure(
        !m.jobs.some((x) => x.id === j.id) &&
          j.step === 0 &&
          j.start <= j.due &&
          j.route.join() ===
            makeJob(
              j.id,
              j.title,
              j.owner,
              user,
              flow,
              j.priority,
            ).route.join(),
        "Kiểm tra lại mã, thời hạn hoặc các bước.",
      );
      if (j.goal) {
        ensure(m.connect, "Liên kết KPI đang tắt.");
        const g = findGoal(j.goal);
        ensure(
          g.owner === j.owner && eligibleLink(g),
          "Chọn chỉ tiêu phi tiền của người phụ trách.",
        );
      }
      if (j.extra) {
        const source = assigned(m, user).find((x) => x.id === j.extra);
        ensure(
          source &&
            m.extra &&
            source.project === j.project &&
            j.route.includes(1),
          "Việc phát sinh cần bước phê duyệt và cùng công trình.",
        );
      }
      ensure(
        !m.jobs.some(
          (x) =>
            x.title.toLowerCase() === j.title.toLowerCase() &&
            x.project === j.project,
        ),
        "Đã có công việc cùng tên trong công trình.",
      );
      m.jobs.unshift(j);
      log(
        j.id,
        j.extra ? "Phát sinh từ " + j.extra : "Tạo nhiệm vụ",
        j.details,
      );
      break;
    }
    case "sheet":
    case "checkin": {
      const rows = a.kind === "sheet" ? a.rows : [a];
      ensure(
        rows.length &&
          rows.length <= 100 &&
          new Set(rows.map((v) => v.id)).size === rows.length,
        "Chọn 1–100 chỉ tiêu khác nhau.",
      );
      const entries = rows.map((r) => {
        const g = findGoal(r.id);
        ensure(
          g.id !== "CTM-1",
          "Chỉ tiêu này lấy trực tiếp từ bộ chứng từ mẫu.",
        );
        ensure(
          !g.split &&
            r.reason.trim() &&
            r.value >= 0 &&
            (g.mode === "Nghịch" || r.value >= g.base),
          "Cần minh chứng và số hợp lệ. Mục tiêu đã phân bổ nhận dữ liệu từ cấp dưới.",
        );
        ensure(
          r.value !== g.base || (!g.measured && g.base === 0),
          "Kết quả chưa thay đổi.",
        );
        const old = { id: g.id, base: g.base, measured: g.measured };
        log(g.id, "Check-in · " + g.base + " → " + r.value, r.reason);
        g.base = r.value;
        g.measured = true;
        return old;
      });
      m.undo = { user, entries, version: m.version + 1 };
      break;
    }
    case "undo": {
      const prev = m.undo;
      ensure(
        prev && prev.version === m.version && prev.user === user,
        "Chỉ có thể hoàn tác lần cập nhật gần nhất của bạn.",
      );
      for (const item of prev.entries) {
        const g = findGoal(item.id);
        log(
          g.id,
          "Hoàn tác · " + g.base + " → " + item.base,
          "Khôi phục lần nhập trước",
        );
        g.base = item.base;
        g.measured = item.measured;
      }
      delete m.undo;
      break;
    }
    case "scope": {
      const g = findGoal(a.id);
      ensure(
        managerHere &&
          a.scope.trim() &&
          !g.split &&
          !m.goals.some((x) => x.split && x.id === g.parent),
        "Kiểm tra phạm vi và phần đã phân bổ.",
      );
      a.requires.forEach((id) =>
        ensure(
          m.goals.some((t) => t.id === id && canSee(user, t.owner)),
          "Ngoài phạm vi.",
        ),
      );
      g.axis = a.axis;
      g.scope = a.scope;
      g.partners = a.partners;
      g.requires = a.requires;
      checkGraph(m);
      log(
        g.id,
        "Phối hợp · " + g.axis,
        g.scope + " · " + g.requires.join(", "),
      );
      break;
    }
    case "allocate": {
      const g = findGoal(a.id);
      ensure(
        managerHere &&
          !measured(m, g) &&
          g.mode === "Thuận" &&
          !g.split &&
          !m.jobs.some((j) => j.goal === g.id) &&
          !m.goals.some((t) => t.parent === g.id) &&
          !m.proposals.some(
            (x) =>
              x.goal === g.id && ["Chờ duyệt", "Đã duyệt"].includes(x.state),
          ),
        "Chỉ chia chỉ tiêu thuận chưa có số liệu, liên kết, yêu cầu duyệt hoặc cấp dưới.",
      );
      const parts = allocate(
        g.target,
        a.rows.map((x) => x.ratio),
      );
      ensure(
        a.rows.length <= 20 &&
          new Set(a.rows.map((x) => x.axis + x.scope.trim().toLowerCase()))
            .size === parts.length &&
          a.rows.every(
            (x) =>
              x.axis === a.rows[0].axis &&
              x.scope.trim() &&
              canSee(user, x.owner),
          ),
        "Chọn một chiều phân bổ, mỗi đơn vị một lần.",
      );
      g.split = true;
      for (const [i, r] of a.rows.entries()) {
        const child = makeGoal(
          "PB-" + (m.version + 1) + "-" + (i + 1),
          g.title.slice(0, 95) + " · " + r.scope.slice(0, 45),
          r.owner,
          g.unit,
          parts[i],
        );
        m.goals.push({
          ...child,
          parent: g.id,
          cycle: g.cycle,
          weight: r.ratio,
          face: g.face,
          scope: r.scope,
          axis: r.axis,
          milestone: Math.round((g.milestone * parts[i]) / g.target),
        });
      }
      log(
        g.id,
        "Phân bổ " + a.rows.length + " phần",
        a.rows
          .map((r, i) => r.scope + " " + parts[i])
          .join(" · ")
          .slice(0, 500),
      );
      break;
    }
    case "access": {
      ensure(directorRole(user));
      m.access = a.value;
      log("SET", "Đổi vai trò đọc báo cáo", a.value.join(", "));
      break;
    }
    case "example": {
      ensure(
        directorRole(user) && !m.periods.some((p) => p.id === demoPeriod),
        "Kỳ minh họa đã tồn tại hoặc chưa đủ quyền.",
      );
      const example: Period = {
        ...first,
        id: demoPeriod,
        kind: "Quý",
        name: "Quý IV · Công ty mẫu",
        start: "2026-10-01",
      };
      m.periods.push(example);
      const specs: [
        string,
        number,
        Goal["axis"],
        string,
        string,
        number,
        number,
        number,
        string,
      ][] = [
        [
          "Doanh số giao đủ, đã duyệt",
          4,
          "Công ty",
          "VinaKIN",
          "đ",
          1600000000,
          salesSample,
          0,
          "CRM · Chứng từ mẫu",
        ],
        [
          "Khách đạt chuẩn",
          8,
          "Phòng ban",
          "Marketing",
          "khách",
          140,
          122,
          1,
          "Marketing · Lead mẫu",
        ],
        [
          "Bàn giao đúng hẹn",
          1,
          "Showroom",
          "Hà Nội",
          "hồ sơ",
          50,
          51,
          2,
          "Vận hành · Hồ sơ mẫu",
        ],
        [
          "Tư vấn sản phẩm",
          0,
          "Thương hiệu",
          "CIVRO",
          "lượt",
          80,
          76,
          1,
          "CRM · Tư vấn mẫu",
        ],
        [
          "Hồ sơ đại lý",
          3,
          "Đại lý",
          "Đại lý M01",
          "hồ sơ",
          25,
          22,
          3,
          "CRM · Đại lý mẫu",
        ],
        [
          "Tỷ lệ làm lại",
          7,
          "Cá nhân",
          "Hữu Đạt",
          "%",
          5,
          7,
          2,
          "Kỹ thuật · Đối soát mẫu",
        ],
      ];
      specs.forEach(
        ([title, owner, axis, scope, unit, target, base, face, source], i) => {
          const g = makeGoal("CTM-" + (i + 1), title, owner, unit, target);
          m.goals.push({
            ...g,
            axis,
            scope,
            source,
            base,
            face,
            cycle: demoPeriod,
            mode: i === 5 ? "Nghịch" : "Thuận",
            weight: [30, 20, 20, 10, 10, 10][i],
            milestone: Math.round(target * pace(example)),
            trend:
              i === 0
                ? [420000000, 1050000000, 1430000000]
                : i === 5
                  ? [11, 9, 8]
                  : [0.23, 0.55, 0.79].map((v) => Math.round(v * base)),
            partners: i === 0 ? ["Kế toán", "Kho"] : [],
            requires: i === 2 ? ["CTM-6"] : [],
          });
          log(g.id, "Số đối chiếu đầu kỳ", source);
        },
      );
      log(demoPeriod, "Mở kỳ đối chiếu công ty");
      break;
    }
    case "period": {
      ensure(managerHere);
      const p = periodSchema.parse(a.value);
      ensure(
        p.start <= p.asOf &&
          p.asOf <= p.end &&
          !p.locked &&
          !m.periods.some((x) => x.id === p.id || x.name === p.name),
        "Kỳ bị trùng hoặc ngày đối chiếu ngoài kỳ.",
      );
      m.periods.push(p);
      if (a.copy) {
        const from = m.goals.filter(
          (g) => g.cycle === a.copy && canSee(user, g.owner),
        );
        ensure(from.length, "Kỳ nguồn trống.");
        const ids = new Map(
          from.map((g, i) => [g.id, "CK-" + (m.version + 1) + "-" + i]),
        );
        ensure(
          from.every(
            (g) =>
              !g.split ||
              m.goals
                .filter((x) => x.parent === g.id)
                .every((x) => ids.has(x.id)),
          ),
          "Thiếu quyền sao chép các phần đã phân bổ.",
        );
        for (const g of from) {
          const id = ids.get(g.id)!;
          m.goals.push({
            ...g,
            id,
            lineage: g.lineage || g.id,
            cycle: p.id,
            base: 0,
            measured: false,
            trend: [0, 0, 0],
            past: [0, 0],
            review: "",
            self: "",
            locked: false,
            checked: [],
            parent: ids.get(g.parent) || "",
            requires: g.requires.flatMap((k) => ids.get(k) || []),
            milestone: Math.round(g.target * pace(p)),
          });
          m.rules.unshift({
            goal: id,
            weight: g.weight,
            target: g.target,
            threshold: threshold(m, g),
            user,
            at,
            reason: "Kế thừa từ " + g.id,
          });
        }
      }
      log(p.id, "Mở chu kỳ", p.name);
      break;
    }
    case "advance": {
      const p = m.periods.find((x) => x.id === a.id);
      ensure(
        directorRole(user) &&
          p &&
          !p.locked &&
          p.asOf < a.date &&
          a.date <= p.end,
        "Chọn ngày sau mốc hiện tại, trong kỳ mở.",
      );
      p.asOf = a.date;
      for (const g of m.goals.filter((x) => x.cycle === p.id && !x.locked))
        g.milestone = Math.round(g.target * pace(p));
      for (const proposal of m.proposals)
        if (
          proposal.state === "Đã duyệt" &&
          proposal.active <= p.asOf &&
          m.goals.some((g) => g.id === proposal.goal && g.cycle === p.id)
        )
          apply(proposal);
      log(p.id, "Đổi ngày đối chiếu", p.asOf);
      break;
    }
    case "freeze": {
      const p = m.periods.find((x) => x.id === a.id),
        items = m.goals.filter((g) => g.cycle === a.id);
      ensure(
        directorRole(user) &&
          p &&
          !p.locked &&
          items.length &&
          items.every((g) => g.locked) &&
          a.reason.trim(),
        "Giám đốc chốt kỳ sau khi toàn bộ chỉ tiêu đã được đánh giá và khóa.",
      );
      p.locked = true;
      m.freezes.push({
        cycle: p.id,
        user,
        at,
        reason: a.reason,
        rows: items.map((g) => ({
          id: g.id,
          value: actual(m, g),
          score: score(m, g),
          rule: ruleOf(m, g),
        })),
      });
      log(p.id, "Chốt kỳ", a.reason);
      break;
    }
    case "correct": {
      const g = m.goals.find((x) => x.id === a.id);
      ensure(
        g &&
          canSee(user, g.owner) &&
          g.locked &&
          !g.split &&
          a.delta !== 0 &&
          a.reason.trim(),
        "Chỉ lập điều chỉnh khác 0 cho chỉ tiêu đã khóa.",
      );
      m.corrections.push({
        goal: g.id,
        at,
        reason: a.reason,
        by: user,
        delta: a.delta,
      });
      log(g.id, "Đề nghị điều chỉnh " + a.delta, a.reason);
      break;
    }
    case "validateCorrection": {
      const x = m.corrections[a.index];
      ensure(
        x &&
          x.approved === undefined &&
          x.by !== user &&
          managerHere &&
          m.goals.some(
            (g) => g.id === x.goal && g.owner !== user && canSee(user, g.owner),
          ),
        "Cần quản lý độc lập duyệt.",
      );
      x.approved = user;
      log(x.goal, "Duyệt điều chỉnh riêng " + x.delta, x.reason);
      break;
    }
    case "comment":
    case "self": {
      const g = findGoal(a.id);
      ensure(a.reason.trim(), "Cần nhập nội dung.");
      if (a.kind === "self") {
        ensure(g.owner === user);
        g.self = a.reason;
      }
      log(g.id, a.kind === "self" ? "Tự đánh giá" : "Bình luận", a.reason);
      break;
    }
    case "krAdd": {
      const g = findGoal(a.id);
      ensure(
        a.value.trim() && !g.kr.includes(a.value),
        "Kết quả trống hoặc trùng.",
      );
      g.kr.push(a.value);
      log(g.id, "Thêm kết quả then chốt", a.value);
      break;
    }
    case "remedy": {
      const g = findGoal(a.id);
      ensure(
        m.connect &&
          a.reason.trim() &&
          a.title.trim() &&
          g.cycle === first.id &&
          a.due >= today &&
          a.due <= 31,
        "Kiểm tra kết nối, kỳ mẫu Workflow, nội dung và hạn.",
      );
      const j = makeJob(
        "KP-" + (m.version + 100),
        a.title,
        a.owner,
        user,
        m.flows[0],
        false,
      );
      const result = execute(
        m,
        user,
        {
          kind: "newJob",
          value: {
            ...j,
            project: g.id,
            due: a.due,
            details: a.reason,
            checks: ["Xác nhận phương án", "Nộp minh chứng"],
          },
        },
        at,
        m.version,
      );
      result.log.unshift({
        user,
        at,
        id: g.id,
        text: "Khắc phục · " + j.id,
        reason: a.title,
      });
      return schema.parse(result);
    }
    case "review": {
      const g = m.goals.find((x) => x.id === a.id);
      ensure(
        g && managerHere && canSee(user, g.owner) && g.owner !== user,
        "Cần người quản lý khác đánh giá.",
      );
      ensure(
        a.reason.trim() && (!g.locked || !a.lock),
        "Cần nhận xét hoặc mở khóa trước.",
      );
      ensure(
        !periodOf(m, g.cycle).locked && !g.locked,
        "Kết quả đã chốt. Hãy lập điều chỉnh.",
      );
      ensure(
        !a.lock ||
          (!waitingOn(m, g).length &&
            measured(m, g) &&
            (!g.split ||
              !m.goals.some((x) => x.parent === g.id && !x.locked)) &&
            !m.proposals.some(
              (x) =>
                x.goal === g.id && ["Chờ duyệt", "Đã duyệt"].includes(x.state),
            )),
        "Cần số liệu, duyệt hết thay đổi và hoàn tất mục tiêu con, phụ thuộc trước khi khóa.",
      );
      g.review = a.reason;
      g.locked = a.lock;
      log(g.id, g.locked ? "Đánh giá và khóa" : "Đánh giá · mở", a.reason);
      break;
    }
    case "proposal":
    case "rule": {
      const g = findGoal(a.id),
        before = ruleOf(m, g),
        cycle = periodOf(m, g.cycle);
      ensure(managerHere && a.reason.trim(), "Cần quyền quản lý và lý do.");
      const after = criteria.parse(
        a.kind === "proposal"
          ? a.rule
          : {
              ...before,
              threshold: a.threshold,
              weight: a.weight,
              target: a.target,
            },
      );
      const active = a.kind === "proposal" ? a.date : cycle.asOf;
      const draft = a.kind === "rule" || a.draft;
      ensure(
        !m.proposals.some(
          (x) => x.goal === g.id && ["Chờ duyệt", "Đã duyệt"].includes(x.state),
        ),
        "Đã có phiên bản chờ duyệt hoặc chờ hiệu lực.",
      );
      ensure(
        active >= cycle.start && active <= cycle.end && active >= cycle.asOf,
        "Ngày hiệu lực phải từ ngày đối chiếu đến cuối kỳ.",
      );
      ensure(
        !(g.split || m.goals.some((x) => x.id === g.parent && x.split)) ||
          (g.target === after.target && after.mode === "Thuận"),
        "Không đổi đích hoặc kiểu tính của phần đã phân bổ.",
      );
      ensure(
        after.mode !== "Nghịch" || !m.jobs.some((j) => j.goal === g.id),
        "Cần gỡ liên kết cộng tự động trước khi dùng KPI nghịch.",
      );
      evaluateRule(after, actual(m, g), g.milestone);
      // Lệnh từ giao diện cũ chỉ lưu mốc quy tắc gốc. Bản thay đổi vẫn phải gửi duyệt.
      if (a.kind === "rule" && !m.rules.some((x) => x.goal === g.id))
        m.rules.unshift({
          goal: g.id,
          at,
          user,
          weight: before.weight,
          target: before.target,
          threshold: before.threshold,
          reason: "Mốc đối chiếu trước khi lưu nháp",
        });
      m.proposals.unshift({
        id: "PC-" + (m.version + 1),
        goal: g.id,
        user,
        at,
        reason: a.reason,
        active,
        before,
        after,
        state: draft ? "Nháp" : "Chờ duyệt",
        signature: "",
      });
      log(
        g.id,
        draft ? "Lưu nháp công thức" : "Trình duyệt công thức",
        a.reason,
      );
      break;
    }
    case "sign": {
      const p = m.proposals.find((x) => x.id === a.id);
      ensure(
        p &&
          p.state === "Chờ duyệt" &&
          p.user !== user &&
          directorRole(user) &&
          a.reason.trim(),
        "Cần Giám đốc khác người lập duyệt và nhập ý kiến.",
      );
      const g = findGoal(p.goal);
      p.signature = people[user].name + " · " + a.reason;
      p.state = a.approve ? "Đã duyệt" : "Từ chối";
      log(g.id, p.state + " " + p.id, a.reason);
      if (a.approve && p.active <= periodOf(m, g.cycle).asOf) apply(p);
      break;
    }
    case "kr": {
      const g = findGoal(a.id);
      ensure(g.kr.includes(a.value), "Kết quả then chốt không tồn tại.");
      g.checked = toggle(g.checked, a.value);
      log(g.id, "Cập nhật KR", a.value);
      break;
    }
    case "link": {
      const g = findGoal(a.id);
      ensure(managerHere);
      let p = a.parent;
      for (let i = 0; p; i++) {
        ensure(p !== g.id && i < m.goals.length, "Không thể tạo vòng lặp.");
        p = findGoal(p).parent;
      }
      ensure(
        (!a.parent || findGoal(a.parent).cycle === g.cycle) &&
          !m.goals.some(
            (x) => x.split && (x.id === g.parent || x.id === a.parent),
          ),
        "Không thay đổi phần đã phân bổ hoặc ghép khác kỳ.",
      );
      g.parent = a.parent;
      checkGraph(m);
      log(g.id, "Cập nhật cấp mục tiêu", a.parent);
      break;
    }
    case "step": {
      const j = getJob(a.id),
        back = previous(j) === a.to,
        approval = needsApproval(j);
      ensure(back || next(j) === a.to, "Chỉ chuyển sang bước liền kề.");
      ensure((managerHere && canSee(user, j.owner)) || user === j.owner);
      if (!back && approval)
        ensure(
          managerHere && user !== j.by && user !== j.owner,
          "Cần quản lý khác người tạo và người thực hiện duyệt.",
        );
      if (back) {
        ensure(a.reason.trim(), "Nhập lý do làm lại.");
        j.round++;
        j.done = [];
      }
      if (a.to === 4) {
        ensure(
          j.checks.every((c) => j.done.includes(c)) && a.reason.trim(),
          "Hoàn tất checklist và nhập minh chứng nghiệm thu.",
        );
        if (m.connect && m.auto && j.goal) {
          const g = findGoal(j.goal);
          ensure(
            g.owner === j.owner && eligibleLink(g),
            "Kiểm tra kỳ, loại chỉ tiêu và người phụ trách.",
          );
          ensure(!m.credits.some((c) => c.job === j.id), "Đã ghi nhận KPI.");
          m.credits.unshift({
            goal: j.goal,
            qty: j.amount,
            job: j.id,
            user,
            at,
          });
          log(g.id, "Nghiệm thu " + j.id + " · +" + j.amount, a.reason);
        }
      }
      j.step = a.to;
      log(j.id, (back ? "Trả lại · " : "Chuyển · ") + stages[j.step], a.reason);
      break;
    }
    case "assign": {
      const j = getJob(a.id);
      ensure(managerHere && canSee(user, j.owner) && canSee(user, a.owner));
      ensure(j.owner !== a.owner, "Người xử lý chưa thay đổi.");
      j.owner = a.owner;
      j.goal = "";
      log(j.id, "Phân công lại", people[j.owner].name);
      break;
    }
    case "bind": {
      const j = getJob(a.id);
      ensure(managerHere && canSee(user, j.owner) && m.connect);
      if (a.value) {
        const g = findGoal(a.value);
        ensure(g.owner === j.owner && eligibleLink(g));
      }
      j.goal = a.value;
      j.amount = 1;
      log(j.id, "Cập nhật liên kết KPI", a.value);
      break;
    }
    case "check": {
      const j = getJob(a.id);
      ensure(
        (user === j.owner || (managerHere && canSee(user, j.owner))) &&
          j.checks.includes(a.value),
      );
      j.done = toggle(j.done, a.value);
      log(j.id, "Cập nhật checklist", a.value);
      break;
    }
    case "follow": {
      const j = getJob(a.id);
      j.watch = toggle(j.watch, user);
      log(j.id, "Thay đổi theo dõi");
      break;
    }
    case "flow": {
      ensure(managerHere);
      const f = a.value;
      ensure(
        f.route[0] === 0 &&
          f.route.at(-1) === 3 &&
          new Set(f.route).size === f.route.length,
        "Bắt đầu bằng Tiếp nhận, kết thúc bằng Nghiệm thu. Mỗi bước chỉ xuất hiện một lần.",
      );
      m.flows = [f, ...m.flows.filter((x) => x.name !== f.name)];
      log("FLOW", "Lưu quy trình", f.name);
      break;
    }
    case "settings": {
      ensure(managerHere);
      m.auto = a.auto;
      m.extra = a.extra;
      m.alert = a.alert;
      m.capacity = a.capacity;
      m.connect = a.connect;
      log("SET", "Đổi thiết lập");
      break;
    }
  }
  m.version++;
  ensure(
    m.goals.every((g) => Number.isSafeInteger(score(m, g))),
    "Kiểm tra điểm và công thức.",
  );
  ensure(
    m.goals.every((g) => Number.isSafeInteger(actual(m, g))),
    "Giá trị quá lớn.",
  );
  return schema.parse(m);
}
