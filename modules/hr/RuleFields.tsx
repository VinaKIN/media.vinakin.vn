import type { Options } from "./attendance-options";
import type { Policy } from "./types";
export const captions: Record<keyof Options, string> = {
  register: "Đăng ký ca",
  detail: "Xem bảng công chi tiết của mình",
  roster: "Xem lịch ca",
  remoteMode: "Chấm khi làm từ xa",
  refresh: "Cập nhật bảng chi tiết khi mở",
  refreshAt: "Giờ cập nhật dự kiến",
  trip: "Căn cứ tính công tác",
  partialShift: "Khi làm chưa đủ ca",
  workedHoliday: "Ngày lễ có đi làm",
  paidHoliday: "Hưởng công ngày lễ không đi làm",
  minRest: "Kiểm tra thời gian nghỉ giữa hai ca",
  restHours: "Nghỉ tối thiểu (giờ)",
  restMode: "Khi nghỉ chưa đủ",
  remind: "Nhắc chấm công",
  before: "Trước giờ vào (phút)",
  after: "Sau giờ ra (phút)",
  channel: "Kênh nhắc",
  notifyShift: "Báo khi phân ca hoặc đổi ca",
  flex: "Cho dịch giờ vào và làm bù trong ngày",
  flexMinutes: "Tối đa (phút)",
  standard: "Cách tính công chuẩn",
  excludeHolidays: "Trừ ngày lễ khỏi công chuẩn",
  partialMonth: "Người làm chưa đủ tháng",
  warnStandard: "Cảnh báo khi phân ca vượt công chuẩn",
  targets: "Mức riêng",
  autoCreate: "Tự tạo bảng khi mở kỳ",
  layouts: "Cột bảng công",
  machines: "Máy chấm công",
  web: "Trên web",
  phone: "Trên điện thoại",
  methods: "Xác thực bổ sung",
  combine: "Kết hợp phương thức",
  failure: "Không đạt điều kiện",
  qrCodes: "QR theo điểm",
  tablet: "Máy tính bảng dùng chung",
  tabletSite: "Điểm đặt",
};
export const choices: Partial<Record<keyof Options, Record<string, string>>> = {
  remoteMode: { gps: "GPS và ảnh trực tiếp", review: "GPS, ảnh và quản lý xác nhận" },
  trip: { both: "Đơn đã duyệt và mốc thực tế", request: "Theo đơn công tác đã duyệt" },
  partialShift: { minutes: "Theo số giờ thực tế", half: "Tính nửa công" },
  workedHoliday: {
    work: "Chỉ công làm theo hệ số",
    both: "Công nghỉ lễ và công làm theo hệ số",
    remaining: "Công nghỉ phần còn lại và công làm theo hệ số",
  },
  restMode: { warn: "Cảnh báo", block: "Chặn phân ca" },
  channel: { bell: "Chuông thông báo", chat: "VINAKIN CHAT · Mô phỏng" },
  standard: { calendar: "Tự động theo lịch", manual: "Nhập tay" },
  partialMonth: { actual: "Theo công thực tế", fixed: "Công chuẩn trừ nghỉ không lương" },
  combine: { all: "Đạt tất cả", any: "Đạt ít nhất một" },
  failure: { review: "Chuyển quản lý duyệt", block: "Chặn mốc không hợp lệ" },
};
export type TabProps = {
  options: Options;
  policy: Policy;
  unit: string;
  from: string;
  patch?: (v: Partial<Options>) => void;
  edit?: (v: Partial<Policy>) => void;
};
export function Toggle({ title, value, on }: { title: string; value: boolean; on?: (v: boolean) => void }) {
  return (
    <label className="h-check">
      <input type="checkbox" checked={value} disabled={!on} onChange={(e) => on?.(e.target.checked)} />
      {title}
    </label>
  );
}
export function control({ options: o, patch }: TabProps) {
  return function renderField(k: keyof Options, max = 720, min = 0) {
    const val = o[k],
      opts = choices[k];
    if (typeof val === "boolean")
      return <Toggle title={captions[k]} value={val} on={patch ? (v) => patch({ [k]: v }) : undefined} />;
    return (
      <label>
        {captions[k]} *
        {opts ? (
          <select disabled={!patch} value={String(val)} onChange={(e) => patch?.({ [k]: e.target.value })}>
            {Object.entries(opts).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          <input
            required
            disabled={!patch}
            type={typeof val === "number" ? "number" : "time"}
            min={min}
            max={max}
            value={String(val)}
            onChange={(e) =>
              patch?.({ [k]: typeof val === "number" ? Number(e.target.value) : e.target.value })
            }
          />
        )}
      </label>
    );
  };
}
