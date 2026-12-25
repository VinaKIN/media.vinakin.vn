import { BookSchema, type Book, type Employee, type Form, type Shift, type Org } from "../types";
import { chosen, clock, dateAt, duration, mins, monthAt, period, range, units, weekDay } from "./calendar";
const shifts: Shift[] = [
  {
    id: "HC",
    name: "Hành chính",
    start: "08:00",
    lunch: "12:00",
    resume: "13:30",
    end: "17:30",
    sat: "12:00",
    site: "VP",
  },
  {
    id: "CA_KHO",
    name: "Kho buổi sáng",
    start: "07:30",
    lunch: "11:30",
    resume: "13:00",
    end: "17:00",
    sat: "11:30",
    site: "KHO",
  },
  {
    id: "CA_CT",
    name: "Khảo sát công trình",
    start: "08:00",
    lunch: "12:00",
    resume: "13:00",
    end: "17:00",
    sat: "12:00",
    site: "CT",
  },
];
const staff: [string, string, Org, string][] = [
  ["VNK01", "Minh An", "VP", "Chuyên viên kinh doanh"],
  ["VNK02", "Đăng Khôi", "VP", "Trưởng bộ phận"],
  ["VNK03", "Hà My", "VP", "Nhân sự"],
  ["VNK04", "Ngọc Mai", "VP", "Kế toán"],
  ["VNK05", "Gia Huy", "VP", "Giám đốc"],
  ["NV000001", "Tuấn Lâm", "CT", "Kỹ thuật khảo sát"],
  ["NV000002", "Hải Yến", "KHO", "Điều phối kho"],
  ["NV000003", "Anh Khoa", "CT", "Kinh doanh thị trường"],
  ["NV000004", "Thùy Linh", "KHO", "Thủ kho"],
  ["NV000005", "Nguyên Phúc", "CT", "Kỹ thuật"],
  ["NV000006", "Khánh Vy", "VP", "Văn phòng"],
  ["NV000007", "Bảo Nam", "KHO", "Giao nhận"],
];
export function sample(today: string): Book {
  const first = monthAt(period(today), -1) + "-01";
  const employees: Employee[] = staff.map(([id, name, org, title], i) => ({
    id,
    name,
    org,
    title,
    code: String(101 + i),
    balance: 12 - (i % 5),
    shift: shifts.find((s) => s.site === org)!.id,
    joined: first,
    active: true,
    device: "Đã đăng ký",
  }));
  const db: Book = {
    employees,
    shifts,
    assign: {},
    punches: [],
    reviews: [],
    forms: [],
    policy: {
      radius: { VP: 150, KHO: 150, CT: 150 },
      accuracy: 60,
      standard: 26,
      annual: 12,
      tolerance: 0,
      weekday: 150,
      rest: 200,
      holiday: 300,
      remote: true,
      outside: true,
      longAbsence: 3,
      holidays: [],
    },
    periods: {},
    schedules: [],
    log: [],
    rev: 0,
  };
  const next = range(today, dateAt(today, 8)).find((d) => units(d) === 1)!;
  const form = (
    n: number,
    kind: Form["kind"],
    from: string,
    reason: string,
    status: Form["status"] = "Chờ duyệt",
  ) => {
    const at = dateAt(today, -1) + "T09:00:00+07:00";
    db.forms.push({
      id: "DT-00" + (db.forms.length + 1),
      employee: employees[n].id,
      kind,
      from,
      to: from,
      half: "Cả ngày",
      reason,
      days: duration(from, from, "Cả ngày"),
      amount: 0,
      advance: 0,
      shift: "",
      project: kind === "CONG_TAC" ? "CT-028" : "",
      start: "",
      end: "",
      at,
      stageAt: at,
      steps: ["manager"],
      step: status === "Đã duyệt" ? 1 : 0,
      status,
      notes: [],
    });
  };
  form(7, "CONG_TAC", next, "Khảo sát và đối chiếu kích thước ô cửa.");
  form(10, "NGHI_PHEP", next, "Nghỉ theo kế hoạch gia đình.");
  if (units(today)) form(8, "NGHI_PHEP", today, "Đã bàn giao ca.", "Đã duyệt");
  for (const [i, p] of employees.entries())
    for (const d of range(first, today)) {
      const now = d === today;
      if (!units(d) || (now && [0, 1, 2, 8, 11].includes(i))) continue;
      const s = chosen(db, p, d);
      const miss = now && i === 9,
        late = (i === 5 || i === 6) && (now || +d.slice(-2) % 6 === 0);
      for (const kind of ["in", "out"] as const) {
        if (kind === "out" && (miss || (now && [4, 5, 6].includes(i)))) continue;
        const time = kind === "in" ? clock(mins(s.start) + (late ? 13 : -4)) : weekDay(d) === 6 ? s.sat : s.end;
        const far = now && i === 7 && kind === "in";
        db.punches.push({
          id: "CC-" + db.punches.length,
          employee: p.id,
          day: d,
          time,
          kind,
          site: p.org,
          method: "GPS",
          photo: true,
          distance: far ? 215 : 25 + i * 3,
          accuracy: 9,
          issues: far ? ["Ngoài bán kính GPS"] : [],
          offline: false,
          project: p.org === "CT" ? (i === 9 ? "CT-036" : "CT-028") : "",
          created: d + "T" + time + ":00+07:00",
        });
      }
    }
  db.teams = [
    { id: "KT", name: "Bóc tách và khảo sát", org: "CT", members: ["NV000001", "NV000005"] },
    { id: "GN", name: "Kho nhôm và giao nhận", org: "KHO", members: ["NV000002", "NV000004", "NV000007"] },
    { id: "KD", name: "Kinh doanh dự án", org: "VP", members: ["VNK01", "NV000003"] },
  ];
  db.sites = ["CT-028", "CT-036", "KHO-01", "VP-01"].map((id, i) => ({
    id,
    name: ["Nhà mẫu ven sông", "Văn phòng mẫu", "Kho nhôm mẫu", "Phòng kỹ thuật"][i],
    site: i < 2 ? "CT" : i === 2 ? "KHO" : "VP",
    from: first,
    to: dateAt(today, 180),
    address: "Điểm minh họa " + (i + 1),
    qr: "QR-" + id,
    radius: 150,
    customer: i < 2 ? "KH00" + (i + 1) : "",
    order: i < 2 ? "DH00" + (i + 1) : "",
    contact: "VNK02",
    item: ["Vách kính", "Cửa trượt", "Phụ kiện", "Bản vẽ"][i],
  }));
  db.jobs = [];
  db.segments = [];
  for (const [i, index] of [5, 7, 9, 6, 11, 0, 2, 4].entries()) {
    const site = db.sites[[0, 0, 1, 2, 2, 3, 3, 3][i]],
      employee = employees[index].id;
    for (const d of [dateAt(today, -1), today]) {
      if (!units(d)) continue;
      const id = "PC-" + d + "-" + employee;
      db.jobs.push({ id, employee, project: site.id, item: site.item, day: d, planned: 180 });
      if (db.punches.some((v) => v.employee === employee && v.day === d && v.kind === "out") && i !== 1)
        db.segments.push({
          id: "PB-" + id,
          employee,
          project: site.id,
          item: site.item,
          day: d,
          start: "08:30",
          end: "11:30",
          activity: i <= 2 ? "Khảo sát ô cửa" : i < 5 ? "Giao nhận" : "Bóc tách bản vẽ",
          result: "Đã kiểm tra hồ sơ mẫu",
        });
    }
  }
  return BookSchema.parse(db);
}
