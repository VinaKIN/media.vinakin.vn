import { compare } from "./comparison";
import { type Catalog, initial } from "../logic/catalog";
import {
  action,
  operations,
  standardColumns,
  emptyInput,
  formats,
  owner,
  type Action,
  type Employee,
  type Input,
  type Role,
  type Book,
  type Policy,
  type Cycle,
  type Template,
  type Slip,
} from "./model";
import { check, compute, verifyTemplate } from "./calculator";

export const reference: Policy = {
  from: "2026-01",
  source: "Thông số minh họa · không dùng tính lương thật",
  self: 15000000,
  dependent: 6000000,
  limits: [10000000, 30000000, 60000000, 100000000],
  rates: [500, 1000, 2000, 3000, 3500],
  insurance: [800, 150, 100],
  caps: [50600000, 50600000, 50600000],
  employer: [1750, 300, 100],
  periods: 1,
  scale: [10000000, 15000000, 20000000],
  allowances: [],
  deductions: [],
  flatGross: false,
  insureLongLeave: false,
  transfer: "Gộp chung",
  ot: true,
  baseSalary: 2530000,
  fixedTax: 1000,
};
export const formatMonth = (s: string) => s.slice(5) + "/" + s.slice(0, 4);
export const dateVN = (iso: string) =>
  new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 10);
export const effective = (b: Book, m: string) =>
  b.policies
    .filter((p) => p.from <= m)
    .sort((a, c) => c.from.localeCompare(a.from))[0] as Policy | undefined;
export function freshTemplate(i: number, id: string): Template {
  return {
    id,
    name: formats[i],
    unit: "VinaKIN",
    job: "",
    staff: [],
    format: i,
    days: 26,
    columns: structuredClone(standardColumns),
    active: true,
    deleted: false,
  };
}
function matchesTemplate(e: Employee, t: Template) {
  return (
    (t.unit === "VinaKIN" || t.unit === e.unit) &&
    (!t.job || t.job === e.job) &&
    (!t.staff.length || t.staff.includes(e.id))
  );
}
function checkScope(staff: Employee[], t: Template) {
  const outside = staff.find((e) => !matchesTemplate(e, t));
  check(
    !outside,
    outside?.id + " nằm ngoài phạm vi mẫu. Kiểm tra lại mẫu bảng lương.",
  );
}
function currentTemplate(b: Book, c: Cycle) {
  const t = b.templates.find(
    (x) => x.id === c.template && x.active && !x.deleted,
  );
  check(t, "Mẫu bảng lương đã ngừng áp dụng. Hãy kiểm tra lại mẫu.");
  checkScope(c.staff, t);
  return t;
}
function refreshDraft(b: Book, c: Cycle) {
  // Kỳ điều chỉnh luôn đối chiếu theo hồ sơ đã khóa ở kỳ gốc.
  if (!c.adjusts) {
    c.staff = c.staff.map((old) => {
      const e = b.people.find((person) => person.id === old.id);
      check(
        e?.active &&
          e.unit === old.unit &&
          (!c.job || c.job === e.job) &&
          (!c.contract || c.contract === e.contract),
        old.id +
          " không còn thuộc phạm vi kỳ. Kiểm tra hồ sơ trước khi mở lại.",
      );
      return { ...e };
    });
  }
  currentTemplate(b, c);
}
export function calculationCurrent(c: Cycle, b: Book, catalog: Catalog) {
  return (
    c.sourceVersion === catalog.revision &&
    c.rounding === b.settings.round &&
    c.limit === b.settings.budget &&
    JSON.stringify(c.policy) === JSON.stringify(effective(b, c.month)) &&
    JSON.stringify(c.layout) ===
      JSON.stringify(b.templates.find((t) => t.id === c.template))
  );
}
function makeCycle(
  b: Book,
  opt: Extract<Action, { op: "create" }>,
  id: string,
): Cycle {
  const t = b.templates.find(
    (a) => a.id === opt.template && !a.deleted && a.active,
  );
  check(t, "Chọn mẫu đang áp dụng.");
  const p = effective(b, opt.month);
  check(p, "Chưa cấu hình thông số có hiệu lực.");
  check(opt.seq <= p.periods, "Số kỳ vượt cấu hình trong tháng.");
  const adjusted = b.periods.find((x) => x.id === opt.adjusts);
  if (opt.adjusts)
    check(
      adjusted &&
        adjusted.status === 5 &&
        !adjusted.deleted &&
        adjusted.month === opt.month &&
        opt.unit === adjusted.unit &&
        opt.seq === adjusted.seq,
      "Chỉ điều chỉnh đúng kỳ đã khóa.",
    );
  const staff = adjusted
    ? structuredClone(adjusted.staff)
    : b.people
        .filter(
          (e) =>
            e.active &&
            (opt.unit === "VinaKIN" || e.unit === opt.unit) &&
            (!opt.job || opt.job === e.job) &&
            (!opt.contract || opt.contract === e.contract) &&
            matchesTemplate(e, t),
        )
        .map((e) => ({ ...e }));
  check(staff.length > 0, "Không có nhân viên phù hợp mẫu và đơn vị.");
  if (adjusted) checkScope(staff, t);
  check(
    !b.periods.some(
      (q) =>
        !q.deleted &&
        q.month === opt.month &&
        q.seq === opt.seq &&
        q.adjusts === opt.adjusts &&
        q.staff.some((e) => staff.some((s) => s.id === e.id)),
    ),
    "Đã có nhân viên thuộc một bảng cùng kỳ.",
  );
  const { op, ...fields } = opt;
  void op;
  return {
    ...fields,
    id,
    staff,
    inputs: adjusted
      ? structuredClone(adjusted.inputs)
      : staff.map((s) => emptyInput(s.id)),
    deleted: false,
    rows: [],
    slips: [],
    status: 0,
    reason: "",
    maker: "",
    approver: "",
    paid: false,
    handed: false,
    sourceVersion: 0,
    limit: b.settings.budget,
  };
}
function calculate(b: Book, c: Cycle, catalog: Catalog) {
  const t = currentTemplate(b, c),
    p = effective(b, c.month);
  check(p, "Chưa có thông số cho kỳ này.");
  verifyTemplate(t, catalog.items);
  c.layout = structuredClone(t);
  c.policy = structuredClone(p);
  c.sourceVersion = catalog.revision;
  c.rounding = b.settings.round;
  c.limit = b.settings.budget;
  const days = t.format % 2 ? c.standard : t.days;
  c.rows = c.staff.map((e) =>
    compute(
      e,
      c.inputs.find((x) => x.id === e.id)!,
      days,
      p,
      t,
      catalog.items,
      b.settings.round,
      c.inputs.filter((x) =>
        c.staff.some((s) => s.id === x.id && s.unit === e.unit),
      ),
    ),
  );
  c.status = 2;
  c.maker = "finance";
}
// A preview never advances the stored period or commits a new revision.
export function estimateInput(
  b: Book,
  c: Cycle,
  catalog: Catalog,
  lines: Input[],
) {
  const copy = structuredClone(c);
  const changes = new Map(lines.map((line) => [line.id, line]));
  copy.inputs = copy.inputs.map((old) => changes.get(old.id) ?? old);
  calculate(b, copy, catalog);
  return copy;
}
export function mailText(
  b: Book,
  c: Cycle,
  person: string,
  due: string,
  id: string,
  text: string,
) {
  const e = c.staff.find((x) => x.id === person);
  const values: Record<string, string> = {
    company_name: "VinaKIN",
    period_name: formatMonth(c.month),
    employee_name: e?.name ?? "",
    employee_code: person,
    department: e?.unit ?? "",
    deadline: due,
    confirm_deadline: due,
    logo: b.settings.logo ? "VinaKIN" : "",
    link: "?tab=run&as=employee&slip=" + id,
    payslip_link: "?tab=run&as=employee&slip=" + id,
    signature: b.settings.signature,
    manager: b.settings.manager,
  };
  return text.replace(/\{\{(\w+)\}\}/g, (token, key: string) =>
    Object.hasOwn(values, key) ? values[key] : token,
  );
}
export function address(b: Book, c: Cycle, person: string) {
  return (
    b.people.find((e) => e.id === person)?.email ??
    c.staff.find((e) => e.id === person)?.email ??
    ""
  );
}
function release(
  b: Book,
  c: Cycle,
  person: string,
  when: string,
  due: string,
  id: string,
  schedule = false,
): Slip {
  const s = b.settings;
  return {
    id,
    person,
    state: schedule ? "Hẹn giờ" : "Chờ xác nhận",
    sent: when,
    due,
    viewed: "",
    question: "",
    answer: "",
    reminders: 0,
    resends: 0,
    thread: [],
    presentation: {
      title: s.title,
      logo: s.logo,
      signature: s.signature,
      manager: s.manager,
      allowPrint: s.allowPrint !== false,
      sender: s.sender,
      recipient: address(b, c, person),
    },
    allowFormula: s.allowFormula,
    note: s.personalNote,
    subject: mailText(b, c, person, due, id, s.emailTitle),
    body: mailText(b, c, person, due, id, s.emailBody),
  };
}
export function seedBook(uuid: () => string): Book {
  const people: Employee[] = [
    "Minh An",
    "Đăng Khôi",
    "Hà My",
    "Ngọc Mai",
    "Đức Anh",
    "Hoàng Nam",
  ].map((name, i) => {
    const salary = [40000000, 20000000, 15000000, 24000000, 18000000, 12500000][
      i
    ];
    return {
      id: "NV0" + (i + 1),
      name,
      unit: i < 3 ? "Văn phòng" : i === 5 ? "Kho / Xưởng" : "Công trình",
      job: [
        "Kinh doanh",
        "Thiết kế",
        "Kế toán",
        "Giám sát",
        "Kỹ thuật",
        "Thủ kho",
      ][i],
      email: "nv0" + (i + 1) + "@example.test",
      contract: "Chính thức",
      salary,
      base: salary,
      grade: (i % 3) + 1,
      dependents: i % 2,
      active: true,
      target: i ? 0 : 100000000,
      tax: "Lũy tiến",
      insured: true,
    };
  });
  const b: Book = {
    revision: 0,
    people,
    policies: [structuredClone(reference)],
    templates: [freshTemplate(0, "T1"), freshTemplate(5, "T2")],
    periods: [],
    settings: {
      title: "VinaKIN · Phiếu lương",
      emailTitle: "[VinaKIN] Phiếu lương {{period_name}}",
      emailBody:
        "Phiếu kỳ {{period_name}} đã sẵn sàng. Đăng nhập để xem và phản hồi.",
      sender: "luong@example.test",
      manager: "Kế toán",
      allowFormula: false,
      protect: false,
      density: "Vừa",
      negative: false,
      digits: 0,
      remind: true,
      insuranceReminder: true,
      budget: 160000000,
      signature: "Phòng Kế toán",
      logo: true,
      round: "Gần nhất",
      paymentLabel: "Bảng kê chi lương",
      exportLabel: "Báo cáo lương",
      personalNote: "Liên hệ Kế toán nếu cần đối chiếu trước khi xác nhận.",
    },
    logs: [],
    stars: [0, 7],
    schedules: [],
  };
  const catalog = initial();
  for (const month of ["2026-09", "2026-10", "2026-11", "2026-12"]) {
    const c = makeCycle(
      b,
      {
        op: "create",
        month,
        seq: 1,
        name: "Lương tháng " + formatMonth(month),
        unit: "VinaKIN",
        kind: "Chi tiết",
        template: "T1",
        standard: 26,
        report: true,
        adjusts: "",
      },
      uuid(),
    );
    c.inputs.forEach((x, i) => {
      x.days = i === 3 ? 25 : 26;
      x.sales = i ? 0 : 85000000;
      x.advance = i === 2 ? 500000 : 0;
      x.kpi = i === 1 ? 1500000 : 0;
      x.other = month === "2026-12" ? 0 : Number(month.slice(5)) * 30000;
    });
    if (month !== "2026-12") {
      calculate(b, c, catalog);
      c.status = 5;
      c.paid = true;
      c.approver = "director";
      c.slips = c.staff.map((e) => ({
        ...release(
          b,
          c,
          e.id,
          month + "-28T07:00:00.000Z",
          month + "-30",
          uuid(),
        ),
        state: month === "2026-11" ? "Chờ xác nhận" : "Đã xác nhận",
      }));
    }
    b.periods.unshift(c);
  }
  return b;
}
export function can(role: Role, op: Action["op"]) {
  if (["open", "accept", "dispute", "print"].includes(op))
    return role === "employee";
  if (["seal", "attendance"].includes(op)) return role === "hr";
  if (["return", "approve"].includes(op)) return role === "director";
  return role === "finance";
}
export function apply(
  state: Book,
  actor: Role,
  raw: Action,
  catalog: Catalog,
  now: string,
  uuid: () => string,
) {
  const parsed = action.safeParse(raw);
  check(
    parsed.success,
    "Kiểm tra các trường bắt buộc, ngày, số tiền và định dạng dữ liệu.",
  );
  const a = parsed.data;
  check(can(actor, a.op), "Không có quyền thực hiện.");
  const b = structuredClone(state);
  const today = dateVN(now);
  if (a.op === "employee" || a.op === "profiles") {
    const records = a.op === "profiles" ? a.data : [a.data];
    check(
      new Set(records.map((x) => x.id)).size === records.length,
      "Trùng mã nhân viên.",
    );
    for (const data of records) {
      const i = b.people.findIndex((e) => e.id === data.id);
      if (i === -1) b.people.push(data);
      else b.people[i] = data;
      for (const c of b.periods.filter(
        (x) => x.status === 0 && !x.deleted && !x.adjusts,
      )) {
        const index = c.staff.findIndex((e) => e.id === data.id);
        if (index !== -1) {
          const layout = b.templates.find((t) => t.id === c.template);
          check(
            data.active &&
              data.unit === c.staff[index].unit &&
              (!c.job || c.job === data.job) &&
              !!layout &&
              matchesTemplate(data, layout) &&
              (!c.contract || c.contract === data.contract),
            data.id + " đang thuộc kỳ mở. Hãy xử lý kỳ trước.",
          );
          c.staff[index] = data;
        }
      }
    }
    check(b.people.length <= 200, "Phòng thử hỗ trợ tối đa 200 hồ sơ.");
  } else if (a.op === "template") {
    verifyTemplate(a.data, catalog.items);
    const i = b.templates.findIndex((t) => t.id === a.data.id);
    check(
      !a.data.deleted &&
        !b.templates.some(
          (t) => t.id !== a.data.id && !t.deleted && t.name === a.data.name,
        ),
      "Mẫu bị xóa hoặc tên đã tồn tại.",
    );
    if (i < 0) b.templates.push(a.data);
    else {
      check(!b.templates[i].deleted, "Khôi phục mẫu trước khi sửa.");
      b.templates[i] = a.data;
    }
  } else if (a.op === "binTemplate") {
    const t = b.templates.find((x) => x.id === a.id);
    check(t, "Không có mẫu.");
    check(
      !b.periods.some((c) => !c.deleted && c.template === a.id),
      "Mẫu đã dùng trong bảng lương. Hãy tạo bản sao.",
    );
    t.deleted = !t.deleted;
  } else if (a.op === "policy") {
    const p = a.data;
    check(
      p.limits.every((x, i) => x > (p.limits[i - 1] ?? 0)) &&
        p.rates.every((x, i) => x >= (p.rates[i - 1] ?? 0)) &&
        totalRates(p.insurance) < 10000 &&
        p.caps.every((x) => x > 0) &&
        p.scale.every((v, i) => v > (p.scale[i - 1] ?? 0)),
      "Kiểm tra trần bảo hiểm, tỷ lệ, thang lương và bậc thuế tăng dần.",
    );
    b.policies.unshift(p);
  } else if (a.op === "settings") b.settings = a.data;
  else if (a.op === "star")
    b.stars = b.stars.includes(a.index)
      ? b.stars.filter((n) => n !== a.index)
      : [...b.stars, a.index];
  else if (a.op === "schedule" || a.op === "unschedule") {
    b.schedules = b.schedules.filter((s) => s.index !== a.index);
    if (a.op === "schedule")
      b.schedules.push({ index: a.index, day: a.day, email: a.email });
  } else if (a.op === "create") b.periods.unshift(makeCycle(b, a, uuid()));
  else {
    const c = b.periods.find((x) => x.id === a.period);
    check(c && (!c.deleted || a.op === "bin"), "Không tìm thấy kỳ.");
    const stage = (...allowed: number[]) =>
      check(
        allowed.includes(c.status),
        "Thao tác không phù hợp trạng thái kỳ.",
      );
    const slipFor = (person: string) =>
      c.slips.find((x) => x.person === person);
    if (
      [
        "pay",
        "handoff",
        "publish",
        "dispatch",
        "resend",
        "accept",
        "dispute",
        "remind",
      ].includes(a.op)
    ) {
      check(
        !b.periods.some(
          (v) => !v.deleted && v.adjusts === c.id && v.status === 5,
        ),
        "Bảng đã có kỳ điều chỉnh được khóa. Vui lòng đối chiếu kỳ mới.",
      );
    }
    switch (a.op) {
      case "bin":
        stage(0);
        if (c.deleted) {
          check(
            !b.periods.some(
              (x) =>
                !x.deleted &&
                x.month === c.month &&
                c.seq === x.seq &&
                x.adjusts === c.adjusts &&
                c.staff.some((e) => x.staff.some((y) => y.id === e.id)),
            ),
            "Đã có kỳ thay thế.",
          );
          refreshDraft(b, c);
        }
        c.deleted = !c.deleted;
        break;
      case "attendance":
      case "importPay":
      case "inputs": {
        if (a.op === "attendance") stage(0);
        else if (a.op === "importPay") stage(1, 2);
        else stage(0, 1, 2);
        check(
          new Set(a.lines.map((x) => x.id)).size === a.lines.length,
          "Có mã nhân viên trùng trong lần nhập.",
        );
        for (const x of a.lines) {
          const old = c.inputs.find((r) => r.id === x.id);
          check(old, "Không có nhân viên trong kỳ.");
          if (a.op === "attendance") old.days = x.days;
          else {
            check(
              old.days === x.days,
              "Chỉ Nhân sự được sửa công trước khi chốt.",
            );
            Object.assign(old, x);
          }
        }
        if (c.status === 2) {
          c.status = 1;
          c.rows = [];
        }
        if (a.op === "importPay") {
          calculate(b, c, catalog);
          check(
            !c.rows.some((r) => r.issue),
            "Bảng lương có lỗi. Kiểm tra trước khi nhập.",
          );
        }
        break;
      }
      case "seal": {
        stage(0);
        const t = currentTemplate(b, c);
        check(
          c.inputs.every((x) => x.days <= (t.format % 2 ? c.standard : t.days)),
          "Công vượt chuẩn.",
        );
        check(
          c.inputs.some((x) => x.days > 0),
          "Chưa có dữ liệu công.",
        );
        c.status = 1;
        break;
      }
      case "reopen":
        stage(1, 2);
        refreshDraft(b, c);
        c.reason = a.reason;
        c.status = 0;
        c.rows = [];
        break;
      case "calculate":
        stage(1, 2);
        calculate(b, c, catalog);
        break;
      case "submit":
        stage(2);
        check(
          c.rows.length === c.staff.length && !c.rows.some((r) => r.issue),
          "Vẫn có dòng lỗi.",
        );
        check(
          calculationCurrent(c, b, catalog),
          "Mẫu, ngân sách hoặc thông số đã đổi. Hãy tính lại.",
        );
        c.status = 3;
        c.reason = "";
        break;
      case "return":
        stage(3);
        c.status = 1;
        c.reason = a.reason;
        c.rows = [];
        break;
      case "approve":
        stage(3);
        check(c.maker !== actor, "Không thể tự duyệt.");
        check(
          calculationCurrent(c, b, catalog),
          "Căn cứ tính lương đã thay đổi. Hãy trả lại để Kế toán tính và trình lại.",
        );
        c.approver = actor;
        c.status = 4;
        break;
      case "lock":
        stage(4);
        c.status = 5;
        if (c.adjusts) {
          const previous = b.periods.find((x) => x.id === c.adjusts);
          if (previous) for (const slip of previous.slips) slip.obsolete = true;
        }
        break;
      case "handoff":
        stage(5);
        check(!c.adjusts, "Đối chiếu chênh lệch riêng cho kỳ điều chỉnh.");
        check(!c.handed, "Đã lập gói.");
        c.handed = true;
        break;
      case "pay":
        stage(5);
        check(!c.adjusts, "Đối chiếu chênh lệch riêng cho kỳ điều chỉnh.");
        check(!c.paid, "Đã chi mẫu.");
        check(
          !c.slips.some((s) => s.state === "Khiếu nại"),
          "Còn phiếu đang khiếu nại.",
        );
        c.paid = true;
        break;
      case "publish": {
        stage(5);
        check(
          !a.at || Date.parse(a.at) > Date.parse(now),
          "Giờ hẹn phải sau thời điểm hiện tại. Để trống nếu muốn gửi ngay.",
        );
        const when = a.at ? new Date(a.at).toISOString() : now;
        check(
          a.due >= dateVN(when) && a.due >= today,
          "Hạn xác nhận trước ngày gửi.",
        );
        for (const person of a.people) {
          check(
            !slipFor(person),
            "Đã phát hành hoặc hẹn giờ. Chọn gửi lại nếu cần.",
          );
          check(
            c.staff.some((e) => e.id === person) && address(b, c, person),
            "Có nhân viên thiếu địa chỉ nhận.",
          );
          c.slips.push(release(b, c, person, when, a.due, uuid(), !!a.at));
        }
        break;
      }
      case "dispatch": {
        stage(5);
        const due = c.slips.filter((s) => slipDue(s, Date.parse(now)));
        check(due.length > 0, "Chưa có phiếu đến hạn.");
        for (const s of due) s.state = "Chờ xác nhận";
        break;
      }
      case "remind":
      case "resend":
      case "answer": {
        stage(5);
        const slip = slipFor(a.person);
        check(slip && slip.state !== "Hẹn giờ", "Chưa phát hành phiếu.");
        if (a.op === "answer") {
          check(slip.state === "Khiếu nại", "Không có khiếu nại.");
          slip.answer = a.reason;
          (slip.thread ??= []).push({
            from: "finance",
            text: a.reason,
            at: now,
          });
          slip.state = "Đã phản hồi";
        } else {
          check(slip.state !== "Đã xác nhận", "Đã xác nhận.");
          if (a.op === "resend") slip.resends = (slip.resends ?? 0) + 1;
          else slip.reminders++;
          slip.lastDelivery = now;
        }
        break;
      }
      case "open":
      case "accept":
      case "dispute":
      case "print": {
        stage(5);
        const s = slipFor(owner);
        check(
          s && s.id === a.slip && s.state !== "Hẹn giờ",
          "Không tìm thấy phiếu.",
        );
        if (a.op === "print")
          check(
            s.viewed && s.presentation?.allowPrint !== false,
            "Chưa mở phiếu hoặc chưa được phép in phiếu.",
          );
        if (a.op === "open") s.viewed ||= now;
        else if (a.op !== "print") {
          check(s.viewed, "Cần mở phiếu trước.");
          check(
            ["Chờ xác nhận", "Đã phản hồi"].includes(s.state),
            "Phiếu đã được xử lý.",
          );
          if (a.op === "accept") s.state = "Đã xác nhận";
          else {
            s.question = a.reason;
            (s.thread ??= []).push({
              from: "employee",
              text: a.reason,
              at: now,
            });
            s.answer = "";
            s.state = "Khiếu nại";
          }
        }
        break;
      }
      case "compare": {
        stage(5);
        const diffs = compare(c, a.lines),
          keys = new Set(a.notes.map((n) => n.key));
        check(
          keys.size === a.notes.length &&
            diffs.length === keys.size &&
            diffs.every((d) => keys.has(d.key)),
          "Cần giải trình từng khoản chênh lệch.",
        );
        (c.reviews ??= []).unshift({
          lines: a.lines,
          source: a.source,
          at: now,
          revision: b.revision + 1,
          notes: a.notes,
        });
        break;
      }
      case "export":
        check(
          c.rows.length && !c.rows.some((r) => r.issue),
          "Chưa có bảng hợp lệ.",
        );
        break;
    }
  }
  b.revision++;
  b.logs.unshift({
    revision: b.revision,
    role: actor,
    at: now,
    op: operations[a.op],
    period: "period" in a ? a.period : "",
  });
  return b;
}
export function slipDue(s: Slip, now: number) {
  return s.state === "Hẹn giờ" && !s.obsolete && Date.parse(s.sent) <= now;
}
function totalRates(a: number[]) {
  return a.reduce((v, x) => v + x, 0);
}

export function project(b: Book, role: Role, unlocked = false): Book {
  if (role === "finance" || role === "director") return b;
  const view = structuredClone(b);
  view.logs = [];
  view.schedules = [];
  view.stars = [];
  view.policies = [];
  view.templates = [];
  view.settings = {
    ...view.settings,
    budget: 0,
    emailTitle: "",
    emailBody: "",
    manager: "",
    sender: "",
  };
  const limited = (e: Employee) => ({
    ...e,
    salary: 0,
    grade: 1,
    base: 0,
    target: 0,
    dependents: 0,
    email: "",
  });
  view.people =
    role === "hr"
      ? view.people.map(limited)
      : view.people.filter((e) => e.id === owner).map(limited);
  view.periods = view.periods.filter(
    (c) =>
      !c.deleted &&
      (role === "hr" ||
        (c.status === 5 &&
          c.slips.some((s) => s.person === owner && s.state !== "Hẹn giờ"))),
  );
  for (const c of view.periods) {
    delete c.policy;
    delete c.reviews;
    delete c.layout;
    c.limit = 0;
    c.reason = "";
    if (role === "hr") {
      const t = b.templates.find((t) => t.id === c.template);
      if (t && t.format % 2 === 0) c.standard = t.days;
    }
    c.staff =
      role === "hr"
        ? c.staff.map(limited)
        : c.staff.filter((e) => e.id === owner).map(limited);
    c.inputs =
      role === "hr"
        ? c.inputs.map((x) => ({ ...emptyInput(x.id), days: x.days }))
        : [];
    c.slips =
      role === "hr"
        ? []
        : c.slips.filter((s) => s.person === owner && s.state !== "Hẹn giờ");
    if (role === "employee" && b.settings.protect && !unlocked)
      for (const s of c.slips) {
        s.body = "";
        s.subject = "";
        s.note = "";
        s.question = "";
        s.answer = "";
        delete s.presentation;
        delete s.thread;
      }
    c.rows =
      role === "hr" || (b.settings.protect && !unlocked)
        ? []
        : c.rows.filter((r) => r.employee.id === owner);
    for (const r of c.rows) {
      r.company = 0;
      if (!c.slips[0]?.allowFormula)
        for (const extra of r.extras) extra.formula = "";
    }
  }
  return view;
}
