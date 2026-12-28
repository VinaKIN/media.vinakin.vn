import {
  answerDue,
  answerText,
  noContact,
  callsOff,
} from "../../../lib/crm/web-view";
import { demoNow } from "../../../lib/group/demo";
import { labels as personal } from "../../../lib/group/chat-prefs";
import {
  hasOutside,
  isOutside,
  type Message,
  type Room,
} from "../../../lib/group/chat-rooms";
import { norm } from "../../../lib/crm/relations";
import type { DB, Row } from "../../../lib/crm/sales-model";
import { stats } from "../../../lib/crm/sales-calc";
import { day, compact, type Report } from "./overview";
import type { Thread } from "./inbox";

export const sections = ["Tất cả", "Chưa đọc", "Nhóm", "Phân loại"] as const;
export const labels = [
  "Khách hàng",
  "Đại lý",
  "Công trình",
  "Nội bộ",
  "Đơn hàng",
  "Cần trả lời",
  "Chờ duyệt",
  "Nhắc tôi",
  "Đã ghim",
  "Đã lưu",
  "Ưu tiên",
  "Trả lời sau",
] as const;
export type Filter = (typeof labels)[number];
// A read receipt, an internal discussion or an attachment preview is not an answer.
export function awaiting(room: Room, messages: Message[]) {
  const last = messages.findLast((m) => !m.internal && !m.recalled);
  return last && isOutside(room, last.by) ? last : undefined;
}
export function roomLabels(t: Thread): Filter[] {
  const r = t.room,
    flags: Filter[] = [];
  const preference = personal.find((p) => p.id === t.personal);
  if (preference) flags.push(preference.name);
  if (!hasOutside(r)) flags.push("Nội bộ");
  if (r.kind === "project" || r.link?.kind === "project")
    flags.push("Công trình");
  if (r.link?.kind === "order") flags.push("Đơn hàng");
  if (r.members.some((m) => m.outside && m.id.startsWith("dl-")))
    flags.push("Đại lý");
  if (
    r.link?.kind === "customer" ||
    r.members.some((m) => m.outside && !m.id.startsWith("dl-"))
  )
    flags.push("Khách hàng");
  if (awaiting(r, t.messages)) flags.push("Cần trả lời");
  if (
    t.messages.some(
      (m) => !m.recalled && m.part?.kind === "ask" && m.part.state === "wait",
    )
  )
    flags.push("Chờ duyệt");
  if (t.mentioned) flags.push("Nhắc tôi");
  if (t.pinned) flags.push("Đã ghim");
  return flags;
}
export function matchRoom(
  t: Thread,
  q: string,
  tab: string,
  filters: Filter[],
  archived: string[],
) {
  const saved = archived.includes(t.room.id);
  if (saved !== (tab === "Phân loại" && filters.includes("Đã lưu")))
    return false;
  if (tab === "Chưa đọc" && !t.unread) return false;
  if (tab === "Nhóm" && t.room.kind === "direct") return false;
  const flags = roomLabels(t);
  if (
    tab === "Phân loại" &&
    filters.some((f) => f !== "Đã lưu" && !flags.includes(f))
  )
    return false;
  return (
    !q.trim() ||
    norm(
      [
        t.name,
        t.room.link?.id,
        ...t.messages.filter((m) => !m.recalled).map((m) => m.text),
      ].join(" "),
    ).includes(norm(q.trim()))
  );
}
export function customerOf(db: DB, t: Thread) {
  const ref = t.room.link;
  if (!ref || ref.kind === "project") return;
  const row = db[ref.id];
  if (!row || row.kind !== ref.kind) return;
  const client = row.kind === "customer" ? row : db[row.customer ?? ""];
  return client?.kind === "customer" ? client : undefined;
}
export function customerStats(x: Report, client: Row) {
  const belongs = (r: Row) => r.customer === client.id;
  const orders = x.orders.filter(belongs);
  return {
    ...stats(orders, "", "9999", day),
    deals: x.deals.filter(belongs),
    tasks: x.tasks.filter(belongs),
    quotes: x.quotes.filter(belongs),
    orders,
  };
}

const primary = {
  AI: "Tóm tắt hội thoại",
  KinhDoanh: "Cơ hội và báo giá",
  Marketing: "Nguồn khách",
  KyThuat: "Kiểm tra bản vẽ",
  CongTrinh: "Phương án công trình",
  Kho: "Đơn hàng và giao nhận",
  CongNo: "Khoản phải thu",
  NhanSu: "Đầu mối trong nhóm",
  CongViec: "Việc cần theo dõi",
  CSKH: "Soạn nháp trả lời",
  GiamDoc: "Tổng hợp điều hành",
};
// Hai lệnh tắt nghiệp vụ dùng chung bộ xử lý nội bộ của AI và Công nợ.
export const assistants = {...primary, KeToan:"Đối chiếu khoản thu", QuanTri:"Hướng dẫn kiểm tra quyền"};
export type Agent = keyof typeof assistants;
export const agents = Object.keys(primary).filter((key):key is keyof typeof primary=>Object.hasOwn(primary,key));
export const commands = Object.keys(assistants).filter((key):key is Agent=>Object.hasOwn(assistants,key));
export function findAgent(text: string) {
  for (const word of text.split(/\s+/)) {
    const agent = commands.find(
      (a) => word.toLowerCase() === "@" + a.toLowerCase(),
    );
    if (agent) return agent;
  }
}
export function advise(
  agent: Agent,
  question: string,
  t: Thread,
  db: DB,
  x: Report,
) {
  const c = customerOf(db, t),
    s = c && customerStats(x, c);
  const messages = t.messages.filter((m) => !m.recalled);
  const todo = t.room.todos.filter((w) => !w.done);
  const waiting = awaiting(t.room, messages);
  const absent =
    "Phòng này chưa liên kết khách hàng có thể xem. Mở Hồ sơ để tìm hoặc tạo nhóm từ hồ sơ.";
  if (
    /gia von|luong|cccd|mat khau|ngan hang|dien thoai|email|chiet khau/.test(
      norm(question).replaceAll("-", " "),
    )
  )
    return "Yêu cầu nằm ngoài phạm vi trợ lý.";
  if (agent === "CSKH" && c && noContact(c))
    return "Khách đã rút đồng ý liên hệ. Không soạn tin chăm sóc.";
  switch (agent) {
    case "CSKH":
      return /hen|showroom|lich/.test(norm(question).replaceAll("-", " "))
        ? "Chào anh/chị, anh/chị muốn ghé showroom ở khu vực nào và vào thời gian nào để em hỗ trợ ạ?"
        : /bao hanh|su co/.test(norm(question).replaceAll("-", " "))
          ? "Chào anh/chị, anh/chị cho em xin mã đơn và mô tả tình trạng để bộ phận hỗ trợ kiểm tra nhé."
          : "Chào anh/chị, anh/chị quan tâm dòng sản phẩm nào và công trình ở khu vực nào để em tư vấn phù hợp ạ?";
    case "KinhDoanh":
      return s
        ? s.deals.length +
            " cơ hội mở · " +
            s.quotes.length +
            " báo giá. " +
            (s.deals.length
              ? "Kiểm tra lịch liên hệ tiếp theo."
              : "Xác định nhu cầu trước khi tạo cơ hội.")
        : absent;
    case "QuanTri":
      return "Mở Thiết lập → Kết nối và tích hợp → Phân quyền địa bàn. Kiểm tra từng cặp miền và thương hiệu, ngày hết hạn và danh sách chờ duyệt.";
    case "KeToan":
    case "CongNo":
      return s
        ? "Còn thu " +
            compact(s.debt) +
            " · Quá hạn " +
            compact(s.late) +
            ". Đối chiếu với phiếu thu trước khi nhắc khách."
        : absent;
    case "Kho":
      return s
        ? s.orders.length
          ? "Đơn đã xác nhận · " +
            s.orders
              .slice(0, 3)
              .map((r) => r.id + " · " + r.status)
              .join(", ") +
            ". Kiểm tra tồn trước khi hẹn giao."
          : "Chưa có đơn đã xác nhận."
        : absent;
    case "Marketing":
      return c
        ? "Nguồn khách · " +
            (c.source || "Chưa ghi nhận") +
            ". Kiểm tra đồng ý trước khi gửi tin quảng bá."
        : absent;
    case "KyThuat":
    case "CongTrinh": {
      const files = messages.flatMap((m) =>
        m.part?.kind === "files" ? m.part.files : [],
      );
      return (
        (t.project ? t.project.name + " · " + t.project.brand + ". " : "") +
        files.length +
        " tệp trong hội thoại. Đối chiếu phiên bản, kích thước và màu khung với kỹ thuật. Chưa phân tích nội dung tệp."
      );
    }
    case "NhanSu":
      return (
        t.room.members.filter((m) => !isOutside(t.room, m.id)).length +
        " thành viên nội bộ. Dùng @ để nhắc đồng nghiệp trong phòng."
      );
    case "CongViec":
      return (
        todo.length +
        " việc nhóm chưa xong" +
        (s ? " · " + s.tasks.length + " lịch chăm sóc còn mở" : "") +
        ". " +
        (waiting
          ? "Ưu tiên phản hồi khách."
          : todo.length
            ? "Kiểm tra hạn của từng việc."
            : "Ghi nhận lịch liên hệ tiếp theo.")
      );
    case "GiamDoc":
      return (
        "Trong phạm vi được xem · " +
        x.deals.length +
        " cơ hội mở, " +
        x.alerts.filter((a) => a.urgent).length +
        " mục ưu tiên. Xem Cần xử lý để đi tới từng hồ sơ."
      );
    case "AI":
      return (
        messages.length +
        " tin · " +
        todo.length +
        " việc đang mở · " +
        messages.filter(
          (m) => m.part?.kind === "ask" && m.part.state === "wait",
        ).length +
        " yêu cầu chờ duyệt. " +
        (waiting
          ? "Khách đang chờ phản hồi."
          : s && s.late
            ? "Có công nợ quá hạn."
            : todo.length
              ? "Kiểm tra việc chưa hoàn tất."
              : "Chưa thấy tin khách đang chờ.")
      );
  }
}
export function attentionRows(db: DB, x: Report) {
  return x.alerts.flatMap((a) => {
    const row = a.row;
    if (row.kind === "activity" && callsOff(db, row)) return [];
    if (row.kind !== "lead") return [a];
    if (noContact(row) || !row.active || row.web?.responded) return [];
    if (!row.web) return [a];
    const due = answerDue(db, row, demoNow);
    if (due === undefined) return [];
    return [
      {
        ...a,
        title:
          (row.rep ? "" : "Chưa phân công · ") +
          (row.source || row.web.source) +
          " · " +
          answerText(db, row, demoNow),
        kind: due < 0 ? "Quá hạn phản hồi" : a.kind,
        urgent: due < 0 || !row.rep,
      },
    ];
  });
}
