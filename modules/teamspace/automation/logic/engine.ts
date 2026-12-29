import { z } from "zod";
export const operators = [
  "Bằng",
  "Khác",
  "Chứa",
  "Không chứa",
  "Lớn hơn",
  "Nhỏ hơn",
  "Rỗng",
  "Không rỗng",
];
export const fields = [
  "Mã phiếu",
  "Người phụ trách",
  "Số lượng",
  "Đã giao",
  "Nguồn",
  "Người duyệt",
  "Thanh toán",
  "Mã sự kiện",
];
const check = z.object({
  field: z.int().min(0).max(7),
  op: z.int().min(0).max(7),
  value: z.string().max(120),
});
export const definition = z.object({
  name: z.string().trim().min(1).max(100),
  folder: z.string().trim().min(1).max(64),
  app: z.int().min(0).max(5),
  ev: z.int().min(0).max(2),
  cond: z.int().min(0).max(6),
  checks: z.array(check).max(10).optional(),
  any: z.boolean().optional(),
  steps: z
    .array(
      z.object({
        a: z.int().min(0).max(5),
        g: z.int().min(0).max(7),
        body: z.string().trim().min(1).max(450),
        otherwise: z.boolean().optional(),
        person: z.string().max(64).optional(),
      }),
    )
    .min(1)
    .max(12),
});
export type Definition = z.infer<typeof definition>;
export const eventData = z
  .object({
    ref: z.string().regex(/^[A-Z0-9_-]{2,50}$/),
    owner: z.string().max(72),
    qty: z.int().min(1).max(1e6),
    delivered: z.int().min(0).max(1e6),
    source: z.string().max(60),
    approver: z.string().max(72),
    paid: z.boolean(),
    key: z.string().regex(/^[A-Z0-9_-]{2,80}$/),
  })
  .strict()
  .refine((x) => x.delivered <= x.qty, "Số đã giao vượt số lượng.");
export type Payload = z.infer<typeof eventData>;
export const values = (p: Payload) => [
  p.ref,
  p.owner,
  p.qty,
  p.delivered,
  p.source,
  p.approver,
  p.paid ? "Đã thu" : "Chưa thu",
  p.key,
];
export function sampleEvent(
  code: number,
  cond: number,
  ref = "WF-018",
): Payload {
  const no = code === 1;
  return {
    ref,
    owner: no && cond === 1 ? "" : "Điều phối mẫu",
    qty: 10,
    delivered: (cond === 3 ? !no : no) ? 7 : 10,
    source: "Website",
    approver: no && cond === 5 ? "" : "Quản lý mẫu",
    paid: !no,
    key: no && cond === 6 ? "OTHER" : "WF-START",
  };
}
export function validate(input: unknown): string {
  const result = definition.safeParse(input);
  if (!result.success) return "Cần tên, thư mục, hành động và nội dung hợp lệ.";
  const d = result.data;
  if (d.ev >= [3, 2, 2, 3, 2, 1][d.app])
    return "Chọn lại sự kiện của ứng dụng.";
  if (!d.steps.some((x) => !x.otherwise))
    return "Cần một hành động ở nhánh Đúng.";
  if (!d.cond && !d.checks?.length && d.steps.some((x) => x.otherwise))
    return "Nhánh Sai cần ít nhất một điều kiện.";
  for (const t of d.checks ?? []) {
    if (t.op < 6 && !t.value.trim()) return "Nhập giá trị điều kiện.";
    if (
      (t.op === 4 || t.op === 5) &&
      (![2, 3].includes(t.field) || !Number.isFinite(Number(t.value)))
    )
      return "So sánh lớn hoặc nhỏ hơn cần trường số và một giá trị số.";
  }
  for (const [i, x] of d.steps.entries()) {
    if ((x.a === 5) !== (x.g === 7))
      return "Chọn đúng đích nhận của bước " + (i + 3);
    const text = x.body.replace(/\[([^\]]+)\]/g, (_, key) =>
      fields.includes(key) ? "" : "[",
    );
    if (/[\[\]]/.test(text)) return "Biến không còn hợp lệ ở bước " + (i + 3);
  }
  return "";
}
export function condition(d: Definition, p: Payload) {
  const base = [
    true,
    !!p.owner,
    p.delivered === p.qty,
    p.delivered < p.qty,
    p.paid,
    !!p.approver,
    p.key === "WF-START",
  ][d.cond];
  const tests = (d.checks ?? []).map((t) => {
    const v = String(values(p)[t.field]).toLocaleLowerCase("vi"),
      b = t.value.trim().toLocaleLowerCase("vi");
    return [
      v === b,
      v !== b,
      v.includes(b),
      !v.includes(b),
      Number(v) > Number(b),
      Number(v) < Number(b),
      !v,
      !!v,
    ][t.op];
  });
  if (d.cond) tests.unshift(base);
  return !tests.length || (d.any ? tests.some(Boolean) : tests.every(Boolean));
}
export function expand(text: string, p: Payload) {
  return text.replace(/\[([^\]]+)\]/g, (_, name) =>
    String(values(p)[fields.indexOf(name)] ?? ""),
  );
}
export type Step = {
  index: number;
  ok: boolean;
  body: string;
  target: string;
  attempts: number;
  note: string;
};
export function execute(
  d: Definition,
  payload: Payload,
  missing = false,
  prior: Step[] = [],
) {
  const err = validate(d);
  if (err) throw Error(err);
  const p = eventData.parse(payload),
    pass = condition(d, p);
  const out: Step[] = [],
    branch = d.steps
      .map((s, index) => ({ ...s, index }))
      .filter((x) => !!x.otherwise !== pass);
  let stopped = false;
  for (const x of branch) {
    const old = prior.find((v) => v.index === x.index);
    if (old?.ok) {
      out.push({ ...old, note: "Giữ kết quả cũ" });
      continue;
    }
    const waiting = stopped;
    const fail =
      !waiting &&
      ((missing && ![4, 5].includes(x.a)) ||
        (x.g === 4 && !x.person && !p.owner) ||
        (!p.owner && x.body.includes("[Người phụ trách]")) ||
        (!p.approver && x.body.includes("[Người duyệt]")));
    const note = waiting
      ? "Chờ bước trước"
      : fail
        ? "Thiếu người nhận hoặc biến bắt buộc"
        : x.a === 5
          ? "HTTP mô phỏng · 200"
          : "Hoàn tất trong bản thử";
    out.push({
      index: x.index,
      ok: !waiting && !fail,
      body: expand(x.body, p),
      target: x.person || String(x.g),
      attempts: (old?.attempts ?? 0) + (waiting ? 0 : 1),
      note,
    });
    if (fail) stopped = true;
  }
  return { pass, out, st: stopped ? 1 : branch.length ? 0 : 2 };
}
export function hasLoop(paths: number[][]) {
  const links = new Map<number, Set<number>>();
  for (const path of paths)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      if (!links.has(a)) links.set(a, new Set());
      links.get(a)!.add(path[i]);
    }
  const active = new Set<number>(),
    done = new Set<number>();
  function visit(id: number): boolean {
    if (active.has(id)) return true;
    if (done.has(id)) return false;
    active.add(id);
    for (const next of links.get(id) ?? []) if (visit(next)) return true;
    active.delete(id);
    done.add(id);
    return false;
  }
  return [...links.keys()].some(visit);
}
export function ensureRevision(current: number, expected: number) {
  if (current !== expected)
    throw Error(
      "Một thẻ khác đã cập nhật dữ liệu. Tải lại trước khi sửa để giữ bản mới nhất.",
    );
}
export function requireActor(
  actor: string,
  permission: "write" | "approve" | "admin",
  maker = "",
) {
  if (
    !["manager", "director"].includes(actor) ||
    (permission === "admin" && actor !== "manager")
  )
    throw Error("Bạn chưa có quyền thao tác.");
  if (permission === "approve" && actor === maker)
    throw Error("Người lập không được tự duyệt.");
}
// Compare the displayed Vietnamese spelling, retaining accents and đ.
// Whitespace and combining marks can vary between spreadsheets.
function batchKey(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function reviewBatch(
  rows: string[][],
  names: string[],
  templates: string[],
  positions: number[] = [],
) {
  const [head, ...body] = rows
    .map((cells, i) => ({ cells, line: positions[i] ?? i + 1 }))
    .filter(({ cells }) => cells.some((v) => v.trim()));
  if (!head || !body.length || body.length > 100)
    throw Error("Nhập từ 1 đến 100 dòng theo tệp mẫu.");
  const headers = head.cells.map(batchKey);
  const cols = ["Tên luồng", "Thư mục", "Tên mẫu"].map((x) =>
    headers.indexOf(batchKey(x)),
  );
  if (cols.includes(-1) || new Set(headers).size !== headers.length)
    throw Error("Cột bị thiếu hoặc trùng. Kiểm tra hàng đầu.");
  const existing = new Map(names.map((name) => [batchKey(name), name]));
  const first = new Map<string, number>();
  const keys = templates.map(batchKey);
  return body.map(({ cells, line }) => {
    const [name, folder, template] = cols.map((i) => (cells[i] || "").trim());
    const idx = keys.indexOf(batchKey(template));
    const issue = !name
      ? "thiếu tên luồng"
      : !folder
        ? "thiếu thư mục"
        : !template
          ? "thiếu tên mẫu"
          : name.length > 90
            ? "tên luồng vượt 90 ký tự"
            : folder.length > 50
              ? "thư mục vượt 50 ký tự"
              : idx < 0
                ? "tên mẫu không được hỗ trợ"
                : "";
    if (issue) throw Error(`Dòng ${line} ${issue}. Chưa nhập dòng nào.`);
    const key = batchKey(name);
    const existingName = existing.get(key);
    const previousLine = first.get(key);
    if (previousLine === undefined) first.set(key, line);
    return { name, folder, idx, line, existingName, previousLine };
  });
}

type ReviewedRow = ReturnType<typeof reviewBatch>[number];

export function needsReview(row: ReviewedRow) {
  return row.existingName !== undefined || row.previousLine !== undefined;
}

// Non-interactive callers have no way to confirm a duplicate.
export function validBatch(
  rows: string[][],
  names: string[],
  templates: string[],
) {
  const reviewed = reviewBatch(rows, names, templates);
  const duplicate = reviewed.find(needsReview);
  if (duplicate)
    throw Error(`Dòng ${duplicate.line} trùng tên. Chưa nhập dòng nào.`);
  return reviewed.map(({ name, folder, idx }) => ({ name, folder, idx }));
}

export function safeRoles(rows: string[][], removed: number) {
  if (!rows.some((r, i) => i !== removed && r[2].includes("Quản trị hệ thống")))
    throw Error("Cần giữ ít nhất một quản trị hệ thống.");
}
export function eventKey(flow: number, event: string) {
  return JSON.stringify([flow, event.trim().toUpperCase()]);
}
export function assignPoint(
  original: string,
  extra: string,
  approved: boolean,
  credited: string[],
) {
  const code = extra ? original + "/" + extra : original;
  return approved && !credited.includes(code) ? [...credited, code] : credited;
}
