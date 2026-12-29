export const APP_NAME = "Mail";
export const mailTitle = APP_NAME + " · VinaKIN";
export const preferenceKey = "vk.mail.sample.v1";
export const apps = [
  {
    id: "home",
    label: "Bàn Làm Việc · VinaKIN",
    file: "home.html",
    path: "/home",
    color: "#255ee0",
  },
  {
    id: "chat",
    label: "VINAKIN CHAT",
    file: "chat.html",
    path: "/crm/chat",
    color: "#1666ec",
  },
  {
    id: "sales",
    label: "CRM Kinh doanh",
    file: "business.html#crm-workspace",
    path: "/crm/workspace",
    color: "#ed7119",
  },
  {
    id: "marketing",
    label: "CRM Marketing",
    file: "marketing-v10.html",
    path: "/marketing-v10.html",
    color: "#d43d78",
  },
  {
    id: "work",
    label: "Workflow",
    file: "workflow.html",
    path: "/workflow",
    color: "#8351d9",
  },
  {
    id: "people",
    label: "Nhân sự",
    file: "hr.html",
    path: "/hr",
    color: "#008a78",
  },
  {
    id: "settings",
    label: "Thiết lập hệ thống",
    file: "settings.html",
    path: "/settings",
    color: "#465774",
  },
] as const;
export type AppId = (typeof apps)[number]["id"];
export const settings = [
  ["general", "Chung", 4],
  ["account", "Tài khoản", 4],
  ["signature", "Chữ ký", 4],
  ["filters", "Quản lý bộ lọc", 5],
  ["storage", "Quản lý bộ nhớ", 5],
  ["templates", "Quản lý mẫu thư", 5],
  ["bulk-mail", "Quản lý gửi thư hàng loạt", 6],
  ["groups", "Quản lý nhóm liên hệ", 5],
  ["shortcut", "Phím tắt", 4],
] as const;
export const categories = [
  "Thư chính",
  "Thông báo",
  "Quảng cáo",
  "Mạng xã hội",
] as const;
export const boxes = {
  inbox: "Hộp thư đến",
  drafts: "Nháp",
  sent: "Đã gửi",
  starred: "Có gắn dấu sao",
  important: "Quan trọng",
  all: "Tất cả thư",
  archive: "Lưu trữ",
  spam: "Thư rác",
  trash: "Thùng rác",
} as const;
export type Box = keyof typeof boxes;
export const quickOrder = [
  "unified",
  "inbox",
  "starred",
  "drafts",
  "all",
  "important",
  "sent",
  "archive",
  "spam",
  "trash",
] as const;
export type Quick = (typeof quickOrder)[number];
export const primaryCount = 4;
