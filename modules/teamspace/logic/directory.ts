import { type Book, type Person, seed, schema, dayAt, units } from "./model";
import {
  type Directory,
  type Decision,
  type Profile,
  type Contract,
  type Gear,
  type Course,
  offices,
  contractSchema,
  orderSchema,
  gearSchema,
  studySchema,
  directorySchema,
  noticeTypes,
  intakeStages,
  exitStages,
} from "./people-data";
import { fields, checkRows, type Values } from "./inputs";

export const shiftDay = (day: string, n: number) =>
  dayAt(Date.parse(day) + n * 86400000);
export const distance = (day: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(day)) / 86400000);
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
export function at(p: Person, d: Directory, date: string) {
  const info = d.profiles[p.id] ?? blank(p);
  const orders = info.orders.filter((x) => x.on <= date);
  const quit = info.orders.find((x) => x.kind === "Nghỉ việc");
  const org =
    orders.filter((x) => x.kind !== "Nghỉ việc").at(-1)?.to ?? info.base;
  const contract = info.contracts
    .filter((x) => x.on <= date && x.kind !== "Phụ lục")
    .at(-1);
  const left = !!quit && quit.on <= date;
  const missing = d.docs.filter((x) => !info.files.includes(x));
  const debt = info.gear.filter((x) => !x.returned);
  const active = !left && p.joined <= date && p.phase === 2;
  const due = contract?.end ? distance(date, contract.end) : undefined;
  const status = left
    ? "Đã nghỉ"
    : active
      ? "Đang làm việc"
      : p.joined > date
        ? "Sắp nhận việc"
        : intakeStages[info.stage];
  return {
    ...p,
    ...org,
    info,
    contract,
    missing,
    debt,
    active,
    left,
    quit,
    due,
    status,
    percent: Math.round(
      (100 * (d.docs.length - missing.length)) / d.docs.length,
    ),
  };
}
export type Row = ReturnType<typeof at>;
export function scoped(b: Book, role: string, day: string) {
  const d = b.directory ?? emptyDirectory();
  return b.staff
    .filter((p) => role === "hr" || p.id === role)
    .map((p) => at(p, d, day))
    .filter((r) => role === "hr" || r.active);
}
export function presentation(day: string) {
  const source = seed(day);
  const d = emptyDirectory();
  const surnames = ["Nguyễn", "Trần", "Vũ", "Phạm", "Đặng", "Phan", "Lê", "Võ"];
  const names = [
    "An",
    "Bình",
    "Chi",
    "Duy",
    "Giang",
    "Hà",
    "Hân",
    "Hùng",
    "Lan",
    "Minh",
    "Nga",
    "Quân",
    "Quỳnh",
    "Sơn",
    "Toàn",
    "Trang",
  ];
  const staff = Array.from({ length: 248 }, (_, i): Person => {
    const org = i < 48 ? "VP" : i < 164 ? "CT" : "KHO";
    const title =
      org === "VP"
        ? ["Điều phối viên", "Chuyên viên", "Nhân viên kinh doanh"][i % 3]
        : org === "CT"
          ? "Kỹ thuật viên"
          : "Nhân viên xưởng";
    const p: Person = {
      id: "NS" + String(i + 1).padStart(3, "0"),
      name:
        surnames[Math.floor(i / 16) % 8] +
        " " +
        (i < 128 ? "Thanh" : "Minh") +
        " " +
        names[i % 16],
      joined: shiftDay(day, i < 12 ? -i : -32 - ((i * 17) % 1095)),
      phase: i < 234 ? 2 : 0,
      org,
      title,
      shift: org === "VP" ? "HC" : org === "CT" ? "CA_CT" : "CA_KHO",
    };
    const f = blank(p);
    const branch = org === "VP" ? offices[0] : offices[i % 3];
    f.base = {
      ...f.base,
      branch,
      department:
        org === "VP"
          ? ["Điều hành", "Marketing", "Kinh doanh"][i % 3]
          : units[org],
      team: i % 2 ? "Tổ A" : "Tổ B",
    };
    f.files = i >= 243 ? [] : d.docs.slice();
    f.birthday =
      "1994-" +
      shiftDay(day, i % 365)
        .slice(5)
        .replace("02-29", "02-28");
    if (i < 234)
      f.contracts.push({
        number: "HD-" + p.id,
        kind: i < 14 ? "Thử việc" : "Xác định thời hạn",
        on: p.joined,
        end: shiftDay(day, i < 8 ? i + 2 : 60 + i),
        signer: "Đại diện mẫu",
        terms: "Theo vị trí công tác",
      });
    else {
      f.due = shiftDay(day, i - 240);
      f.stage = i < 243 ? 2 : 0;
    }
    d.profiles[p.id] = f;
    return p;
  });
  return schema.parse({
    ...source,
    staff,
    tasks: [],
    entries: [],
    closed: [],
    checks: {},
    directory: d,
  });
}
export function dueNotices(
  rows: Row[],
  d: Directory,
  today: string,
  linked?: Set<string>,
) {
  const out: {
    key: string;
    id: string;
    name: string;
    kind: (typeof noticeTypes)[number];
    note: string;
    date: string;
    done: boolean;
    tab: number;
  }[] = [];
  for (const p of rows) {
    function push(
      kind: (typeof noticeTypes)[number],
      note: string,
      tab: number,
      date = "",
      ref = "",
    ) {
      const threshold = d.reminders[kind];
      if (date && distance(today, date) > (threshold ?? 0)) return;
      const key = [p.id, kind, date, ref || note].join("|");
      out.push({
        key,
        id: p.id,
        name: p.name,
        kind,
        note,
        date,
        done: d.handled.includes(key),
        tab,
      });
    }
    if (!p.left) {
      if (p.contract?.end)
        push(
          p.contract.kind === "Thử việc" ? "Thử việc" : "Hợp đồng",
          p.contract.number,
          1,
          p.contract.end,
        );
      if (p.missing.length)
        push(
          "Giấy tờ",
          "Thiếu " + p.missing.length + " giấy tờ",
          4,
          "",
          p.missing.join("/"),
        );
      for (const course of p.info.courses)
        if (course.end) push("Chứng chỉ", course.name, 6, course.end);
      for (const [date, kind] of [
        [p.info.birthday, "Sinh nhật"],
        [p.joined, "Thâm niên"],
      ] as const) {
        if (!date || date.slice(0, 4) >= today.slice(0, 4)) continue;
        let next = today.slice(0, 4) + date.slice(4);
        if (next < today)
          next = String(Number(today.slice(0, 4)) + 1) + date.slice(4);
        if (new Date(next).toISOString().slice(0, 10) !== next) continue;
        push(
          kind,
          kind === "Sinh nhật" ? "Ngày sinh" : "Kỷ niệm ngày vào làm",
          0,
          next,
        );
      }
      if (linked && !linked.has(p.id) && p.active)
        push("Đối chiếu mã", "Chưa xác minh với Chấm công", 0);
    }
    if (p.quit && p.info.exit < 4) {
      push("Nghỉ việc", exitStages[p.info.exit], 2, p.info.due);
      if (p.debt.length)
        push(
          "Tài sản",
          "Còn " + p.debt.length + " mục chưa trả",
          p.debt.some((g) => g.kind === "Tài sản") ? 5 : 3,
        );
    } else if (!p.active && !p.left)
      push("Tiếp nhận", intakeStages[p.info.stage], 0, p.info.due);
  }
  return out.sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.date || "9999").localeCompare(b.date || "9999"),
  );
}
export type Change =
  | {
      kind: "edit";
      name: string;
      birthday: string;
      benefits: string;
      owner: string;
      due: string;
      files: string[];
    }
  | { kind: "contract"; value: Contract }
  | { kind: "order"; value: Decision }
  | { kind: "gear"; value: Gear }
  | { kind: "receive" | "return"; index: number }
  | { kind: "course"; value: Course }
  | { kind: "stage"; from: number; exit: boolean; confirmed: boolean }
  | { kind: "notice"; key: string }
  | {
      kind: "settings";
      docs: string[];
      targets: Directory["targets"];
      reminders: Directory["reminders"];
      handover: boolean;
    }
  | { kind: "import"; rows: Values[] }
  | { kind: "print" | "export"; count: number };

function checkTree(b: Book, d: Directory, date: string) {
  const rows = b.staff.map((p) => at(p, d, date));
  const map = new Map(rows.map((r) => [r.id, r.manager]));
  for (const r of rows) {
    const path = new Set([r.id]);
    let id = r.manager;
    while (id) {
      if (path.has(id)) throw Error("Cấp quản lý tạo thành vòng lặp.");
      path.add(id);
      id = map.get(id) ?? "";
    }
  }
}
export function applyChange(
  source: Book,
  role: string,
  id: string,
  c: Change,
  now: string,
  rev: number,
) {
  if (role !== "hr") throw Error("Bạn không có quyền thực hiện.");
  if (rev !== source.rev)
    throw Error("Hồ sơ đã thay đổi. Tải lại trước khi lưu.");
  const today = dayAt(Date.parse(now));
  const b = structuredClone(source);
  const d = b.directory ?? emptyDirectory();
  b.directory = d;
  let action = "",
    details = "";
  if (c.kind === "import") {
    if (!c.rows.length || c.rows.length > 500)
      throw Error("Chọn từ 1 đến 500 dòng.");
    const result = checkRows(
      "people",
      b,
      fields("people", b, today.slice(0, 7), today),
      c.rows,
    );
    if (!result.ok) throw Error("Lô đã thay đổi hoặc có dòng không hợp lệ.");
    b.staff = result.next.staff;
    action = "Nhập hồ sơ";
    details = c.rows.length + " hồ sơ mới";
  } else if (c.kind === "settings") {
    if (new Set(c.docs).size !== c.docs.length || !c.docs.length)
      throw Error("Cần ít nhất một giấy tờ và không trùng tên.");
    d.docs = c.docs;
    d.reminders = c.reminders;
    d.targets = c.targets;
    b.config.requireHandover = c.handover;
    action = "Cập nhật thiết lập";
  } else if (c.kind === "export" || c.kind === "print") {
    action = c.kind === "export" ? "Xuất Excel" : "Mở bản in";
    details = String(c.count) + " dòng";
  } else {
    const p = b.staff.find((x) => x.id === id);
    if (!p) throw Error("Không có hồ sơ.");
    const r = at(p, d, today),
      f = r.info;
    d.profiles[id] = f;
    if (c.kind === "notice") {
      if (!c.key.startsWith(id + "|") || d.handled.includes(c.key))
        throw Error("Đã xử lý nhắc việc.");
      d.handled.push(c.key);
      action = "Đã xem và xử lý nhắc việc";
    } else if (c.kind === "edit") {
      if (!c.name.trim() || /^[=+@-]/.test(c.name.trim()) || c.birthday > today)
        throw Error("Kiểm tra tên và ngày sinh.");
      const changes = [
        p.name !== c.name ? "Họ tên" : "",
        f.birthday !== c.birthday ? "Ngày sinh" : "",
        f.files.join() !== c.files.join() ? "Giấy tờ" : "",
        f.benefits !== c.benefits ? "Phúc lợi" : "",
        "Người phụ trách và hạn",
      ].filter(Boolean);
      p.name = c.name.trim();
      f.birthday = c.birthday;
      f.benefits = c.benefits;
      f.files = c.files;
      f.owner = c.owner;
      f.due = c.due;
      action = "Sửa hồ sơ";
      details = changes.join(" · ");
    } else if (c.kind === "contract") {
      const x = contractSchema.parse(c.value);
      if (
        r.left ||
        x.on < p.joined ||
        (x.end && x.end < x.on) ||
        (!x.end &&
          ["Gia hạn", "Thử việc", "Xác định thời hạn"].includes(x.kind)) ||
        (x.kind === "Không xác định thời hạn" && x.end)
      )
        throw Error("Kiểm tra thời hạn và ngày vào làm.");
      if (f.contracts.some((y) => y.number === x.number))
        throw Error("Số hợp đồng đã tồn tại.");
      if (
        x.on < (f.contracts.at(-1)?.on ?? "") ||
        (["Phụ lục", "Gia hạn"].includes(x.kind) && !f.contracts.length)
      )
        throw Error("Cần hợp đồng gốc và đúng thứ tự ngày hiệu lực.");
      f.contracts.push(x);
      action = "Ghi nhận " + x.kind;
      details = x.number + " · " + x.on;
    } else if (c.kind === "order") {
      const x = orderSchema.parse(c.value);
      if (
        r.quit ||
        x.signed > today ||
        x.on < x.signed ||
        x.on < p.joined ||
        x.on < (f.orders.at(-1)?.on ?? "") ||
        f.orders.some((y) => y.number === x.number)
      )
        throw Error(
          "Kiểm tra quyết định nghỉ việc, số trùng và ngày hiệu lực.",
        );
      if (
        x.to.manager &&
        !b.staff.some((y) => y.id === x.to.manager && at(y, d, x.on).active)
      )
        throw Error("Người quản lý không còn hoạt động.");
      const prev = at(p, d, x.on);
      f.orders.push(x);
      if (x.kind === "Nghỉ việc") {
        f.since = today;
        f.due = x.on;
      } else
        for (const date of new Set([
          x.on,
          ...Object.values(d.profiles)
            .flatMap((y) => y.orders.map((o) => o.on))
            .filter((day) => day > x.on),
        ]))
          checkTree(b, d, date);
      action = x.kind;
      details =
        x.number +
        " · " +
        x.on +
        (x.kind === "Nghỉ việc"
          ? ""
          : " · " +
            prev.title +
            " → " +
            x.to.title +
            " · " +
            prev.department +
            " → " +
            x.to.department);
    } else if (c.kind === "gear") {
      const x = gearSchema.parse(c.value);
      if (
        r.left ||
        x.returned ||
        x.date > today ||
        x.received > today ||
        (x.received && x.received < x.date)
      )
        throw Error("Kiểm tra ngày cấp và nhận.");
      f.gear.push(x);
      action = "Cấp phát";
      details = x.item + " × " + x.qty;
    } else if (c.kind === "receive" || c.kind === "return") {
      const x = f.gear[c.index];
      if (
        !x ||
        x.returned ||
        (c.kind === "receive" ? !!x.received : !x.received)
      )
        throw Error("Trạng thái cấp phát không phù hợp.");
      if (c.kind === "receive") x.received = today;
      else x.returned = today;
      action = c.kind === "receive" ? "Đã nhận" : "Thu hồi";
      details = x.item + " × " + x.qty;
    } else if (c.kind === "course") {
      const x = studySchema.parse(c.value);
      if (x.end && x.end < x.issued) throw Error("Hạn chứng chỉ không hợp lệ.");
      f.courses.push(x);
      action = "Ghi nhận đào tạo";
      details = x.name;
    } else if (c.kind === "stage") {
      const step = c.exit ? f.exit : f.stage;
      if (
        !c.confirmed ||
        step !== c.from ||
        c.exit !== !!r.quit ||
        step >= (c.exit ? 4 : 6)
      )
        throw Error("Xác nhận đúng bước hiện tại.");
      if (c.exit) {
        if (step >= 2 && r.debt.length)
          throw Error("Cần thu hồi hết tài sản và đồng phục.");
        if (step === 3 && !r.left) throw Error("Chưa tới ngày nghỉ việc.");
        f.exit++;
        action = exitStages[f.exit];
      } else {
        if (step >= 1 && r.missing.length)
          throw Error("Còn thiếu giấy tờ. Mở Sửa hồ sơ để bổ sung.");
        if (step >= 2 && (!r.contract || (r.due !== undefined && r.due < 0)))
          throw Error("Cần hợp đồng có hiệu lực.");
        f.stage++;
        if (f.stage === 3 && !b.config.requireHandover) f.stage++;
        p.phase = f.stage >= 4 ? 2 : f.stage >= 3 ? 1 : 0;
        action = intakeStages[f.stage];
      }
      f.since = today;
    }
  }
  d.events.unshift({ id, at: now, actor: "Nhân sự", action, details });
  directorySchema.parse(d);
  return schema.parse({ ...b, rev: rev + 1 });
}
