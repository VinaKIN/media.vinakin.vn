import {
  BookOpenCheck,
  ChartNoAxesCombined,
  Wallet,
  CalendarDays,
  PanelsTopLeft,
  MousePointer2,
  Images,
  FileInput,
  Mail,
  Send,
  Speech,
  Workflow,
  Megaphone,
  Link,
  Inbox,
  UsersRound,
  Contact,
  Gauge,
  BrainCircuit,
  Bot,
  Settings,
  FilePenLine,
} from "lucide-react";
import type { Marketing, Task } from "../suite";
import type { Seat, Ticket } from "../operations";
export const icons = {
  "Bắt đầu sử dụng": BookOpenCheck,
  "Báo cáo": ChartNoAxesCombined,
  "Chi phí": Wallet,
  "Studio nội dung": FilePenLine,
  "Lịch đăng": CalendarDays,
  "Landing page": PanelsTopLeft,
  Form: FileInput,
  Banner: Images,
  CTA: MousePointer2,
  "Chiến dịch": Megaphone,
  Email: Mail,
  "Zalo ZNS": Send,
  "SMS Brandname": Speech,
  Workflow,
  "URL tracking": Link,
  "Hộp thư": Inbox,
  "Liên hệ": Contact,
  "Nhóm liên hệ": UsersRound,
  "Điểm tiềm năng": Gauge,
  "Tri thức AI": BrainCircuit,
  "Trung tâm Chatbot": Bot,
  "Cài đặt": Settings,
};
export type Tool = keyof typeof icons;
export function isTool(name: string): name is Tool {
  return Object.hasOwn(icons, name);
}
export const tools = Object.keys(icons).filter(isTool);
export type Destination =
  | Tool
  | "Dashboard"
  | "Lead Data"
  | "CRM Kinh doanh"
  | "Trung tâm kết nối"
  | "GERTIO"
  | "ROMADIO";
export const areas: [string, Destination[]][] = [
  ["00 · Điều hành", ["Dashboard", "Báo cáo", "Chi phí", "Bắt đầu sử dụng"]],
  [
    "01 · Quản lý nội dung",
    ["Studio nội dung", "Lịch đăng", "Landing page", "Form", "Banner", "CTA"],
  ],
  [
    "02 · Phân phối & CSKH",
    [
      "Chiến dịch",
      "Email",
      "Zalo ZNS",
      "SMS Brandname",
      "Workflow",
      "URL tracking",
    ],
  ],
  [
    "03 · Lead Data",
    [
      "Hộp thư",
      "Lead Data",
      "Liên hệ",
      "Nhóm liên hệ",
      "Điểm tiềm năng",
      "CRM Kinh doanh",
    ],
  ],
  ["Cổng đại lý", ["GERTIO", "ROMADIO"]],
  [
    "Hệ thống",
    ["Tri thức AI", "Trung tâm kết nối", "Trung tâm Chatbot", "Cài đặt"],
  ],
];
export type Ctx = {
  reportScope?: {campaign: string; days:number};
  m: Marketing;
  seat: Seat;
  now: number;
  tickets: Ticket[];
  act: (task: Task) => Promise<boolean>;
  go: (p: Destination) => void;
  pick: (t: Ticket) => void;
  cid: string;
  setCid: (id: string) => void;
  clock: () => void;
  canExport: boolean;
};
export const val = (d: FormData, n: string) => String(d.get(n) ?? "").trim();
export const amount = (v: number) =>
  v.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
export function options(list: readonly string[]) {
  return list.map((n) => <option key={n}>{n}</option>);
}
export function Clock({ ctx }: { ctx: Ctx }) {
  return ctx.seat === "Giám đốc" ? (
    <button
      className="btn"
      onClick={ctx.clock}
      title="Tăng đồng hồ chung của phòng thử, gồm cả hạn tiếp nhận"
    >
      +31 phút thử
    </button>
  ) : (
    <small>Giám đốc có thể tăng giờ thử.</small>
  );
}
export const nameOf = (m: Marketing, id: string) =>
  m.campaigns.find((c) => c.id === id)!.name;
export function todo(m: Marketing): [Tool, number, string][] {
  return [
    [
      "Studio nội dung",
      m.posts.filter((p) => p.status === "Chờ duyệt").length,
      "bài chờ duyệt",
    ],
    [
      "Hộp thư",
      m.threads.filter(
        (x) =>
          x.messages.filter((y) => y.dir !== "Nội bộ").at(-1)?.dir === "Khách",
      ).length,
      "hội thoại chờ trả lời",
    ],
    [
      "Workflow",
      m.jobs.filter((j) => j.status === "Hết thời gian").length,
      "lượt chờ hết hạn",
    ],
  ];
}
