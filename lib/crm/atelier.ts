import { z } from "zod";
import { list, isOpenTask, type DB, type Row, type Kind } from "./sales-model";
import { confirmed, days, plus, dues, sum, needsActivity } from "./sales-calc";

export const groupStage = (step: number) =>
  Math.min(3, Math.floor((step - 1) / 3));
export const phases = [
  "Tiếp nhận & kỹ thuật",
  "Báo giá & chốt",
  "Kho & hợp đồng",
  "Theo dõi đơn",
];

export function cashBands(
  today: string,
  weeks: number,
  items: { date: string; amount: number }[],
) {
  return Array.from({ length: weeks + 2 }, (_, i) => {
    const start = plus(today, 7 * (i - 1)),
      end = plus(start, 6);
    const contains = (date: string) =>
      i === 0
        ? date < today
        : i > weeks
          ? date >= start
          : date >= start && date <= end;
    return {
      start,
      end,
      contains,
      label: i === 0 ? "Quá hạn" : i > weeks ? "Sau kỳ" : "Tuần " + i,
      amount: sum(
        items.filter((x) => contains(x.date)),
        (x) => x.amount,
      ),
    };
  });
}

const phoneKey = (value: string) =>
  value.replace(/[ .()-]/g, "").replace(/^\+?84/, "0");
export function inputRows(text: string) {
  return text
    .trimEnd()
    .split(/\r?\n/)
    .filter((x) => x.trim())
    .map((line) => {
      const [name = "", phone = "", interest = "", ...extra] = line
        .split("\t")
        .map((s) => s.trim());
      return {
        name,
        phone: phoneKey(phone),
        interest,
        invalid:
          extra.length > 0 ||
          [name, interest].some((s) => /^[=+@-]/.test(s) || s.length > 150),
      };
    });
}
export function checkIntake(
  rows: ReturnType<typeof inputRows>,
  existing: string[],
) {
  const seen = new Set<string>(),
    known = new Set(existing.filter(Boolean).map(phoneKey));
  return rows.map((r) => {
    const bad =
      r.invalid ||
      !r.name ||
      !r.interest ||
      !/^0[235789]\d{8,9}$/.test(r.phone);
    const state = bad
      ? "Cần kiểm tra"
      : seen.has(r.phone)
        ? "Trùng trong lô"
        : known.has(r.phone)
          ? "Đã có hồ sơ"
          : "Sẵn sàng";
    if (!bad) seen.add(r.phone);
    return { ...r, state };
  });
}

type Program = {
  id: string;
  kind: Kind;
  label: string;
  next: string;
  match: (r: Row, day: string, db: DB) => boolean;
};
const group = (
  kind: Kind,
  items: [string, string, Program["match"]][],
): Program[] =>
  items.map(([label, next, match], i) => ({
    id: kind + "-" + (i + 1),
    kind,
    label,
    next,
    match,
  }));
const near = (r: Row, day: string, n: number) =>
  dues(r).some((p) => days(day, p.date) === n);
export const programs: Program[] = [
  ...group("lead", [
    ["Thiếu đầu mối", "Bổ sung liên hệ", (r) => !r.phone && !r.email],
    ["Chưa có Sale", "Chọn người nhận", (r) => !r.rep],
    ["Lead trong ngày", "Kiểm tra nguồn", (r, d) => r.date === d],
  ]),
  ...group("customer", [
    ["Thiếu điện thoại", "Bổ sung hồ sơ", (r) => !r.phone],
    ["Thiếu khu vực", "Xác định địa bàn", (r) => !r.city],
    [
      "Chưa có liên hệ",
      "Thêm đầu mối",
      (r, _, db) => !list(db, "contact").some((c) => c.customer === r.id),
    ],
  ]),
  ...group("deal", [
    [
      "Không có việc sắp tới",
      "Đặt lịch chăm sóc",
      (r, d, db) => needsActivity(db, r, d),
    ],
    [
      "Cần phương án kỹ thuật",
      "Giao kỹ thuật",
      (r) => r.status === "Đang mở" && r.step === 3,
    ],
    [
      "Cần báo giá",
      "Lập bản nháp",
      (r) => r.status === "Đang mở" && r.step === 4,
    ],
    [
      "Kiểm tồn trước hợp đồng",
      "Kiểm tra khả dụng",
      (r) => r.status === "Đang mở" && r.step === 7,
    ],
    [
      "Chuẩn bị hợp đồng",
      "Kiểm tra điều khoản",
      (r) => r.status === "Đang mở" && r.step === 8,
    ],
    [
      "Chờ xác nhận đơn",
      "Đối chiếu chứng từ",
      (r) => r.status === "Đang mở" && r.step === 9,
    ],
  ]),
  ...group("quote", [
    ["Báo giá chờ duyệt", "Mở hàng chờ", (r) => r.status === "Chờ duyệt"],
    [
      "Đã gửi hơn 5 ngày",
      "Nhắc phản hồi",
      (r, d) => r.status === "Đã gửi" && !!r.sent && days(r.sent, d) > 5,
    ],
    [
      "Báo giá hết hạn hôm nay",
      "Xem lại hiệu lực",
      (r, d) => r.status === "Đã gửi" && r.until === d,
    ],
    [
      "Báo giá đã đồng ý",
      "Kiểm tra đơn liên quan",
      (r) => r.status === "Đồng ý",
    ],
  ]),
  ...group("order", [
    ["Còn 3 ngày đến hạn", "Soạn lời nhắc", (r, d) => near(r, d, 3)],
    ["Đến hạn hôm nay", "Đối soát trước khi thu", (r, d) => near(r, d, 0)],
    ["Quá hạn lần đầu 1 ngày", "Đặt lịch gọi", (r, d) => near(r, d, -1)],
    [
      "Quá hạn trên 15 ngày",
      "Báo quản lý",
      (r, d) => dues(r).some((p) => days(p.date, d) > 15),
    ],
    [
      "Đơn chưa giao đủ",
      "Kiểm tra tiến độ",
      (r) => confirmed(r) && r.status !== "Đã giao",
    ],
    [
      "Đã giao còn nợ",
      "Xác nhận lịch thu",
      (r) => r.status === "Đã giao" && dues(r).length > 0,
    ],
    [
      "Đã giao hết nợ",
      "Hẹn hậu mãi",
      (r) => r.status === "Đã giao" && !dues(r).length,
    ],
  ]),
  ...group("activity", [
    [
      "Việc đã trễ",
      "Hẹn lại và ghi lý do",
      (r, d) => isOpenTask(r) && r.date < d,
    ],
    [
      "Việc đến hạn",
      "Mở lịch hôm nay",
      (r, d) => isOpenTask(r) && r.date === d,
    ],
    [
      "Lịch ngày mai",
      "Chuẩn bị hồ sơ",
      (r, d) => isOpenTask(r) && r.date === plus(d, 1),
    ],
  ]),
];
export function ruleCandidates(rule: Program, db: DB, day: string) {
  return list(db, rule.kind).filter((r) => r.active && rule.match(r, day, db));
}

export const teams: { id: "A" | "B" | "C"; name: string; skill: string }[] = [
  { id: "A", name: "Minh Phúc", skill: "Lắp đặt" },
  { id: "B", name: "Đức Hải", skill: "Cả hai" },
  { id: "C", name: "An Bình", skill: "Bảo hành" },
];
export const checklist = [
  "Kiểm tra kính và ray trượt",
  "Căn chỉnh phụ kiện và gioăng",
  "Thử đóng mở 20 lần",
];
const jobSchema = z.strictObject({
  id: z.string().regex(/^BH-\d{3,6}$/),
  name: z.string().trim().min(1).max(80),
  team: z.enum(["A", "B", "C"]),
  day: z.iso.date(),
  start: z.number().int().min(8).max(16),
  kind: z.enum(["Lắp đặt", "Bảo hành"]),
  checks: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
  signed: z.boolean(),
  note: z.string().max(300),
});
export type Job = z.infer<typeof jobSchema>;
const boardSchema = z.strictObject({
  jobs: z.array(jobSchema).max(500),
  revision: z.number().int().nonnegative(),
  log: z.array(z.string().max(200)).max(100),
});
export type Board = z.infer<typeof boardSchema>;
export function initialBoard(day: string): Board {
  return {
    revision: 0,
    log: [],
    jobs: [
      "Villa Tây Hồ",
      "Nhà phố An Bình",
      "Căn hộ Sông Hồng",
      "Showroom Kim Long",
      "Biệt thự Đông Anh",
      "Văn phòng Hải Đăng",
      "Nhà vườn Nam An",
      "Căn hộ Minh Khai",
    ].map((name, i) => ({
      id: "BH-" + (101 + i),
      name,
      team: i % 3 === 0 ? "A" : i % 3 === 1 ? "B" : "C",
      kind: i % 3 === 2 ? "Bảo hành" : "Lắp đặt",
      day: plus(day, Math.floor(i / 6)),
      start: i < 3 ? 8 : i < 6 ? 13 : 10,
      checks: [false, false, false],
      signed: false,
      note: "",
    })),
  };
}
export function slotProblem(board: Board, job: Job) {
  if (!jobSchema.safeParse(job).success)
    return "Kiểm tra tên, ngày và giờ làm từ 8 đến 18 giờ.";
  const team = teams.find((t) => t.id === job.team);
  if (!team || (team.skill !== "Cả hai" && team.skill !== job.kind))
    return "Đội chưa có kỹ năng phù hợp.";
  if (
    board.jobs.some(
      (j) =>
        j.id !== job.id &&
        j.day === job.day &&
        j.team === job.team &&
        Math.abs(j.start - job.start) < 2,
    )
  )
    return "Trùng lịch đội thợ trong ca 2 giờ.";
  if (job.signed && !job.checks.every(Boolean))
    return "Hoàn tất bảng kiểm trước khi ký.";
  return "";
}
export function parseBoard(raw: string) {
  try {
    const board = boardSchema.parse(JSON.parse(raw));
    return !board.jobs.length ||
      new Set(board.jobs.map((j) => j.id)).size !== board.jobs.length ||
      board.jobs.some((j) => slotProblem(board, j))
      ? null
      : board;
  } catch {
    return null;
  }
}
export function move(board: Board, job: Job): Board {
  const prior = board.jobs.find((j) => j.id === job.id);
  if (prior?.signed) throw Error("Phiếu đã ký, hãy mở phiếu bảo hành mới.");
  const problem = slotProblem(board, job);
  if (problem) throw Error(problem);
  const jobs = prior
    ? board.jobs.map((j) => (j.id === job.id ? job : j))
    : [...board.jobs, job];
  if (jobs.length > 500) throw Error("Đã đủ 500 phiếu.");
  return {
    jobs,
    revision: board.revision + 1,
    log: [
      job.id +
        " · " +
        (job.signed ? "Đã ký" : prior ? "Cập nhật" : "Tạo phiếu") +
        " · " +
        job.day +
        " " +
        job.start +
        "h · Đội " +
        job.team,
      ...board.log,
    ].slice(0, 100),
  };
}
export function saveBoard(before: Board, raw: string | null, next: Board) {
  if (
    (raw === null ? 0 : parseBoard(raw)?.revision) !== before.revision ||
    next.revision !== before.revision + 1
  )
    throw Error("Lịch đã đổi hoặc không đọc được. Tải lại trước khi lưu.");
  return next;
}
