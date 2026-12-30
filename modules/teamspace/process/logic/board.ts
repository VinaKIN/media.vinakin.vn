import { people } from "../../../coordination/logic/model";
export { people };
export type Attachment = { id: string; name: string };
export type RecordData = Record<string, string>;
export type Files = Record<string, Attachment[]>;
export type Step = {
  id: string;
  name: string;
  hours: number;
  mode: string;
  back: string;
  allowed: string[];
  team: number[];
  skipSun: boolean;
  required: boolean;
  how: string;
  defaults: string[];
  keep: boolean;
  rules: { field: string; value: string; owner: number }[];
};
export type Field = {
  id: string;
  name: string;
  step: string;
  type: string;
  required: boolean;
  options: string[];
  hint: string;
  out: boolean;
  when: string;
  equals: string;
};
export type EventRow = {
  at: number;
  by: number;
  what: string;
  from?: string;
  to?: string;
  late?: boolean;
  owner?: number;
};
export type Job = {
  id: string;
  title: string;
  stage: string;
  created: number;
  modified: number;
  entered: number;
  due: number;
  owner: number;
  first: number;
  by: number;
  watch: number[];
  tag: string;
  note: string;
  data: RecordData;
  files: Files;
  lines: string[];
  todo: { title: string; done: boolean; by: number }[];
  log: EventRow[];
  links: string[];
  comments: EventRow[];
  draft: boolean;
  archived: boolean;
  reason: string;
  origin?: string;
  removed?: boolean;
  end?: number;
};
export type Flow = {
  id: string;
  name: string;
  stages: Step[];
  fields: Field[];
  tasks: Job[];
  closed: boolean;
  removed: boolean;
  star: boolean;
  labels: string[];
  reasons: string[];
  hooks: string[];
  metrics?: string[];
  events?: EventRow[];
  templates: Attachment[];
  log: EventRow[];
  allowImport: boolean;
  forward: string[];
  guide: string;
  showFiles: boolean;
  showIds: boolean;
};
export type Book = { rev: number; last: string; flows: Flow[] };
export const options = [
  "Số nguyên",
  "Văn bản",
  "Văn bản đoạn",
  "Trình soạn thảo",
  "Ngày",
  "Ngày giờ",
  "Số thập phân",
  "Tập tin",
  "Nhiều tập tin",
  "Chọn một",
  "Chọn nhiều",
  "Tiêu đề",
  "Bảng",
  "Tiền tệ",
  "Công thức",
  "Từ Base Table",
];
export const modes = [
  "Chọn người nhận",
  "Giữ người hiện tại",
  "Người đầu tiên",
  "Ngẫu nhiên",
  "Ít việc nhất",
];
export const reverse = [
  "Không cho phép",
  "Bước liền trước",
  "Bước được chọn",
  "Mọi bước trước",
];
export const closed = (id: string) => id === "done" || id === "failed";
export function must(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg);
}
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .trim();
export const display = (id: number) => people[id]?.name ?? "Chưa giao";
export const active = (j: Job) =>
  !j.removed && !j.archived && !j.draft && !closed(j.stage);
export const visible = (j: Job, u: number) =>
  !j.removed &&
  !!people[u] &&
  (j.draft ? j.by === u : [0, 2, j.owner, j.by, ...j.watch].includes(u));
export const byStep = (f: Flow, k: string) => f.stages.find((x) => x.id === k)!;
export const late = (j: Job, now: number) =>
  active(j) && !!j.due && j.due < now;
export const status = (j: Job, now: number) =>
  j.archived
    ? "Lưu trữ"
    : j.draft
      ? "Nháp"
      : j.stage === "done"
        ? "Hoàn thành"
        : j.stage === "failed"
          ? "Thất bại"
          : late(j, now)
            ? "Quá hạn"
            : "Đang xử lý";
export function deadline(start: number, hours: number, skipSun: boolean) {
  must(
    Number.isFinite(hours) && hours >= 0 && hours <= 87600,
    "Thời hạn không hợp lệ",
  );
  const hour = 3600000,
    day = 24 * hour;
  let t = start,
    left = Math.round(hours * hour);
  if (!skipSun) return t + left;
  while (left > 0) {
    const local = t + 7 * hour,
      rest = day - (local % day);
    if (new Date(local).getUTCDay() === 0) {
      t += rest;
      continue;
    }
    const n = Math.min(left, rest);
    t += n;
    left -= n;
  }
  return t;
}
export const input = (f: Flow, id: string, from = "") =>
  f.fields.filter((x) =>
    x.out
      ? x.step === from
      : x.step === id || (!x.step && id === f.stages[0].id),
  );
export const applicable = (x: Field, data: RecordData) =>
  !x.when || data[x.when] === x.equals;
export function validate(
  f: Flow,
  j: Job,
  id: string,
  from = "",
  fields = input(f, id, from),
) {
  must(j.title.trim(), "Nhập tên nhiệm vụ");
  must(people[j.owner], "Chọn người nhận");
  for (const x of fields) {
    if (!applicable(x, j.data) || x.type === "Tiêu đề") continue;
    const v = j.data[x.id]?.trim();
    const file = x.type.includes("tập tin") || x.type === "Tập tin";
    if (x.required)
      must(file ? j.files[x.id]?.length : v, "Cần bổ sung " + x.name);
    if (!v || file) continue;
    if (x.type === "Ngày" || x.type === "Ngày giờ") {
      const day = v.slice(0, 10);
      const parsed = Date.parse(day + "T00:00:00Z");
      must(
        Number.isFinite(parsed) &&
          new Date(parsed).toISOString().startsWith(day) &&
          (x.type === "Ngày"
            ? v === day
            : /^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(v)),
        "Kiểm tra ngày · " + x.name,
      );
    }
    if (["Số nguyên", "Số thập phân", "Tiền tệ"].includes(x.type)) {
      must(
        /^[+-]?\d+(?:[.,]\d+)?$/.test(v),
        "Giá trị không hợp lệ · " + x.name,
      );
      const n = Number(v.replace(",", "."));
      must(
        Number.isFinite(n) &&
          (x.type !== "Số nguyên" || Number.isInteger(n)) &&
          (x.id !== "area" || n > 0),
        "Giá trị không hợp lệ · " + x.name,
      );
    }
    if (x.type.startsWith("Chọn") && x.options.length)
      must(
        (x.type === "Chọn một" ? [v] : v.split(" | ")).every((a) =>
          x.options.includes(a),
        ),
        "Kiểm tra lựa chọn · " + x.name,
      );
  }
}
export function step(
  id: string,
  name: string,
  hours = 8,
  mode = modes[0],
): Step {
  return {
    id,
    name,
    hours,
    mode,
    team: [0, 1, 3, 4, 7],
    back: reverse[1],
    allowed: [],
    skipSun: id === "tech",
    required: id === "tech",
    how: "",
    defaults: [],
    keep: true,
    rules: [],
  };
}
export function field(
  id: string,
  name: string,
  step = "",
  type = "Văn bản",
  required = true,
  values: string[] = [],
): Field {
  return {
    id,
    name,
    step,
    type,
    required,
    options: values,
    hint: "",
    out: false,
    when: "",
    equals: "",
  };
}
const labels = ["Ưu tiên", "Khảo sát", "Đại lý", "Công trình"];
export function newFlow(id: string, name: string): Flow {
  const yes = ["Có", "Không"];
  return {
    id,
    name,
    stages: [
      step("start", "1. Way 1", 8, modes[3]),
      step("review", "2. Kiểm tra ban đầu", 4, modes[3]),
      step("tech", "2. Phương án kỹ thuật", 72, modes[4]),
      step("quote", "3. Gửi BG cho khách", 48, modes[2]),
      step("sale", "4. Chốt Sale", 8, modes[1]),
      step("stock", "5. Check tồn kho", 4),
      step("contract", "6. Làm hợp đồng", 4),
      step("order", "7. ĐƠN ĐẶT HÀNG", 48),
      step("supply", "8. Đặt hàng & theo dõi đơn hàng"),
      step("delivery", "9. Giao hàng"),
      step("install", "10. Tổ chức và giám sát lắp đặt", 8, modes[2]),
      step("done", "Hoàn thành", 0, modes[1]),
      step("failed", "Thất bại", 0, modes[1]),
    ],
    fields: [
      field("sales", "Sales"),
      field("number", "Số báo giá", "", "Chọn một", true, [
        "1",
        "2",
        "3",
        "4",
        "5",
      ]),
      field("cycle", "Chu kì", "", "Chọn một", true, [
        "Lần đầu",
        "Bổ sung",
        "Điều chỉnh",
      ]),
      field("product", "Thông tin sản phẩm", "", "Chọn nhiều", true, [
        "ROMADIO",
        "GERTIO",
        "CMECH",
        "PONZIO",
        "CIVRO",
      ]),
      field("price", "Báo giá của khách", "", "Chọn một", true, yes),
      field("drawing", "Bản vẽ của khách", "", "Chọn một", true, yes),
      field("area", "Diện tích tạm tính", "", "Số thập phân"),
      field("customer", "Thông tin khách hàng", "start"),
      field("design", "Bản vẽ thiết kế", "quote", "Tập tin"),
      field("technician", "Tên kỹ thuật", "quote", "Chọn một", true, [
        "Tổ kỹ thuật",
        display(7),
        display(3),
      ]),
      field("signed", "Báo giá đã chốt", "sale", "Tập tin"),
      field(
        "check",
        "Đơn hàng đã kiểm tra hoặc báo giá thành phẩm",
        "contract",
        "Tập tin",
        false,
      ),
      field("slip", "Phiếu xuất nguyên liệu", "delivery", "Tập tin"),
      field(
        "handover",
        "Giấy xác nhận bàn giao mặt bằng",
        "install",
        "Tập tin",
        false,
      ),
      field("progress", "Tiến độ lắp đặt", "install", "Tập tin", false),
      field("diary", "Nhật ký thi công", "install", "Tập tin", false),
      field(
        "survey",
        "Phiếu khảo sát ý kiến khách hàng",
        "done",
        "Tập tin",
        false,
      ),
    ],
    tasks: [],
    closed: false,
    removed: false,
    star: false,
    labels: [...labels],
    reasons: ["Thay đổi nhu cầu", "Chưa đạt yêu cầu", "Dừng dự án"],
    hooks: [],
    templates: [],
    log: [],
    allowImport: true,
    forward: [],
    guide: "",
    showFiles: true,
    showIds: true,
  };
}
export function createTask(
  f: Flow,
  title: string,
  by: number,
  now: number,
  data: RecordData,
  draft = false,
): Job {
  const s = f.stages[0];
  return {
    id: f.id.toUpperCase() + "-" + String(f.tasks.length + 1).padStart(3, "0"),
    title,
    by,
    owner: by,
    first: by,
    stage: s.id,
    created: now,
    modified: now,
    entered: now,
    due: deadline(now, s.hours, s.skipSun),
    data: { ...data },
    note: "",
    tag: "",
    watch: [],
    todo: s.defaults.map((title) => ({ title, done: false, by })),
    lines: [],
    links: [],
    log: [{ at: now, by, what: draft ? "Lưu nháp" : "Tạo nhiệm vụ", to: s.id }],
    comments: [],
    files: {},
    draft,
    archived: false,
    reason: "",
  };
}
export function seed(now: number): Book {
  const f = newFlow("ct", "CABIN TẮM");
  const names = [
    "Cabin kính góc · Căn hộ ven sông",
    "Khảo sát vách tắm kính mờ",
    "Kính trượt âm sàn · Nhà phố",
    "Vách tắm cong · Biệt thự An Bình",
    "Đo hiện trạng phòng tắm tầng 2",
    "Bộ phụ kiện kính đồng bộ",
    "Cửa lùa 2 cánh · Căn hộ A12",
    "Kính cố định khu nghỉ dưỡng",
    "Cabin phòng mẫu · Căn B08",
    "Vách tắm mở quay 90°",
    "Bổ sung phụ kiện chống nước",
    "Phòng tắm căn hộ duplex",
    "Hệ ray trượt · Nhà phố ven hồ",
    "Bộ kính tắm · Căn hộ C09",
    "Khảo sát bộ cửa phòng mẫu",
    "Vách ngăn phòng tắm thứ hai",
    "Cửa kính trượt · Nhà vườn",
    "Kiểm tra phụ kiện bản lề",
    "Phụ kiện cabin kính trong",
    "Cửa lùa và vách cố định",
    "Thiết kế bộ kính cao cấp",
    "Bộ cabin tiêu chuẩn",
  ];
  const route = [
    0, 1, 2, 3, 0, 1, 2, 3, 0, 2, 3, 4, 4, 5, 7, 8, 9, 10, 11, 12, 1, 3,
  ];
  for (const [i, title] of names.entries()) {
    const s = f.stages[route[i]],
      o = [4, 1, 7, 3, 0][i % 5],
      at = now - [12, 1, 24, 52, 2, 8, 70, 10, 1, 3, 30][i % 11] * 3600000;
    const j = createTask(f, title, 0, at, {
      sales: display(4),
      number: String((i % 3) + 1),
      cycle: "Lần đầu",
      product: ["ROMADIO", "GERTIO", "CIVRO"][i % 3],
      price: i % 2 ? "Có" : "Không",
      drawing: i % 3 ? "Có" : "Không",
      area: String(5 + i / 2),
      customer: "Công trình mẫu " + (i + 1),
    });
    j.owner = o;
    j.first = 4;
    j.stage = s.id;
    j.due = deadline(at, s.hours, s.skipSun);
    j.tag = labels[i % 4];
    j.log[0].to = s.id;
    j.todo = [
      { title: "Xác nhận thông số", done: i % 3 !== 0, by: o },
      { title: "Đối chiếu hồ sơ", done: false, by: o },
    ];
    if (j.stage === "failed") j.reason = f.reasons[0];
    f.tasks.push(j);
  }
  return { rev: 0, last: "", flows: [f] };
}
export function possible(f: Flow, j: Job) {
  if (!active(j) || f.closed) return [];
  const i = f.stages.findIndex((s) => s.id === j.stage),
    s = f.stages[i];
  return f.stages.filter(
    (t, k) =>
      k === i + 1 ||
      t.id === "failed" ||
      (k < i &&
        (s.back === reverse[3] ||
          (s.back === reverse[1] && k === i - 1) ||
          (s.back === reverse[2] && s.allowed.includes(t.id)))),
  );
}
export function assign(f: Flow, j: Job, s: Step, pick: number, random: number) {
  const rule = s.rules.find((r) => j.data[r.field] === r.value);
  if (rule) return rule.owner;
  if (s.mode === modes[0]) return s.team.includes(pick) ? pick : -1;
  if (s.mode === modes[1]) return j.owner;
  if (s.mode === modes[2]) return j.first;
  const loads = s.team.map(
    (id) =>
      f.tasks.filter((x) => active(x) && x.owner === id && x.id !== j.id)
        .length,
  );
  const candidates = s.team.filter(
    (_, i) => s.mode !== modes[4] || loads[i] === Math.min(...loads),
  );
  return candidates[Math.floor(random * candidates.length)] ?? -1;
}
export type Transition = {
  reason?: string;
  files?: Files;
  data?: RecordData;
  owner?: number;
  random?: number;
};
export function move(
  f: Flow,
  j: Job,
  to: string,
  by: number,
  now: number,
  p: Transition,
) {
  must(visible(j, by) && (by === 0 || by === j.owner), "Không có quyền chuyển");
  const s = byStep(f, to),
    old = byStep(f, j.stage);
  must(s && possible(f, j).includes(s), "Không thể chuyển đến giai đoạn này");
  const back = f.stages.indexOf(s) < f.stages.indexOf(old);
  if (back || to === "failed")
    must(p.reason?.trim(), "Cần lý do trả lại hoặc thất bại");
  if (!back && to !== "failed" && old.required)
    must(
      j.todo.every((t) => t.done),
      "Chưa hoàn thành công việc bắt buộc",
    );
  const next = {
    ...j,
    data: { ...j.data, ...p.data },
    files: { ...j.files, ...p.files },
  };
  next.owner = closed(to)
    ? j.owner
    : assign(f, next, s, p.owner ?? -1, p.random ?? 0);
  must(
    people[next.owner] &&
      (closed(to) ||
        s.team.includes(next.owner) ||
        [modes[1], modes[2]].includes(s.mode)),
    "Chọn người nhận hợp lệ của giai đoạn",
  );
  if (to !== "failed") validate(f, next, to, back ? "" : old.id);
  const what =
    (to === "failed" ? "Thất bại" : back ? "Trả lại" : "Chuyển bước") +
    " · " +
    s.name +
    (p.reason ? " · " + p.reason : "");
  if (s.keep && !j.watch.includes(j.owner)) next.watch = [...j.watch, j.owner];
  Object.assign(j, next, {
    reason: to === "failed" ? p.reason : "",
    entered: now,
    modified: now,
    stage: to,
    due: closed(to) ? 0 : deadline(now, s.hours, s.skipSun),
    todo: [
      ...j.todo,
      ...s.defaults
        .filter((title) => !j.todo.some((t) => t.title === title))
        .map((title) => ({ title, done: false, by: next.owner })),
    ],
    log: [
      ...j.log,
      {
        by,
        at: now,
        what,
        owner: j.owner,
        late: late(j, now),
        from: old.id,
        to,
      },
    ],
  });
}
export function removeStage(f: Flow, id: string) {
  must(
    !closed(id) &&
      f.stages.length > 3 &&
      !f.tasks.some(
        (t) =>
          t.stage === id || t.log.some((l) => l.to === id || l.from === id),
      ) &&
      !f.fields.some((x) => x.step === id),
    "Giai đoạn đang chứa phiếu, có trường liên kết hoặc không thể xóa",
  );
  f.stages = f.stages.filter((x) => x.id !== id);
}
export function commit(
  b: Book,
  expected: number,
  token: string,
  user: number,
  now: number,
  what: string,
  apply: (f: Flow, b: Book) => void,
  id = b.flows[0].id,
) {
  must(user === 0, "Bạn không có quyền cập nhật");
  if (b.last === token) return b;
  must(b.rev === expected, "Dữ liệu đã đổi ở thẻ khác. Tải lại trước khi lưu.");
  const prior = b.flows.find((t) => t.id === id);
  const copy = structuredClone(b),
    f = copy.flows.find((x) => x.id === id && !x.removed);
  must(f, "Không tìm thấy quy trình");
  apply(f, copy);
  must(
    copy.flows.some((x) => !x.removed),
    "Cần giữ ít nhất một quy trình",
  );
  for (const flow of copy.flows) {
    must(
      new Set(flow.stages.map((s) => s.id)).size === flow.stages.length &&
        flow.stages.at(-2)?.id === "done" &&
        flow.stages.at(-1)?.id === "failed",
      "Cần giữ đúng thứ tự hai giai đoạn kết thúc",
    );
    must(
      new Set(flow.tasks.map((t) => t.id)).size === flow.tasks.length,
      "Trùng mã nhiệm vụ",
    );
    must(
      flow.name.trim() && flow.stages.every((s) => s.name.trim()),
      "Thiếu tên quy trình hoặc giai đoạn",
    );
    must(
      flow.tasks.every((t) => byStep(flow, t.stage)),
      "Giai đoạn không tồn tại",
    );
  }
  f.log.unshift({ by: user, at: now, what });
  for (const hook of f.hooks) {
    const [stage, event] = hook.split("|");
    if (
      stage &&
      !f.tasks.some((t, i) => {
        const old = prior?.tasks[i];
        return (
          t.log.length !== (old?.log.length || 0) &&
          (old?.stage === stage || t.stage === stage)
        );
      })
    )
      continue;
    const changed = f.tasks.filter(
      (t, i) => t.log.length !== (prior?.tasks[i]?.log.length || 0),
    );
    if (event === "all" || (event === "move" && what.startsWith("Đã chuyển")))
      (f.events ??= []).unshift({
        by: user,
        at: now,
        what: [
          stage ? byStep(f, stage)?.name : f.name,
          what,
          ...changed.map((t) => t.id),
        ].join(" · "),
      });
  }
  return { ...copy, rev: b.rev + 1, last: token };
}
