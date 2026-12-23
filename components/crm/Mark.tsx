import {
  CalendarDays,
  ChartColumn,
  Clock3,
  FileText,
  ListChecks,
  Package,
  Target,
  TrendingUp,
  TriangleAlert,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// Trang trí của nền sáng (app/light.css). Nền tối và bản in không hiện.
const marks: [RegExp, LucideIcon, boolean?][] = [
  [/12 tháng|nhịp mua|thống kê/i, ChartColumn],
  [/tuổi nợ|quá hạn/i, Clock3, true],
  [/lũy kế|theo loại/i, TrendingUp],
  [/cơ hội/i, Target],
  [/nhân viên|liên hệ|liên lạc|khách hàng/i, Users],
  [/loại hàng|hàng hóa/i, Package],
  [/tồn kho|cảnh báo/i, TriangleAlert, true],
  [/dự kiến thu|công nợ|thanh toán|giá/i, Wallet],
  [/đơn/i, FileText],
  [/lịch|sắp tới/i, CalendarDays, true],
  [/duyệt|việc|hoạt động/i, ListChecks],
];

/** Ô biểu tượng hai tông trước tiêu đề khối, chọn theo nội dung tiêu đề. */
export function Mark({ of }: { of: string }) {
  const [, Icon, alert] = marks.find(([rule]) => rule.test(of)) ?? [
    0,
    FileText,
  ];
  return (
    <span className="sx-mark" data-alert={alert || undefined} aria-hidden>
      <Icon size={17} />
    </span>
  );
}

/** Màu cố định theo tên: cùng một khách luôn cùng màu. */
export const hueOf = (name: string) =>
  [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 8;

export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  if (!words[0] || name === "—") return null;
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (
    <span className="sx-avatar" data-hue={hueOf(name)} aria-hidden>
      {(words[0][0] + last).toUpperCase()}
    </span>
  );
}
