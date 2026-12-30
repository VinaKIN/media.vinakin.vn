import { z } from "zod";
import { type Book, type Person, units, shifts, fold } from "./model";
import { type Directory, type Profile, offices } from "./people-data";
import type { Field, Values } from "./inputs";

export function emptyDirectory(): Directory {
  return {
    profiles: {},
    docs: ["CCCD", "Sơ yếu lý lịch", "Hồ sơ tiếp nhận"],
    targets: {},
    reminders: {},
    handled: [],
    events: [],
  };
}
export function blank(p: Person): Profile {
  return {
    base: {
      branch: "Đà Nẵng",
      org: p.org,
      department: units[p.org],
      team: "Chưa phân tổ",
      manager: "",
      position: p.title,
      title: p.title,
    },
    birthday: "",
    benefits: "",
    owner: "Nhân sự",
    due: "",
    files: [],
    orders: [],
    gear: [],
    contracts: [],
    courses: [],
    stage: [0, 3, 6][p.phase],
    exit: 0,
    since: p.joined,
  };
}

export type IntakeField = Field & {
  group: string;
  optional?: boolean;
  input?: "email" | "tel";
};
const options = (names: readonly string[]) =>
  Object.fromEntries(names.map((n) => [n, n]));
export const intakeDetails: IntakeField[] = [
  {
    key: "phone",
    label: "Số điện thoại",
    group: "Liên hệ",
    example: "0900000101",
    input: "tel",
  },
  {
    key: "workEmail",
    label: "Email cơ quan",
    group: "Liên hệ",
    example: "nhanvien25@example.test",
    input: "email",
  },
  {
    key: "emailStatus",
    label: "Tình trạng email cơ quan",
    group: "Liên hệ",
    example: "",
    options: options(["Chờ cấp", "Đã cấp", "Không áp dụng", "Đã thu hồi"]),
  },
  { key: "extension", label: "Máy lẻ", group: "Liên hệ", example: "" },
  {
    key: "personalEmail",
    label: "Email cá nhân",
    group: "Liên hệ",
    example: "",
    input: "email",
  },
  { key: "address", label: "Địa chỉ hiện tại", group: "Liên hệ", example: "" },
  {
    key: "permanentAddress",
    label: "Địa chỉ thường trú",
    group: "Liên hệ",
    example: "",
  },
  {
    key: "emergencyName",
    label: "Người liên hệ khẩn cấp",
    group: "Liên hệ khẩn cấp",
    example: "",
  },
  {
    key: "relationship",
    label: "Quan hệ",
    group: "Liên hệ khẩn cấp",
    example: "",
  },
  {
    key: "emergencyPhone",
    label: "Số điện thoại khẩn cấp",
    group: "Liên hệ khẩn cấp",
    example: "",
    input: "tel",
  },
  {
    key: "candidateCode",
    label: "Mã ứng viên",
    group: "Ứng tuyển",
    example: "UV-025",
  },
  {
    key: "source",
    label: "Nguồn tuyển dụng",
    group: "Ứng tuyển",
    example: "Website",
  },
  {
    key: "appliedPosition",
    label: "Vị trí ứng tuyển",
    group: "Ứng tuyển",
    example: "Kỹ thuật",
  },
  {
    key: "appliedOn",
    label: "Ngày ứng tuyển",
    group: "Ứng tuyển",
    example: "",
    type: "date",
  },
  {
    key: "education",
    label: "Trình độ học vấn",
    group: "Ứng tuyển",
    example: "",
  },
  { key: "major", label: "Chuyên ngành", group: "Ứng tuyển", example: "" },
  {
    key: "experience",
    label: "Kinh nghiệm liên quan",
    group: "Ứng tuyển",
    example: "",
  },
  { key: "skills", label: "Kỹ năng", group: "Ứng tuyển", example: "" },
  {
    key: "contractType",
    label: "Loại hợp đồng dự kiến",
    group: "Ứng tuyển",
    example: "Thử việc",
    options: options([
      "Thử việc",
      "Xác định thời hạn",
      "Không xác định thời hạn",
    ]),
  },
].map((f): IntakeField => ({ ...f, optional: true }) as IntakeField);
const applicationBasics = intakeDetails.filter((f) =>
  ["candidateCode", "source", "appliedPosition", "appliedOn"].includes(f.key),
);
export function missingApplication(details: Values = {}) {
  return applicationBasics.filter((f) => !details[f.key]).map((f) => f.label);
}
export function intakeFields(
  b: Book,
  today: string,
  update = false,
): IntakeField[] {
  const core = "Thông tin nhận việc";
  const all: IntakeField[] = [
    { key: "id", label: "Mã nhân viên", group: core, example: "NV-025" },
    {
      key: "name",
      label: "Họ và tên",
      group: core,
      example: "Nhân viên mẫu 25",
    },
    {
      key: "org",
      label: "Khối",
      group: core,
      example: b.config.org,
      options: units,
    },
    {
      key: "title",
      label: "Chức danh",
      group: core,
      example: "Kỹ thuật",
      optional: true,
    },
    {
      key: "joined",
      label: "Ngày vào làm",
      group: core,
      example: today,
      type: "date",
    },
    {
      key: "shift",
      label: "Ca làm việc",
      group: core,
      example: b.config.shift,
      options: shifts,
      optional: true,
    },
    {
      key: "branch",
      label: "Chi nhánh",
      group: core,
      example: "",
      options: options(offices),
      optional: true,
    },
    {
      key: "department",
      label: "Phòng ban",
      group: core,
      example: "",
      optional: true,
    },
    {
      key: "position",
      label: "Vị trí công việc",
      group: core,
      example: "Kỹ thuật",
      optional: true,
    },
    {
      key: "team",
      label: "Tổ hoặc nhóm",
      group: core,
      example: "",
      optional: true,
    },
    {
      key: "manager",
      label: "Quản lý trực tiếp",
      group: core,
      example: "",
      optional: true,
      options: Object.fromEntries(
        b.staff
          .filter(
            (p) =>
              p.phase === 2 &&
              p.joined <= today &&
              !b.directory?.profiles[p.id]?.orders.some(
                (o) => o.kind === "Nghỉ việc" && o.on <= today,
              ),
          )
          .map((p) => [p.id, p.name + " · " + p.id]),
      ),
    },
    {
      key: "birthday",
      label: "Ngày sinh",
      group: core,
      example: "",
      type: "date",
      optional: true,
    },
    ...intakeDetails,
    ...(b.directory?.fields ?? []).map((f, i): IntakeField => ({
      key: "x" + i,
      label: f.label,
      group: "Thông tin bổ sung",
      optional: update || !f.required,
      example:
        f.type === "number"
          ? "2"
          : f.type === "date"
            ? today
            : f.type === "email"
              ? "mau@example.test"
              : (f.options?.[0] ?? "Mẫu"),
      type: f.type === "date" || f.type === "number" ? f.type : undefined,
      input: f.type === "email" ? "email" : undefined,
      options: f.type === "select" ? options(f.options ?? []) : undefined,
    })),
  ];
  return update
    ? all.filter((f) => ["id", "birthday"].includes(f.key) || f.group !== core)
    : all;
}
export const aliases: Record<string, string[]> = {
  id: ["ma nv", "mnv", "ma nhan su"],
  name: ["ho ten", "ten nhan vien"],
  org: ["bo phan", "don vi", "don vi cong tac", "ma khoi"],
  title: ["chuc vu"],
  position: ["vi tri"],
  manager: ["ma quan ly", "ma quan ly truc tiep"],
  team: ["to", "nhom", "to nhom"],
  permanentAddress: ["thuong tru", "ho khau"],
  extension: ["so may le"],
  joined: ["ngay bat dau lam viec", "ngay vao"],
  shift: ["ca", "ma ca"],
  phone: ["sdt", "dien thoai", "so dien thoai di dong", "di dong"],
  workEmail: ["email cong viec", "email cong ty", "email doanh nghiep"],
  personalEmail: ["email rieng"],
  candidateCode: ["ma uv"],
  source: ["nguon ung vien", "nguon ung tuyen"],
  contractType: ["loai hd", "loai hop dong"],
  appliedOn: ["ngay nop ho so"],
  education: ["hoc van"],
  experience: ["kinh nghiem"],
};
export const normalizeHeader = (s: string) =>
  fold(s)
    .replace(/\s*\(\*\)|\*/g, "")
    .trim();
export const restrictedHeader = (s: string) =>
  /cccd|cmnd|can cuoc|luong|thu nhap|so tai khoan|ngan hang|bao hiem|bhxh|bhyt|ma so thue|so dinh danh/.test(
    normalizeHeader(s),
  );
// Một trường có nhiều cột cùng nghĩa phải được người nhập chọn rõ.
export function columnChoices(list: Field[], heads: string[]) {
  const columns = heads.map(normalizeHeader);
  return list.map((f) => {
    const names = new Set([
      normalizeHeader(f.label),
      f.key.toLowerCase(),
      ...(aliases[f.key] ?? []),
    ]);
    return columns.flatMap((h, i) => (names.has(h) ? [i] : []));
  });
}
export function guessMapping(list: Field[], heads: string[]) {
  return columnChoices(list, heads).map((ids) =>
    ids.length === 1 ? ids[0] : -1,
  );
}
export const phoneKey = (v: string) =>
  v.replace(/[ ().-]/g, "").replace(/^\+84/, "0");
const day = z.iso.date(),
  email = z.email();
function parse(f: IntakeField, input: string, errors: Values) {
  let v = input.trim();
  if (!v) {
    if (!f.optional) errors[f.key] = "Cần nhập " + f.label.toLowerCase() + ".";
    return "";
  }
  if (f.options) {
    const option = Object.entries(f.options).find(
      ([k, label]) => fold(v) === fold(k) || fold(label) === fold(v),
    );
    if (!option)
      errors[f.key] = "Không có trong danh mục " + f.label.toLowerCase() + ".";
    else v = option[0];
  } else if (f.type === "date") {
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) v = v.split("/").reverse().join("-");
    if (!day.safeParse(v).success)
      errors[f.key] = "Ngày không hợp lệ. Dùng ngày/tháng/năm.";
  } else if (f.type === "number") {
    if (!/^\d{1,15}(\.\d+)?$/.test(v))
      errors[f.key] = "Nhập số không âm, dùng dấu chấm cho phần thập phân.";
  } else if (f.input === "tel") {
    v = phoneKey(v);
    if (!/^0[1-9]\d{8,9}$/.test(v))
      errors[f.key] = "Nhập số Việt Nam 10–11 chữ số, bắt đầu bằng 0 hoặc +84.";
  } else if (f.input === "email") {
    v = v.toLowerCase();
    if (!email.safeParse(v).success || /^[=+@-]/.test(v))
      errors[f.key] = "Địa chỉ email chưa đúng định dạng.";
  } else if (f.key === "extension") {
    if (!/^\d{1,8}$/.test(v)) errors.extension = "Máy lẻ gồm 1–8 chữ số.";
  } else if (f.key === "id" || f.key === "candidateCode") {
    v = v.toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(v))
      errors[f.key] = "Dùng 2–24 chữ, số, gạch ngang hoặc gạch dưới.";
  } else if (/^[=+@-]/.test(v)) errors[f.key] = "Không nhập công thức.";
  if (v.length > 100) errors[f.key] = "Tối đa 100 ký tự.";
  return v;
}
export function validateDetails(
  b: Book,
  id: string,
  joined: string,
  birthday: string,
  raw: Values,
  errors: Values,
) {
  const result: Values = {};
  for (const k of Object.keys(raw))
    if (!intakeDetails.some((f) => f.key === k))
      errors[k] = "Trường không được hỗ trợ.";
  for (const field of intakeDetails) {
    const v = parse(field, raw[field.key] ?? "", errors);
    if (v) result[field.key] = v;
  }
  result.emailStatus ||= result.workEmail ? "Đã cấp" : "Chờ cấp";
  if (result.workEmail && result.emailStatus !== "Đã cấp")
    errors.emailStatus =
      "Địa chỉ đang dùng cần trạng thái Đã cấp. Để trống trạng thái để tự xác định.";
  if (!result.workEmail && result.emailStatus === "Đã cấp")
    errors.workEmail = "Bổ sung email cơ quan hoặc điều chỉnh trạng thái cấp.";
  if (birthday && (!day.safeParse(birthday).success || birthday >= joined))
    errors.birthday = "Ngày sinh phải hợp lệ và trước ngày vào làm.";
  if (
    result.appliedOn &&
    (result.appliedOn > joined || result.appliedOn <= birthday)
  )
    errors.appliedOn =
      "Ngày ứng tuyển phải sau ngày sinh và không sau ngày vào làm.";
  if (result.phone && result.phone === result.emergencyPhone)
    errors.emergencyPhone = "Số khẩn cấp phải khác số của nhân viên.";
  if (result.emergencyPhone && !result.emergencyName)
    errors.emergencyPhone = "Cần tên người liên hệ khẩn cấp.";
  if (result.emergencyName && !result.emergencyPhone)
    errors.emergencyName = "Cần số điện thoại khẩn cấp.";
  if (result.relationship && !result.emergencyName)
    errors.relationship = "Bổ sung người và số liên hệ khẩn cấp.";
  for (const [code, p] of Object.entries(b.directory?.profiles ?? {})) {
    if (code === id) continue;
    for (const k of ["workEmail", "candidateCode"]) {
      if (result[k] && result[k] === p.details?.[k])
        errors[k] = "Đã dùng cho hồ sơ khác. Kiểm tra lại trước khi lưu.";
    }
  }
  return result;
}
export function checkPeople(
  b: Book,
  rows: Values[],
  today: string,
  updating: boolean | "both" = false,
) {
  const next = structuredClone(b);
  const d = (next.directory ??= emptyDirectory());
  const createFields = intakeFields(b, today),
    updateFields = intakeFields(b, today, true);
  const ids = new Set(b.staff.map((p) => p.id));
  const counts = new Map<string, number>();
  for (const row of rows) {
    const id = row.id?.trim().toUpperCase();
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const issues = rows.map((row) => {
    const update =
      updating === "both" ? ids.has(row.id?.trim().toUpperCase()) : updating;
    const list = update ? updateFields : createFields;
    const errors: Values = {},
      v: Values = {};
    for (const k of Object.keys(row))
      if (!(updating === "both" ? createFields : list).some((f) => f.key === k))
        errors[k] = "Cột không hỗ trợ. Kiểm tra ghép cột.";
    for (const f of list)
      v[f.key] = intakeDetails.some((field) => field.key === f.key)
        ? (row[f.key] ?? "").trim()
        : parse(f, row[f.key] ?? "", errors);
    const p = next.staff.find((p) => p.id === v.id);
    if ((counts.get(v.id) ?? 0) > 1)
      errors.id = "Trùng mã nhân viên trong tệp.";

    if (update && !p) errors.id = "Không tìm thấy mã nhân viên cần cập nhật.";
    if (!update && p) errors.id = "Đã có mã nhân viên này.";
    if (!update && !v.title && !v.position)
      errors.title = errors.position = "Cần chức danh hoặc vị trí.";
    if (update && !list.some((f) => f.key !== "id" && v[f.key]))
      errors.id = "Cần ít nhất một giá trị cập nhật.";
    const old = p && (d.profiles[v.id] ?? blank(p));
    if (
      update &&
      old?.orders.some((o) => o.kind === "Nghỉ việc" && o.on <= today)
    )
      errors.id = "Nhân viên đã nghỉ việc.";
    const birthday = v.birthday || old?.birthday || "";
    if (birthday > today) errors.birthday = "Ngày sinh không được ở tương lai.";
    const raw: Values = { ...old?.details };
    if (v.workEmail && !v.emailStatus && raw.emailStatus === "Chờ cấp")
      delete raw.emailStatus;
    if (update && v.emailStatus === "Đã thu hồi" && !v.workEmail)
      delete raw.workEmail;
    for (const f of intakeDetails) if (v[f.key]) raw[f.key] = v[f.key];
    const details = validateDetails(
      next,
      v.id,
      p?.joined ?? v.joined,
      birthday,
      raw,
      errors,
    );
    if (!Object.keys(errors).length) {
      const extra = Object.fromEntries(
        list
          .filter((f) => /^x\d+$/.test(f.key) && v[f.key])
          .map((f) => [f.key, v[f.key]]),
      );
      if (update && old) {
        if (Object.keys(extra).length) old.extra = { ...old.extra, ...extra };
        old.details = details;
        old.birthday = birthday;
        d.profiles[v.id] = old;
      } else {
        const person: Person = {
          id: v.id,
          name: v.name,
          title: v.title || "Chưa cập nhật",
          joined: v.joined,
          org: v.org as Person["org"],
          shift: v.shift as Person["shift"],
          phase: 0,
        };
        next.staff.unshift(person);
        const profile = blank(person);
        profile.base.branch = (v.branch ||
          "Chưa xác định") as Profile["base"]["branch"];
        profile.base.department = v.department || units[person.org];
        profile.base.team = v.team || "Chưa phân tổ";
        profile.base.manager = v.manager;
        profile.base.position = v.position || "Chưa cập nhật";
        profile.birthday = birthday;
        profile.details = details;
        if (Object.keys(extra).length) profile.extra = extra;
        d.profiles[v.id] = profile;
      }
    }
    return errors;
  });
  const ok =
    rows.length > 0 &&
    rows.length <= 500 &&
    !issues.some((v) => Object.keys(v).length);
  const phones = new Map<string, string[]>();
  for (const [code, record] of Object.entries(d.profiles)) {
    const phone = phoneKey(record.details?.phone ?? "");
    if (phone) phones.set(phone, [...(phones.get(phone) ?? []), code]);
  }
  const warnings = rows.map((row) => {
    const id = row.id?.trim().toUpperCase(),
      phone = phoneKey(row.phone ?? "");
    const others = phones.get(phone)?.filter((x) => x !== id) ?? [];
    return others.length
      ? "Số điện thoại cũng có ở " +
          others.join(", ") +
          ". Kiểm tra trước khi lưu chung số."
      : "";
  });
  return { issues, warnings, ok, next: ok ? next : b };
}

export const extendable = [
  "source",
  "skills",
  "education",
  "major",
  "appliedPosition",
  "relationship",
  "title",
  "position",
  "department",
  "team",
];
export function checkExtra(b: Book, today: string, values: Values) {
  const errors: Values = {},
    extra: Values = {};
  const list = intakeFields(b, today).filter((f) => /^x\d+$/.test(f.key));
  for (const f of list) {
    const value = parse(f, values[f.key] ?? "", errors);
    if (value) extra[f.key] = value;
  }
  if (Object.keys(errors).length) throw Error(Object.values(errors)[0]);
  return extra;
}
