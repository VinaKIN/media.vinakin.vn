import {
  type App,
  type Book,
  type Entry,
  dayAt,
  fold,
  locked,
  units,
  shifts,
} from "./model";

export type Field = {
  key: string;
  label: string;
  example: string;
  type?: "date" | "month" | "number";
  options?: Record<string, string>;
  max?: number;
  min?: number;
};
export type Values = Record<string, string>;
export const peopleOptions = (b: Book) =>
  Object.fromEntries(
    b.staff
      .filter((p) => p.phase === 2)
      .map((p) => [p.id, p.name + " · " + p.id]),
  );
export function fields(
  app: App,
  b: Book,
  period: string,
  today: string,
): Field[] {
  const active = peopleOptions(b);
  if (app === "people")
    return [
      { key: "id", label: "Mã nhân viên", example: "NV-025" },
      { key: "name", label: "Họ và tên", example: "Nhân viên mẫu 25" },
      { key: "org", label: "Bộ phận", example: b.config.org, options: units },
      { key: "title", label: "Chức danh", example: "Kỹ thuật" },
      { key: "joined", label: "Ngày vào làm", example: today, type: "date" },
      {
        key: "shift",
        label: "Ca làm việc",
        example: b.config.shift,
        options: shifts,
      },
    ];
  if (app === "workflow")
    return [
      { key: "id", label: "Mã báo giá", example: "BG-025" },
      { key: "name", label: "Tên nhiệm vụ", example: "Khảo sát cửa kính mẫu" },
      { key: "tech", label: "Kỹ thuật", example: "NV000001", options: active },
      {
        key: "sales",
        label: "Kinh doanh phụ trách",
        example: "VNK01",
        options: active,
      },
      {
        key: "due",
        label: "Hạn bàn giao",
        example: dayAt(Date.parse(today) + b.config.hours * 3600000),
        type: "date",
      },
      {
        key: "points",
        label: "Điểm KPI",
        example: "5",
        type: "number",
        min: 1,
        max: 100,
      },
    ];
  return [
    {
      key: "person",
      label: "Mã nhân viên",
      example:
        b.staff.find(
          (p) =>
            p.phase === 2 &&
            !b.entries.some((e) => e.person === p.id && e.period === period),
        )?.id ?? "VNK01",
      options: active,
    },
    { key: "period", label: "Kỳ lương", example: period, type: "month" },
    {
      key: "days",
      label: "Số công",
      example: String(b.config.standard),
      type: "number",
      max: 31,
    },
    ...Object.entries({
      base: "Lương cơ bản",
      sales: "Thưởng doanh số",
      product: "Tiền sản phẩm",
      other: "Thu nhập khác",
      deduct: "Khấu trừ khác",
      advance: "Tạm ứng",
    }).map(([key, label]) => ({
      key,
      label,
      type: "number" as const,
      example: key === "base" ? "9000000" : "0",
      max: 1000000000,
    })),
  ];
}
export const defaults = (list: Field[]) =>
  Object.fromEntries(
    list.map((f) => [f.key, f.options || f.type ? f.example : ""]),
  );
export function match(list: Field[], headers: string[]) {
  return list.map((f) =>
    headers.findIndex((h) =>
      [fold(f.label), f.key.toLowerCase()].includes(fold(h)),
    ),
  );
}
export function checkRows(app: App, b: Book, list: Field[], rows: Values[]) {
  const next = structuredClone(b);
  const issues: Values[] = [];
  for (const row of rows) {
    const errors: Values = {};
    const v: Values = {};
    for (const f of list) {
      let s = (row[f.key] ?? "").trim();
      if (f.key === "id" || f.key === "person" || f.options)
        s = s.toUpperCase();
      if (f.type === "date" && /^\d{2}\/\d{2}\/\d{4}$/.test(s))
        s = s.split("/").reverse().join("-");
      v[f.key] = s;
      if (!s) errors[f.key] = "Cần nhập " + f.label.toLowerCase() + ".";
      else if (f.key === "id" && !/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(s))
        errors[f.key] = "Dùng 2–24 chữ, số, gạch ngang hoặc gạch dưới.";
      else if (f.options && !Object.hasOwn(f.options, s))
        errors[f.key] = "Mã không có trong danh sách đang dùng.";
      else if (
        f.type === "number" &&
        (!/^\d+$/.test(s) ||
          Number(s) < (f.min ?? 0) ||
          Number(s) > (f.max ?? 1e9))
      )
        errors[f.key] =
          "Cần số nguyên từ " + (f.min ?? 0) + " đến " + (f.max ?? 1e9) + ".";
      else if (
        f.type === "date" &&
        (!/^20\d\d-\d\d-\d\d$/.test(s) ||
          !Number.isFinite(Date.parse(s)) ||
          new Date(s).toISOString().slice(0, 10) !== s)
      )
        errors[f.key] = "Ngày không hợp lệ. Dùng ngày/tháng/năm.";
      else if (f.type === "month" && !/^20\d\d-(0[1-9]|1[0-2])$/.test(s))
        errors[f.key] = "Dùng kỳ dạng YYYY-MM.";
      else if (s.length > 100 || /^[=+@-]/.test(s))
        errors[f.key] = "Tối đa 100 ký tự, không nhập công thức.";
    }
    if (app === "people") {
      if (next.staff.some((p) => p.id === v.id))
        errors.id = "Đã có mã nhân viên này.";
      if (!Object.keys(errors).length)
        next.staff.unshift({
          id: v.id,
          name: v.name,
          title: v.title,
          org: v.org as keyof typeof units,
          shift: v.shift as keyof typeof shifts,
          joined: v.joined,
          phase: 0,
        });
    } else if (app === "workflow") {
      if (next.tasks.some((t) => t.id === v.id))
        errors.id = "Báo giá đã có nhiệm vụ.";
      if (v.tech === v.sales && v.sales)
        errors.sales = "Chọn người nhận khác kỹ thuật.";
      if (!Object.keys(errors).length)
        next.tasks.unshift({
          id: v.id,
          name: v.name,
          tech: v.tech,
          sales: v.sales,
          due: v.due,
          points: Number(v.points),
          area: 0,
          stage: 0,
          extra: 0,
          cancel: 0,
          reason: "",
          history: ["Tạo từ báo giá " + v.id],
        });
    } else {
      if (locked(next, v.period)) errors.period = "Kỳ đã chốt.";
      if (
        next.entries.some((e) => e.person === v.person && e.period === v.period)
      )
        errors.person = "Đã có dòng lương trong kỳ.";
      if (!Object.keys(errors).length) {
        const e: Entry = {
          person: v.person,
          period: v.period,
          base: +v.base,
          days: +v.days,
          sales: +v.sales,
          product: +v.product,
          other: +v.other,
          deduct: +v.deduct,
          advance: +v.advance,
        };
        next.entries.unshift(e);
        next.checks[v.period] = [];
      }
    }
    issues.push(errors);
  }
  const ok =
    rows.length > 0 &&
    rows.length <= 500 &&
    !issues.some((v) => Object.keys(v).length > 0);
  return { issues, ok, next: ok ? next : b };
}
