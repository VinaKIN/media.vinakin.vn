import { initialLeave } from "../leave-options";
import { dayFromSerial, type Sheet } from "../../../shared/data/logic/sheet";
import { columns, fold, mapping } from "./import";
import { clock, dateAt, type Day } from "./calendar";
import { effective } from "./rules";
import type { ImportRow, Role, Book } from "../types";

export const sources = {
  CA_LAM_VIEC: "Danh mục ca",
  NHAN_VIEN: "Nhân viên",
  PHONG_BAN: "Đơn vị và tổ đội",
  CONG_TRINH: "Công trình",
  PHAN_CA: "Lịch phân ca",
  PHAN_CONG: "Phân công hạng mục",
  NGHI_PHEP: "Nghỉ phép và đơn từ",
  CONG_TAC: "Công tác",
  LAM_THEM: "Làm thêm",
  PHAN_BO_GIO: "Phân bổ giờ",
  CHAM_CONG: "Giờ Vào/Ra đối chiếu",
  DOI_CHIEU: "Đối chiếu công",
  LICH_BAO_CAO: "Lịch báo cáo",
  QUY_DINH: "Quy định mẫu",
  THIET_BI: "Kiểm tra thiết bị",
  SO_DU_PHEP: "Số dư phép đầu kỳ",
  OT_DAU_KY: "Giờ làm thêm đầu kỳ",
  NGAY_LE: "Ngày lễ",
  LOAI_NGHI: "Loại nghỉ",
  TRE_SOM: "Đi trễ hoặc về sớm",
  CAP_NHAT_CONG: "Đơn cập nhật công",
  DOI_CA: "Đổi ca",
  TU_XA: "Làm từ xa",
  COT_CONG: "Cột tùy chỉnh bảng công",
  MA_CHAM: "Mã chấm công",
};
export type Source = keyof typeof sources;
export const sourceKeys = Object.keys(sources) as Source[];
export const titles: Record<string, string> = {
  ...columns,
  year: "Năm",
  month: "Tháng (yyyy-mm)",
  hours: "Số giờ",
  substitute: "Ngày nghỉ bù",
  holidayName: "Tên ngày lễ",
  leaveName: "Tên loại nghỉ",
  pay: "Tỷ lệ hưởng (%)",
  peer: "Mã đồng nghiệp",
  sheet: "Loại bảng",
  formula: "Biểu thức",
  label: "Tiêu đề cột",
  employee: "Mã nhân viên",
  day: "Ngày",
  start: "Giờ bắt đầu",
  end: "Giờ kết thúc",
  lunch: "Nghỉ trưa",
  resume: "Vào chiều",
  sat: "Kết thúc thứ Bảy",
  site: "Loại điểm",
  project: "Mã công trình",
  item: "Hạng mục",
  activity: "Công việc",
  result: "Kết quả",
  planned: "Giờ kế hoạch",
  from: "Từ ngày",
  to: "Đến ngày",
  kind: "Loại đơn",
  half: "Buổi",
  reason: "Lý do",
  amount: "Dự toán",
  advance: "Tạm ứng",
  members: "Mã thành viên",
  radius: "Bán kính (m)",
  address: "Địa chỉ",
  lat: "Vĩ độ",
  lng: "Kinh độ",
  qr: "Mã QR",
  customer: "Mã khách",
  order: "Mã đơn hàng",
  contact: "Phụ trách",
  note: "Ghi chú",
  device: "Trạng thái thiết bị",
  report: "Báo cáo",
  frequency: "Tần suất",
  recipient: "Vai trò nhận",
  time: "Giờ gửi",
  handover: "Mã người nhận bàn giao",
  tasks: "Việc bàn giao",
  holiday: "Ngày nghỉ lễ",
  tolerance: "Phút cho phép",
  annual: "Phép năm",
  standard: "Công chuẩn",
  accuracy: "Sai số GPS tối đa (m)",
  vpRadius: "Bán kính văn phòng (m)",
  khoRadius: "Bán kính kho xưởng (m)",
  ctRadius: "Bán kính công trình (m)",
  weekday: "Ngày thường (%)",
  rest: "Ngày nghỉ (%)",
  holidayRate: "Ngày lễ (%)",
  longAbsence: "Vắng dài ngày",
  remote: "Làm từ xa (Có/Không)",
  outside: "Ngoài khung giờ (Có/Không)",
};
const pairs = "employee code day start end note";
const request = "id employee from to reason";
const definitions: Record<Source, string> = {
  CA_LAM_VIEC: "id name site start lunch resume end sat",
  NHAN_VIEN: Object.keys(columns).join(" "),
  PHONG_BAN: "id name org members",
  CONG_TRINH: "id name site from to radius qr address lat lng item customer order contact",
  PHAN_CA: "employee from to shift",
  PHAN_CONG: "id employee day project item planned",
  NGHI_PHEP: request + " kind half shift start end balance handover tasks",
  CONG_TAC: request + " project amount advance",
  LAM_THEM: request + " start end",
  PHAN_BO_GIO: "id employee day project item activity start end result",
  CHAM_CONG: pairs,
  DOI_CHIEU: pairs,
  LICH_BAO_CAO: "id report frequency recipient time",
  QUY_DINH:
    "holiday tolerance annual standard accuracy vpRadius khoRadius ctRadius weekday rest holidayRate longAbsence remote outside",
  THIET_BI: "employee device",
  SO_DU_PHEP: "employee year balance reason",
  OT_DAU_KY: "employee month hours reason",
  NGAY_LE: "holidayName from to substitute title note",
  LOAI_NGHI: "kind leaveName pay",
  TRE_SOM: request + " kind start end",
  CAP_NHAT_CONG: request + " start end",
  DOI_CA: request + " shift peer",
  TU_XA: request + " half project tasks",
  COT_CONG: "sheet id label formula",
  MA_CHAM: "employee code",
};
export const mandatory = (k: Source): string[] =>
  ({
    SO_DU_PHEP: "employee year balance reason",
    OT_DAU_KY: "employee month hours reason",
    NGAY_LE: "holidayName from to",
    LOAI_NGHI: "kind leaveName",
    TRE_SOM: request + " kind start end",
    CAP_NHAT_CONG: request,
    DOI_CA: request + " shift",
    TU_XA: request,
    COT_CONG: definitions.COT_CONG,
    MA_CHAM: definitions.MA_CHAM,
    NHAN_VIEN: "id name code org shift",
    CA_LAM_VIEC: "id name site start end",
    PHONG_BAN: "id name org",
    CONG_TRINH: "id name site from to",
    PHAN_CA: "employee from shift",
    PHAN_CONG: "id employee day project item planned",
    NGHI_PHEP: "employee",
    CONG_TAC: request + " project",
    LAM_THEM: request + " start end",
    PHAN_BO_GIO: "id employee day project item start end",
    CHAM_CONG: "day",
    DOI_CHIEU: "day",
    LICH_BAO_CAO: definitions.LICH_BAO_CAO,
    QUY_DINH: "",
    THIET_BI: definitions.THIET_BI,
  })[k]
    .split(" ")
    .filter(Boolean);
export const fields = (s: Source) => definitions[s].split(" ");
export function heading(s: Source, k: string) {
  if (s !== "NHAN_VIEN" && k === "id")
    return s === "CONG_TRINH"
      ? "Mã công trình"
      : s === "CA_LAM_VIEC"
        ? "Mã ca"
        : s === "PHONG_BAN"
          ? "Mã tổ"
          : "Mã";
  if (k === "name" && s !== "NHAN_VIEN")
    return s === "CA_LAM_VIEC" ? "Tên ca" : s === "PHONG_BAN" ? "Tên tổ" : "Tên công trình";
  if (s === "CHAM_CONG" || s === "DOI_CHIEU") {
    if (k === "start") return "Giờ vào";
    if (k === "end") return "Giờ ra";
  }
  return titles[k] ?? k;
}
export function permitted(s: Source, r: Role) {
  if (r === "hr") return true;
  if (
    [
      "TRE_SOM",
      "CAP_NHAT_CONG",
      "DOI_CA",
      "TU_XA",
      "NGHI_PHEP",
      "CONG_TAC",
      "LAM_THEM",
      "PHAN_BO_GIO",
      "CHAM_CONG",
      "DOI_CHIEU",
    ].includes(s)
  )
    return true;
  return (
    (r === "manager" && ["PHAN_CA", "PHAN_CONG"].includes(s)) ||
    (r === "director" && ["LICH_BAO_CAO", "THIET_BI"].includes(s))
  );
}
export const defaults: Record<string, Source> = {
  people: "NHAN_VIEN",
  home: "NHAN_VIEN",
  shifts: "CA_LAM_VIEC",
  assign: "PHAN_CA",
  roster: "PHAN_CA",
  registration: "NGHI_PHEP",
  logs: "CHAM_CONG",
  punch: "CHAM_CONG",
  detail: "DOI_CHIEU",
  summary: "DOI_CHIEU",
  requests: "NGHI_PHEP",
  approval: "NGHI_PHEP",
  leaves: "SO_DU_PHEP",
  plan: "NGHI_PHEP",
  reports: "PHAN_BO_GIO",
  schedule: "LICH_BAO_CAO",
  settings: "QUY_DINH",
  devices: "THIET_BI",
  audit: "DOI_CHIEU",
  profile: "NGHI_PHEP",
};
const aliases: Record<string, string[]> = {
  code: ["mã cc", "ma cham cong"],
  employee: ["mã nv", "mã nhân sự", "nhân viên", "ma nvien"],
  day: ["ngày công", "ngày làm việc"],
  start: ["giờ vào", "vào", "check in", "bắt đầu"],
  end: ["giờ ra", "ra", "check out", "kết thúc"],
  from: ["ngày", "ngày bắt đầu"],
  to: ["ngày kết thúc"],
  org: ["phòng ban", "mã đơn vị"],
  shift: ["mã ca", "ca làm việc"],
  project: ["công trình", "mã ct"],
  planned: ["số giờ", "giờ dự kiến"],
  item: ["mã hạng mục"],
  id: ["mã", "mã đơn", "mã dòng"],
  site: ["địa điểm"],
  name: ["tên"],
};
const norm = (v: string) => fold(v).replace(/[\s_.-]+/g, "");
export function mapHeaders(s: Source, headers: string[]) {
  if (s === "NHAN_VIEN") return mapping(headers) as Record<string, number>;
  return Object.fromEntries(
    fields(s).map((k) => [
      k,
      headers.findIndex((h) =>
        [heading(s, k), k, ...(aliases[k] ?? [])].some((a) => norm(a) === norm(h ?? "")),
      ),
    ]),
  );
}
export function identify(sheet: Sheet, fallback: Source) {
  const exact = sourceKeys.find((k) => [k, sources[k]].some((n) => norm(n) === norm(sheet.name)));
  if (exact) return exact;
  const score = (k: Source) => Object.values(mapHeaders(k, sheet.rows[0] ?? [])).filter((i) => i >= 0).length;
  return [fallback, ...sourceKeys].sort((a, b) => score(b) - score(a))[0];
}
export function normalizeCell(key: string, value: string) {
  const v = value.trim();
  if (!v) return "";
  if (["from", "to", "day", "holiday", "substitute"].includes(key)) {
    const local = /^(\d\d?)[/.\-](\d\d?)[/.\-](\d{4})$/.exec(v);
    if (local) return local[3] + "-" + local[2].padStart(2, "0") + "-" + local[1].padStart(2, "0");
    if (/^\d{4,5}(\.\d+)?$/.test(v)) return dayFromSerial(+v, false);
  }
  if (["start", "end", "time", "resume", "lunch", "sat"].includes(key)) {
    if (/^0?([.,]\d+)?$/.test(v)) return clock(Math.round(1440 * Number(v.replace(",", "."))));
    const m = /^(\d\d?):(\d\d)(?::00)?$/.exec(v);
    if (m) return m[1].padStart(2, "0") + ":" + m[2];
  }
  return v;
}
// Lịch dạng ngang có một cột mã nhân viên, sau đó là các ngày cụ thể.
export function expandRoster(sheet: Sheet): Sheet {
  const [header, ...rows] = sheet.rows;
  if (!header || header.length < 2 || mapHeaders("PHAN_CA", header).employee !== 0) return sheet;
  const dates = header.slice(1).map((v) => normalizeCell("day", v ?? ""));
  if (!dates.every((d) => /^\d{4}-\d\d-\d\d$/.test(d))) return sheet;
  const result = [["Mã nhân viên", "Từ ngày", "Đến ngày", "Mã ca"]];
  for (const r of rows)
    for (const [i, d] of dates.entries()) {
      if (!r[i + 1]?.trim()) continue;
      if (result.length > 2000) throw Error("Lịch ngang vượt 2.000 lượt phân ca. Hãy chia nhỏ.");
      result.push([r[0], d, d, r[i + 1]]);
    }
  return { name: "PHAN_CA", rows: result };
}
export function toRows(s: Source, rows: string[][], map: Record<string, number>): ImportRow[] {
  const keys = fields(s),
    indices = keys.map((k) => map[k]).filter((i) => i >= 0);
  if (!indices.length || new Set(indices).size !== indices.length)
    throw Error(s + " · Chưa ghép cột hoặc ghép trùng.");
  return rows.slice(1).flatMap((r, i) =>
    r.some((x) => x?.trim())
      ? [
          {
            sheet: s,
            line: i + 2,
            values: Object.fromEntries(
              keys.filter((k) => map[k] >= 0).map((k) => [k, normalizeCell(k, r[map[k]] ?? "")]),
            ),
          },
        ]
      : [],
  );
}
export function templates(today: string, selected: Source[] = sourceKeys): Sheet[] {
  const tomorrow = dateAt(today, 1);
  const examples: Record<Source, string[]> = {
    SO_DU_PHEP: [],
    OT_DAU_KY: [],
    NGAY_LE: [],
    LOAI_NGHI: [],
    TRE_SOM: [],
    CAP_NHAT_CONG: [],
    DOI_CA: [],
    TU_XA: [],
    COT_CONG: [],
    MA_CHAM: [],
    NHAN_VIEN: ["NV900", "An Mẫu", "00900", "CT", "Kỹ thuật", "KS01", "12", "Đang làm"],
    CA_LAM_VIEC: ["KS01", "Khảo sát mẫu", "CT", "08:00", "12:00", "13:00", "17:00", "12:00"],
    PHONG_BAN: ["TO01", "Khảo sát mẫu", "CT", "NV900"],
    CONG_TRINH: [
      "CT900",
      "Nhà mẫu 09",
      "CT",
      today,
      dateAt(today, 90),
      "150",
      "QR-900",
      "Điểm mẫu",
      "",
      "",
      "Cửa kính",
      "KH900",
      "DH900",
      "NV900",
    ],
    PHAN_CA: ["NV900", tomorrow, tomorrow, "KS01"],
    PHAN_CONG: ["PC900", "NV900", tomorrow, "CT900", "Cửa kính", "3"],
    NGHI_PHEP: [],
    CONG_TAC: [],
    LAM_THEM: [],
    PHAN_BO_GIO: [],
    CHAM_CONG: [],
    DOI_CHIEU: [],
    LICH_BAO_CAO: [],
    QUY_DINH: [],
    THIET_BI: [],
  };
  return [
    {
      name: "HUONG_DAN",
      rows: [
        ["VinaKIN · Chỉ dùng dữ liệu giả"],
        ["Xóa dòng ví dụ trước khi nhập. Mã ở dạng văn bản. Ngày dd/mm/yyyy. Giờ HH:mm."],
        ["Đơn vị VP, KHO, CT. Thành viên cách nhau bằng dấu phẩy. Giờ kế hoạch dạng số."],
        ["Lịch ngang dùng Mã nhân viên và mỗi cột sau là ngày dd/mm/yyyy. Điền mã ca tại từng ô."],
        ["Mã chấm công hoặc mã nhân viên dùng đối chiếu. Nếu nhập cả hai thì phải khớp."],
        ["Phân bổ sau khi có giờ Vào/Ra hợp lệ. Ghi riêng từng khoảng làm việc và bỏ giờ nghỉ."],
        ["Mã công trình, khách và đơn giữ nguyên mã hồ sơ trong CRM. Tên hạng mục dùng đồng nhất."],
        ["Mã đơn do người lập đặt. Chỉ tạo đơn nháp cho mình. Các mốc Excel chỉ dùng đối chiếu."],
        ["Chế độ thêm và cập nhật giữ nguyên ô trống. Ca đã dùng cần mã mới."],
        ["Phép đầu kỳ dùng mã nhân viên và số phép, để trống mã đơn và thời gian."],
        ["Số dư phép chỉ ghi vào năm chưa có số dư. Giờ cũ theo tháng yyyy-mm. Đơn vị giờ thập phân."],
        ["Loại bảng detail hoặc summary. Cột mới dùng mã X1, X2. Ngày lễ nhập chờ xác nhận."],
        ["Đi trễ hoặc về sớm dùng DI_TRE hoặc VE_SOM. Đổi cùng người phải có mã đồng nghiệp."],
        ...selected.map((k) => [k, sources[k], "Bắt buộc", ...mandatory(k).map((x) => heading(k, x))]),
      ],
    },
    ...selected.map((s) => ({
      name: s,
      rows: [
        fields(s).map((k) => heading(s, k)),
        ...(selected.length > 1 && examples[s].length ? [examples[s]] : []),
      ],
    })),
  ];
}
export function exportRecords(s: Source, db: Book, rows: Day[], me: string, role: Role, today?: string) {
  if (s === "QUY_DINH" && today) db = { ...db, policy: effective(db, "", today).policy };
  const staff = new Set(rows.map((r) => r.p.id));
  const scoped = (x: { employee: string; day: string }) =>
    rows.some((r) => r.p.id === x.employee && r.d === x.day);
  const d = today ?? rows[0]?.d ?? "2026-12-25",
    config = effective(db, "", d),
    leave = config.leave ?? initialLeave(config.policy.holidays);
  const extra: Partial<Record<Source, () => object[]>> = {
    SO_DU_PHEP: () =>
      (db.ledger ?? [])
        .filter((x) => x.origin === "initial" && staff.has(x.employee))
        .map((x) => ({ ...x, balance: x.delta, reason: x.note })),
    OT_DAU_KY: () =>
      (db.priorOT ?? [])
        .filter((x) => staff.has(x.employee))
        .map((x) => ({ ...x, hours: x.minutes / 60, reason: x.note })),
    NGAY_LE: () => leave.holidays.filter((x) => x.from).map((x) => ({ ...x, holidayName: x.name })),
    LOAI_NGHI: () => leave.types.map((x) => ({ ...x, kind: x.code, leaveName: x.name })),
    COT_CONG: () =>
      (["summary", "detail"] as const).flatMap((sheet) =>
        (config.options.layouts[sheet] ?? []).filter((c) => c.formula).map((c) => ({ ...c, sheet })),
      ),
    MA_CHAM: () => db.employees.filter((p) => staff.has(p.id)).map((p) => ({ employee: p.id, code: p.code })),
  };
  const data: object[] =
    extra[s]?.() ??
    (["TRE_SOM", "CAP_NHAT_CONG", "DOI_CA", "TU_XA"].includes(s)
      ? db.forms.filter(
          (f) =>
            f.employee === me &&
            f.status === "Nháp" &&
            (s === "TRE_SOM" ? ["DI_TRE", "VE_SOM"].includes(f.kind) : s === f.kind),
        )
      : s === "CA_LAM_VIEC"
        ? db.shifts
        : s === "NHAN_VIEN"
          ? db.employees.filter((p) => staff.has(p.id))
          : s === "PHONG_BAN"
            ? (db.teams ?? [])
            : s === "CONG_TRINH"
              ? (db.sites ?? [])
              : s === "PHAN_CA"
                ? rows.map((r) => ({
                    employee: r.p.id,
                    from: r.d,
                    to: r.d,
                    shift: r.shift.id,
                  }))
                : s === "PHAN_CONG"
                  ? (db.jobs ?? []).filter(scoped)
                  : s === "PHAN_BO_GIO"
                    ? (db.segments ?? []).filter(scoped)
                    : s === "LICH_BAO_CAO"
                      ? db.schedules
                      : s === "QUY_DINH"
                        ? (db.policy.holidays.length ? db.policy.holidays : [""]).map((day) => ({
                            ...db.policy,
                            holiday: day,
                            holidayRate: db.policy.holiday,
                            vpRadius: db.policy.radius.VP,
                            khoRadius: db.policy.radius.KHO,
                            ctRadius: db.policy.radius.CT,
                            outside: db.policy.outside ? "Có" : "Không",
                            remote: db.policy.remote ? "Có" : "Không",
                          }))
                        : s === "THIET_BI"
                          ? db.employees
                              .filter((p) => staff.has(p.id))
                              .map((p) => ({ employee: p.id, device: p.device }))
                          : s === "DOI_CHIEU" || s === "CHAM_CONG"
                            ? (db.comparisons ?? []).filter(scoped)
                            : db.forms.filter(
                                (f) =>
                                  f.employee === me &&
                                  f.status === "Nháp" &&
                                  (s === "LAM_THEM"
                                    ? f.kind === "LAM_THEM"
                                    : s === "CONG_TAC"
                                      ? f.kind === "CONG_TAC"
                                      : !["LAM_THEM", "CONG_TAC"].includes(f.kind)),
                              ));
  if (!permitted(s, role)) throw Error("Chưa có quyền xuất nguồn này.");
  return [
    fields(s).map((k) => heading(s, k)),
    ...data.map((x) =>
      fields(s).map((k) => {
        const v = (x as Record<string, unknown>)[k];
        if (k === "planned" && typeof v === "number") return String(v / 60);
        if (k === "active") return v ? "Đang làm" : "Đã nghỉ";
        return String(v ?? "");
      }),
    ),
  ];
}
