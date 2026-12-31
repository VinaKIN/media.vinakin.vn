import { slotSchema, checkAssignment } from "./dispatch";
import { z } from "zod";
import type { Book } from "../../logic/model";
import type { Lab } from "./model";
import {
  detailSchema,
  groups,
  groupNames,
  route,
  reviewer,
  canSee,
} from "./proposals";
export { requestPath, reviewer, canSee } from "./proposals";

const key = z.string().trim().min(1).max(96);
const source = z.string().max(36);
const event = z.object({
  by: key,
  on: z.iso.date(),
  text: z.string().max(340),
});
const base = {
  id: key,
  title: key,
  source,
  createdBy: key,
  trail: z.array(event),
};
export const categories = [
  "Công tác",
  "Mua sắm",
  "Chi phí",
  "Thanh toán",
  "Tự do",
] as const;
const request = z.object({
  ...base,
  category: z.enum(categories),
  detail: detailSchema.optional(),
  amount: z.number().int().nonnegative().safe(),
  note: z.string().trim().max(300),
  stage: z.number().int().min(0).max(3),
  status: z.enum(["draft", "sent", "returned", "refused", "done"]),
});
const job = z.object({
  ...base,
  project: key,
  slot: slotSchema.optional(),
  owner: key,
  watcher: z.string().max(50),
  due: z.iso.date(),
  repeat: z.enum(["none", "week", "month"]),
  stage: z.number().int().min(0).max(3),
});
export const planSchema = z.object({
  rev: z.number().int().nonnegative(),
  jobs: z.array(job),
  requests: z.array(request),
});
export type Plan = z.infer<typeof planSchema>;
export type Job = z.infer<typeof job>;
export type RequestItem = z.infer<typeof request>;
export type PlanAction =
  | ({ kind: "request"; draft: boolean; id?: string } & Pick<
      RequestItem,
      "title" | "source" | "category" | "amount" | "note" | "detail"
    >)
  | { kind: "approve"; id: string }
  | { kind: "return" | "refuse" | "comment"; id: string; note: string }
  | ({ kind: "job" } & Pick<
      Job,
      "title" | "project" | "owner" | "watcher" | "due" | "source" | "repeat" | "slot"
    >)
  | { kind: "reassign"; id: string; owner: string; reason: string }
  | { kind: "step"; id: string; stage: number }
  | { kind: "rework"; id: string; note: string };
export const approvers: Record<string, string> = {
  manager: "Trưởng bộ phận",
  accounting: "Kế toán",
  director: "Giám đốc",
};
export const seeJob = (j: Job, role: string) =>
  ["manager", "director", j.owner, j.watcher, j.createdBy].includes(role);
export function nextDate(date: string, repeat: Job["repeat"]) {
  const d = new Date(date);
  if (repeat === "week") d.setUTCDate(d.getUTCDate() + 7);
  if (repeat === "month") {
    const day = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth() + 2, 0);
    d.setUTCDate(Math.min(day, d.getUTCDate()));
  }
  return d.toISOString().slice(0, 10);
}
export function reorder(ids: string[], id: string, target: string) {
  const a = ids.indexOf(id),
    b = ids.indexOf(target);
  if (a < 0 || b < 0 || a === b) return ids;
  const next = ids.slice();
  next.splice(a, 1);
  next.splice(b, 0, id);
  return next;
}
export function advanceCard(
  from: number,
  to: number,
  allowed: boolean,
  confirm = false,
) {
  return !allowed || from + 1 !== to ? "blocked" : confirm ? "confirm" : "move";
}
export function initialPlan(today: string): Plan {
  const due = nextDate(today, "week"),
    createdBy = "NV000001";
  return planSchema.parse({
    rev: 0,
    jobs: [
      "Kiểm tra bản vẽ lắp đặt",
      "Đối chiếu phụ kiện trước khi giao",
      "Xác nhận lịch khảo sát",
      "Tổng hợp phản hồi khách hàng",
    ].map((title, i) => ({
      id: "CV-00" + (i + 1),
      title,
      createdBy: "manager",
      owner: i === 1 ? "VNK01" : createdBy,
      source: ["BG-001", "DH-051", "", ""][i],
      watcher: "",
      due: i ? due : today,
      project: i % 2 ? "Hỗ trợ bán hàng" : "Lắp đặt quý IV",
      repeat: i === 3 ? "week" : "none",
      stage: i,
      trail: [
        {
          on: today,
          by: "manager",
          text: [
            "Giao việc",
            "Đang thực hiện",
            "Đã trình duyệt",
            "Đã xác nhận",
          ][i],
        },
      ],
    })),
    requests: [
      {
        id: "DX-001",
        title: "Mua thước đo tại công trình",
        createdBy,
        category: "Mua sắm",
        amount: 820000,
        source: "BG-001",
        stage: 0,
        status: "sent",
        note: "Phục vụ đo kích thước",
        trail: [{ on: today, by: createdBy, text: "Đã gửi trưởng bộ phận" }],
      },
    ],
  });
}
function check(ok: unknown, why = "Bạn không phụ trách bước này."): asserts ok {
  if (!ok) throw Error(why);
}
export function changePlan(
  before: Plan,
  a: PlanAction,
  role: string,
  today: string,
  rev: number,
  b: Book,
  s: Lab,
) {
  check(before.rev === rev, "Dữ liệu đã đổi. Mở lại phiếu để xem bản mới.");
  const p = structuredClone(before),
    manager = role === "manager";
  const employee = (id: string) =>
    b.staff.some((m) => m.id === id && m.phase === 2);
  const ev = (text: string) => ({ text, by: role, on: today });
  const visible = (id: string) =>
    !id ||
    b.tasks.some(
      (t) => t.id === id && (manager || [t.tech, t.sales].includes(role)),
    ) ||
    s.orders.some((o) => o.id === id && (manager || o.sale === role));
  const addJob = (
    data: Pick<
      Job,
      "title" | "owner" | "project" | "watcher" | "source" | "repeat" | "due" | "slot"
    >,
    note: string,
  ) => {
    const id = "CV-" + String(p.jobs.length + 1).padStart(3, "0");
    p.jobs.unshift(
      job.parse({ ...data, id, stage: 0, createdBy: role, trail: [ev(note)] }),
    );
  };
  if (a.kind === "request") {
    check(employee(role) && visible(a.source));
    const i = p.requests.findIndex((r) => r.id === a.id),
      old = p.requests[i];
    check(
      !a.id ||
        (old &&
          old.createdBy === role &&
          ["draft", "returned"].includes(old.status)),
    );
    check(
      !old?.detail || a.detail,
      "Sửa phiếu có tệp hoặc người theo dõi tại Thông tin nhân sự.",
    );
    const r = request.parse({
      ...a,
      id: old?.id ?? "DX-" + String(p.requests.length + 1).padStart(3, "0"),
      createdBy: role,
      status: a.draft ? "draft" : "sent",
      stage: 0,
      trail: [
        ev(
          a.draft
            ? "Đã lưu nháp"
            : "Đã gửi " + approvers[a.detail?.direct ?? "manager"],
        ),
        ...(old?.trail ?? []),
      ],
    });
    check(
      a.draft || r.category === "Tự do" || r.amount > 0,
      "Nhập số tiền đề nghị lớn hơn 0.",
    );
    if (r.detail) {
      const { group, watchers, files, due, direct, recipient } = r.detail;
      check(
        groups[groupNames.indexOf(group)] === r.category,
        "Nhóm đề xuất không khớp.",
      );
      check(
        r.category === "Tự do" ? !!direct && !r.amount : !direct,
        "Chọn đúng đường duyệt. Chi phí phải theo cấp duyệt.",
      );
      check(
        watchers.every((w) => w !== role && employee(w)) &&
          new Set(watchers).size === watchers.length,
        "Kiểm tra người theo dõi.",
      );
      check(
        new Set(files.map((f) => f.digest)).size === files.length,
        "Tài liệu đính kèm bị trùng.",
      );
      check(
        a.draft || (recipient && r.note && (due || r.category === "Tự do")),
        "Nhập nơi nhận, mục đích và thời hạn.",
      );
    }
    if (old) p.requests[i] = r;
    else p.requests.unshift(r);
  } else if (a.kind === "comment") {
    const r = p.requests.find((x) => x.id === a.id);
    check(
      r &&
        r.status !== "draft" &&
        canSee(r, role) &&
        (employee(role) || Object.hasOwn(approvers, role)),
    );
    check(a.note.trim() && a.note.length <= 260, "Nhập nội dung thảo luận.");
    r.trail.unshift(ev("Thảo luận · " + a.note.trim()));
  } else if (a.kind === "job") {
    check(
      (manager || (employee(role) && a.owner === role)) &&
        employee(a.owner) &&
        (!a.watcher || employee(a.watcher)) &&
        visible(a.source),
    );
    check(a.due >= today, "Hạn việc mới phải từ hôm nay.");
    if (a.slot) {
      check(manager && a.repeat === "none");
      checkAssignment(b, p.jobs, a.due, a.slot, a.owner);
    }
    addJob(a, a.slot ? "Đã điều phối nhân lực" : "Đã giao việc");
  } else if (a.kind === "reassign") {
    const j = p.jobs.find(x => x.id === a.id);
    check(manager && j?.slot && j.stage < 2 && j.due >= today);
    check(j.owner !== a.owner && a.reason.trim() && a.reason.length <= 120, "Chọn người thay thế và ghi lý do.");
    checkAssignment(b, p.jobs, j.due, j.slot, a.owner, j.id);
    j.trail.unshift(ev("Đổi người · " + j.owner + " → " + a.owner + " · " + a.reason.trim()));
    j.owner = a.owner;
  } else if (a.kind === "step" || a.kind === "rework") {
    const t = p.jobs.find((j) => j.id === a.id);
    check(t && t.stage < 3);
    if (a.kind === "rework") {
      check(
        manager && t.stage === 2 && a.note.trim(),
        "Cần ghi lý do trả việc đang chờ duyệt.",
      );
      t.stage = 1;
      t.trail.unshift(ev("Yêu cầu làm lại · " + a.note));
    } else {
      check(
        advanceCard(
          t.stage,
          a.stage,
          t.stage === 2
            ? manager && t.owner !== role
            : manager || t.owner === role,
        ) !== "blocked",
      );
      t.stage = a.stage;
      t.trail.unshift(
        ev(["", "Bắt đầu", "Đã trình duyệt", "Đã xác nhận"][t.stage]),
      );
      if (t.stage === 3 && t.repeat !== "none")
        addJob({ ...t, due: nextDate(t.due, t.repeat) }, "Lặp từ " + t.id);
    }
  } else {
    const r = p.requests.find((x) => x.id === a.id);
    check(r && reviewer(r) === role && r.createdBy !== role);
    if (a.kind === "approve") {
      r.stage++;
      r.trail.unshift(ev("Đồng ý · " + approvers[role]));
      if (r.stage === route(r).length) {
        r.status = "done";
        addJob(
          {
            owner: r.createdBy,
            source: r.id,
            title: ("Thực hiện · " + r.title).slice(0, 96),
            due: today,
            project: "Sau phê duyệt",
            watcher: "",
            repeat: "none",
          },
          "Đề xuất " + r.id + " được duyệt",
        );
      }
    } else {
      check(
        a.note.trim() && a.note.length <= 260,
        "Cần nêu lý do để người gửi biết cách xử lý.",
      );
      r.status = a.kind === "return" ? "returned" : "refused";
      r.trail.unshift(
        ev(
          (r.status === "returned" ? "Cần bổ sung · " : "Từ chối · ") + a.note,
        ),
      );
    }
  }
  p.rev++;
  return planSchema.parse(p);
}
