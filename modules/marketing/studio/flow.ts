import { z } from "zod";
export const kinds = [
  "Bắt đầu",
  "Email",
  "Zalo ZNS",
  "SMS",
  "Khung giờ",
  "Chờ",
  "Nếu / thì",
  "Chia A/B",
  "A3 soạn bài",
  "A4 hình ảnh",
  "Giao việc",
  "Chờ duyệt",
  "Chấm điểm",
] as const;
export const nodeSchema = z.strictObject({
  id: z.string().min(1).max(80),
  kind: z.enum(kinds),
  value: z.string().max(500),
  next: z.array(z.string()).max(2),
});
export type FlowNode = z.infer<typeof nodeSchema>;
export const branch = (k: string) => k === "Nếu / thì" || k === "Chia A/B";
export const defaults = [
  "Vào nhóm",
  "[QC] Thư giới thiệu",
  "Thông báo khảo sát",
  "Xác nhận lịch",
  "08:00 – 21:00",
  "4 giờ",
  "Đã mở",
  "20% trong 4 giờ",
  "Hai tiêu đề",
  "Ảnh hệ cửa",
  "Sale gọi trong 15 phút",
  "Trưởng phòng",
  "8",
];
export function sampleGraph(): FlowNode[] {
  const rows: [number, string, ...number[]][] = [
    [0, "Vào nhóm", 1],
    [4, "08:00 – 21:00", 2],
    [8, "Viết hai tiêu đề", 3],
    [7, "20% trong 4 giờ", 4, 5],
    [1, "[QC] Thử tiêu đề A", 6],
    [1, "[QC] Thử tiêu đề B", 6],
    [5, "4 giờ", 7],
    [1, "[QC] Bản thắng cho 80%", 8],
    [6, "Đã mở", 9, 12],
    [6, "Đã nhấp", 10, 11],
    [10, "Sale gọi trong 15 phút"],
    [2, "Nhắc lịch qua OA"],
    [8, "Viết lại tiêu đề", 13],
    [4, "09:00 – 21:00 hôm sau", 14],
    [1, "[QC] Thư lần hai"],
  ];
  return rows.map(([i, value, ...links], index) => ({
    id: String(index + 1),
    kind: kinds[i],
    value,
    next: links.map((n) => String(n + 1)),
  }));
}
export function checkGraph(g: FlowNode[]) {
  const errors = new Set<string>(),
    seen = new Set<string>(),
    stack = new Set<string>(),
    visited = new Set<string>();
  if (
    !g.length ||
    g[0].kind !== "Bắt đầu" ||
    g.filter((n) => n.kind === "Bắt đầu").length !== 1 ||
    new Set(g.map((n) => n.id)).size !== g.length
  )
    errors.add("Cần một điểm bắt đầu và mã khối duy nhất.");
  function walk(id: string, timed: boolean) {
    if (stack.has(id)) {
      errors.add("Có vòng lặp.");
      return;
    }
    if (visited.has(id + ":" + timed)) return;
    visited.add(id + ":" + timed);
    const n = g.find((x) => x.id === id);
    if (!n) {
      errors.add("Có đường nối thiếu đích.");
      return;
    }
    stack.add(id);
    seen.add(id);
    if (
      n.kind === "Chờ" &&
      !/^[1-9]\d{0,8}\s+(phút|giờ|ngày)$/iu.test(n.value.trim())
    )
      errors.add(
        "Thời gian chờ phải là số nguyên dương kèm phút, giờ hoặc ngày.",
      );
    if (!n.value.trim()) errors.add("Thiếu cấu hình ở " + n.kind);
    if (n.kind === "Khung giờ") {
      const parts = n.value.match(/(?:[01]\d|2[0-3]):[0-5]\d/g);
      if (!parts || parts.length !== 2 || parts[0] >= parts[1])
        errors.add("Khung giờ chưa hợp lệ.");
      else timed = true;
    }
    if (n.kind === "Email" && !timed)
      errors.add("Đặt Khung giờ trước Email trên từng nhánh.");
    if (
      branch(n.kind)
        ? n.next.length !== 2 || n.next[0] === n.next[1]
        : n.next.length > 1
    )
      errors.add("Kiểm tra hai nhánh của " + n.kind);
    for (const to of n.next) walk(to, timed);
    stack.delete(id);
  }
  if (g.length) walk(g[0].id, false);
  if (seen.size !== g.length)
    errors.add("Có khối chưa kết nối từ điểm bắt đầu.");
  return [...errors];
}
export function removeNode(g: FlowNode[], id: string) {
  const target = g.find((n) => n.id === id);
  if (!target || target.kind === "Bắt đầu" || target.next.length > 1)
    throw Error("Chỉ gỡ được khối có tối đa một đường ra.");
  return g
    .filter((n) => n.id !== id)
    .map((n) => ({
      ...n,
      next: n.next.flatMap((x) => (x === id ? target.next : [x])),
    }));
}
export function simulate(
  g: FlowNode[],
  event: "click" | "open" | "none",
  arm = 0,
) {
  const errors = checkGraph(g);
  if (errors.length) throw Error(errors.join(" "));
  const path: FlowNode[] = [];
  let n: FlowNode | undefined = g[0];
  while (n) {
    path.push(n);
    const index: number =
      n.kind === "Chia A/B"
        ? arm
        : n.kind === "Nếu / thì"
          ? Number(n.value === "Đã mở" ? event === "none" : event !== "click")
          : 0;
    const to: string | undefined = n.next[index];
    n = g.find((x) => x.id === to);
  }
  return path;
}
