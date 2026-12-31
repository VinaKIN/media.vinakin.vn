import {
  validateContract,
  readiness,
  setStandard,
  recordOriginal,
} from "./readiness";
import type { StandardAction } from "./standards";
import { changePersonal, publicCards, type PersonalAction } from "./personal";
import {
  topicTitles,
  type Operation,
  enqueue,
  attach,
  configure,
  operate,
  validateRow,
  recordChange,
} from "./operations";
import { checkExtra } from "./intake";
import type { Topic } from "./people-data";
import { type Book, type Person, seed, schema, dayAt, units } from "./model";
import {
  type Directory,
  type Decision,
  type Contract,
  type Gear,
  type Course,
  offices,
  contractSchema,
  orderSchema,
  gearSchema,
  studySchema,
  noticeTypes,
  intakeStages,
  exitStages,
} from "./people-data";
import type { Values } from "./inputs";
import {
  emptyDirectory,
  blank,
  checkPeople,
  validateDetails,
  intakeDetails,
} from "./intake";
export { emptyDirectory, blank } from "./intake";

export const shiftDay = (day: string, n: number) =>
  dayAt(Date.parse(day) + n * 86400000);
export const distance = (day: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(day)) / 86400000);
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
export function listedCards(b: Book, day: string) {
  const directory = b.directory ?? emptyDirectory();
  return publicCards(
    b.staff
      .filter((p) => directory.profiles[p.id]?.personal?.about?.listed)
      .map((p) => at(p, directory, day)),
  );
}
export function scoped(b: Book, role: string, day: string) {
  const d = b.directory ?? emptyDirectory();
  return b.staff
    .filter((p) => role === "hr" || p.id === role)
    .map((p) => at(p, d, day))
    .filter((r) => role === "hr" || r.active)
    .map((r) => {
      if (role === "hr") return r;
      const extra = Object.fromEntries(
        Object.entries(r.info.extra ?? {}).filter(
          ([key]) => d.fields?.[Number(key.slice(1))]?.self,
        ),
      );
      const details = Object.fromEntries(
        Object.entries(r.info.details ?? {}).filter(([key]) =>
          intakeDetails.some((f) => f.key === key && f.group !== "Ứng tuyển"),
        ),
      );
      return { ...r, info: { ...r.info, standard: undefined, extra, details } };
    });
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
    if (i < 14) f.stage = 5;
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
  manager = true,
  payroll?: Map<string, boolean>,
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
  const phones = new Map<string, number>();
  for (const x of rows) {
    const n = x.info.details?.phone;
    if (n) phones.set(n, (phones.get(n) ?? 0) + 1);
  }
  const pending = new Set(
    (d.packets ?? [])
      .filter((x) => x.status === "Bị chặn" || x.status === "Chờ đối chiếu")
      .map((x) => x.id),
  );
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
    if (manager) {
      if (payroll && (p.active || p.left)) {
        const status = payroll.get(p.info.standard?.payroll || p.id);
        if ((p.active && status !== true) || (p.left && status === true))
          push(
            "Đấu nối",
            status === undefined
              ? "Chưa khớp mã Bảng lương"
              : "Trạng thái Bảng lương khác hồ sơ",
            9,
          );
      }
      if (pending.has(p.id))
        push("Đấu nối", "Cần kiểm tra biên nhận liên ứng dụng", 9);
      if (p.left && !p.info.standard?.lockedAt)
        push("Tài khoản", "Chưa có xác nhận khóa tài khoản", 9);
      if (p.left && (!p.info.standard?.receipt || !p.info.standard?.returnedTo))
        push("Nghỉ việc", "Chưa đủ biên nhận bàn giao", 9);
      if (!p.left) {
        const q = readiness(p, d, today);
        if (q.missing.length)
          push(
            "Xác minh",
            "Chờ đối chiếu " + q.missing.length + " giấy tờ",
            4,
            "",
            q.missing.join("/"),
          );
        const phone = p.info.details?.phone;
        if (!phone || !p.info.details?.emergencyPhone)
          push("Liên hệ", "Thiếu số cá nhân hoặc số khẩn cấp", 0);
        if (phone && (phones.get(phone) ?? 0) > 1)
          push("Kiểm tra dữ liệu", "Trùng điện thoại, cần kiểm tra", 0);
        if (
          p.active &&
          !p.info.standard?.account &&
          p.info.details?.emailStatus !== "Không áp dụng"
        )
          push("Tài khoản", "Chưa đối chiếu VinaKIN ID", 9);
        if ((p.info.stage === 6 || p.info.stage === 5) && q.blocks.length)
          push("Kiểm tra dữ liệu", q.blocks[0], 9);
        for (const g of p.debt)
          if (g.expires) push("Bảo hộ", g.item, 3, g.expires);
      }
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
      if (
        linked &&
        !linked.has(p.info.standard?.attendance || p.id) &&
        p.active
      )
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
import {circleList,updateGroups,type TeamChange} from "./groups";
import {changeRoster,type RosterChange} from "./roster";
export type Change =
  | RosterChange
  | TeamChange
  | { kind: "readPhoto"; slot: string; index: number }
  | StandardAction
  | PersonalAction
  | Operation
  | {
      kind: "edit";
      name: string;
      birthday: string;
      benefits: string;
      owner: string;
      due: string;
      files: string[];
      details?: Values;
      extra?: Values;
      shift?: string;
      branch?: string;
    }
  | { kind: "capacity"; targets: Record<string, number> }
  | { kind: "contract"; value: Contract }
  | { kind: "order"; value: Decision }
  | { kind: "gear"; value: Gear }
  | { kind: "receive" | "return"; index: number; condition?: string }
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
  | { kind: "import"; rows: Values[]; mode?: "update" | "create" | "both" }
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
): Book {
  const b = structuredClone(source);
  mutate(b, role, id, c, now, rev);
  return schema.parse({ ...b, rev: rev + 1 });
}
function mutate(
  source: Book,
  role: string,
  id: string,
  c: Change,
  now: string,
  rev: number,
) {
  const teamAction=c.kind==="circle"||c.kind==="rankCircle"||c.kind==="partners";
  if (
    !teamAction && role !== "hr" &&
    (!(
      [
        "about",
        "photos",
        "choosePhoto",
        "suggestContact",
        "readPhoto",
      ].includes(c.kind) ||
      c.kind === "reply" ||
      c.kind === "upload" ||
      c.kind === "readFile"
    ) ||
      id !== role ||
      !scoped(source, role, dayAt(Date.parse(now))).length)
  )
    throw Error("Bạn không có quyền thực hiện.");
  if (rev !== source.rev)
    throw Error("Hồ sơ đã thay đổi. Tải lại trước khi lưu.");
  const today = dayAt(Date.parse(now));
  const b = source;
  const d = b.directory ?? emptyDirectory();
  b.directory = d;
  let action = "",
    details = "";
  if (c.kind === "capacity") {
    const teams = circleList(d);
    const ids = new Set(teams.map(g => g.id));
    if (Object.entries(c.targets).some(([key, value]) =>
      !ids.has(key) || !Number.isSafeInteger(value) || value < 0
    )) throw Error("Kiểm tra lại nhóm và định biên. Chỉ nhập số nguyên không âm.");
    const changes = teams.filter(g => d.teamTargets?.[g.id] !== c.targets[g.id]);
    if (!changes.length) throw Error("Chưa thay đổi định biên.");
    action = "Định biên theo nhóm";
    details = changes.map(g => g.name + " · " + (d.teamTargets?.[g.id] ?? "—") + " → " + (c.targets[g.id] ?? "—")).join(", ");
    d.teamTargets = {...c.targets};
  } else if(c.kind==="sortTeams"||c.kind==="archiveProfile"||c.kind==="restoreProfile"){
    [action,details]=changeRoster(d,id,c,b.staff.map(p=>at(p,d,today)),now);
  } else if (teamAction) {
    [action,details]=updateGroups(d,role,id,c,b.staff.filter(p=>!d.rosterBin?.some(x=>x.id===p.id)).map(p=>at(p,d,today)));
  } else if (c.kind === "undoUpdate") {
    const snap = d.undoUpdate;
    if (!snap || snap.revision !== rev || rev !== c.revision)
      throw Error("Lô đã thay đổi, không thể hoàn tác.");
    for (const { id: code, ...values } of snap.rows)
      Object.assign(d.profiles[code], values);
    delete d.undoUpdate;
    action = "Hoàn tác cập nhật Excel";
    details = snap.rows.length + " dòng";
  } else if (c.kind === "readPhoto") {
    if (d.profiles[id]?.personal?.images[c.index]?.slot !== c.slot)
      throw Error("Không có ảnh.");
    action = "Xem phiên bản ảnh";
  } else if (
    c.kind === "photos" ||
    c.kind === "choosePhoto" ||
    c.kind === "about" ||
    c.kind === "suggestContact" ||
    c.kind === "reviewContact"
  ) {
    action = changePersonal(b, d, id, role, c, now, today);
  } else if (c.kind === "field" || c.kind === "catalog") {
    action = configure(b, d, today, c);
  } else if (
    c.kind === "stageBatch" ||
    c.kind === "applyBatch" ||
    c.kind === "cancelBatch"
  ) {
    const queue = (d.batches ??= []);
    if (c.kind === "stageBatch") {
      if (!c.rows.length || c.rows.length > 500) throw Error("Cần 1–500 dòng.");
      const rows = c.rows.map((r) => validateRow(c.topic, r, today));
      const existing = new Set(
        queue
          .filter((x) => x.topic === c.topic && x.status === "Nháp")
          .flatMap((x) => x.rows.map((v) => JSON.stringify(v))),
      );
      if (rows.some((r) => existing.has(JSON.stringify(r))))
        throw Error("Dòng đã có trong lô nháp.");
      if (
        c.topic === "standard" &&
        new Set(rows.map((v) => v.id)).size !== rows.length
      )
        throw Error("Trùng mã nhân viên trong lô dữ liệu chuẩn.");
      runBatch(b, c.topic, rows, now);
      queue.unshift({
        batch: rev + 1,
        at: now,
        topic: c.topic,
        rows,
        status: "Nháp",
      });
      action = "Lưu nháp Excel";
      details = rows.length + " dòng";
    } else {
      const x = queue.find((x) => x.batch === c.batch && x.status === "Nháp");
      if (!x) throw Error("Lô không còn chờ kiểm tra.");
      if (c.kind === "applyBatch") {
        const result = runBatch(b, x.topic, x.rows, now);
        b.staff = result.staff;
        d.profiles = result.directory!.profiles;
        d.events = result.directory!.events;
        d.packets = result.directory!.packets;
        x.status = "Đã áp dụng";
        action = "Áp dụng lô Excel";
      } else {
        x.status = "Đã hủy";
        action = "Hủy lô nháp";
      }
      details = "Lô " + x.batch + " · " + x.rows.length + " dòng";
    }
  } else if (c.kind === "upload") {
    if (!c.files.length || c.files.length > 500)
      throw Error("Kiểm tra số tệp.");
    for (const x of c.files) {
      const p = b.staff.find((y) => y.id === x.id);
      if (
        !p ||
        (role !== "hr" && role !== x.id) ||
        (!d.docs.includes(x.item) &&
          !Object.values(topicTitles).includes(x.item))
      )
        throw Error("Không thể nộp tệp.");
      const r = at(p, d, today);
      d.profiles[x.id] = r.info;
      if (
        role === "hr" &&
        !r.info.requests?.some(
          (t) => t.item === x.item && t.state !== "Đã xác minh",
        )
      )
        (r.info.requests ??= []).push({
          item: x.item,
          state: "Chờ bổ sung",
          due: "",
          messages: [],
          versions: [],
        });
      attach(r, x.item, x.file, now);
      enqueue(d, x.id, "Workflow", "Có bản nộp chờ kiểm tra", now);
    }
    action = "Nộp tài liệu";
    details = c.files.length + " tệp";
  } else if (c.kind === "import") {
    if (!c.rows.length || c.rows.length > 500)
      throw Error("Chọn từ 1 đến 500 dòng.");
    const update = c.mode === "both" ? "both" : c.mode === "update";
    const result = checkPeople(b, c.rows, today, update);
    if (!result.ok)
      throw Error(
        Object.values(
          result.issues.find((x) => Object.keys(x).length) ?? {},
        )[0] || "Kiểm tra lại các dòng nhập.",
      );
    const ids = c.rows.map((v) => v.id.trim().toUpperCase());
    const prior = ids.map((code) => {
      const old = d.profiles[code];
      return {
        id: code,
        details: old?.details,
        birthday: old?.birthday ?? "",
        extra: old?.extra,
      };
    });
    const accountChanges = prior.filter((before) => {
      const after = result.next.directory!.profiles[before.id].details;
      return (
        before.details?.workEmail !== after?.workEmail ||
        (before.details?.emailStatus !== after?.emailStatus &&
          after?.emailStatus === "Đã thu hồi")
      );
    });
    for (const change of accountChanges)
      enqueue(
        d,
        change.id,
        "VinaKIN ID",
        result.next.directory!.profiles[change.id].details?.emailStatus ===
          "Đã thu hồi"
          ? "Thu hồi email"
          : "Đối chiếu email",
        now,
      );
    d.undoUpdate =
      update &&
      !accountChanges.length &&
      ids.every((code) => b.staff.some((x) => x.id === code))
        ? { revision: rev + 1, rows: prior }
        : undefined;
    b.staff = result.next.staff;
    d.profiles = result.next.directory!.profiles;
    action =
      update === "both"
        ? "Nhập và cập nhật Excel"
        : update
          ? "Cập nhật từ Excel"
          : "Nhập hồ sơ";
    details =
      c.rows.length +
      (update === "both" ? " dòng" : update ? " hồ sơ cập nhật" : " hồ sơ mới");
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
    if (c.kind === "standard") {
      details = setStandard(r, d, b.staff, c.values, today, now);
      action = "Cập nhật dữ liệu chuẩn";
    } else if (c.kind === "original") {
      recordOriginal(r, d, c.item, c.note, now);
      action = "Xác minh bản giấy";
      details = c.item;
    } else if (
      c.kind === "request" ||
      c.kind === "reply" ||
      c.kind === "verify" ||
      c.kind === "returnFile" ||
      c.kind === "dispatch" ||
      c.kind === "deliver" ||
      c.kind === "paper" ||
      c.kind === "readFile"
    ) {
      action = operate(d, r, role, c, now);
    } else if (c.kind === "notice") {
      if (!c.key.startsWith(id + "|") || d.handled.includes(c.key))
        throw Error("Đã xử lý nhắc việc.");
      d.handled.push(c.key);
      action = "Đã xem và xử lý nhắc việc";
    } else if (c.kind === "edit") {
      const before = JSON.stringify(f.details ?? {});
      if (!c.name.trim() || /^[=+@-]/.test(c.name.trim()) || c.birthday > today)
        throw Error("Kiểm tra tên và ngày sinh.");
      const errors: Values = {};
      if (c.birthday !== f.birthday || c.details) {
        const detail = validateDetails(
          b,
          id,
          p.joined,
          c.birthday,
          { ...f.details, ...c.details },
          errors,
        );
        if (Object.keys(errors).length) throw Error(Object.values(errors)[0]);
        if (
          f.details?.workEmail &&
          !detail.workEmail &&
          detail.emailStatus !== "Đã thu hồi"
        )
          throw Error("Chọn Đã thu hồi khi gỡ email cơ quan.");
        if (f.details?.workEmail !== detail.workEmail)
          enqueue(
            d,
            id,
            "VinaKIN ID",
            detail.workEmail ? "Đối chiếu email" : "Thu hồi email",
            now,
          );
        f.details = detail;
      }
      if (c.branch) {
        const office = offices.find((o) => o === c.branch);
        if (!office || f.base.branch !== "Chưa xác định" || f.orders.length)
          throw Error("Kiểm tra lại chi nhánh.");
        f.base.branch = office;
      }
      if (c.shift !== undefined && c.shift !== p.shift) {
        if (p.shift || !["HC", "CA_CT", "CA_KHO"].includes(c.shift))
          throw Error("Chỉ xếp ca cho hồ sơ đang chờ.");
        p.shift = c.shift as Person["shift"];
      }
      const changes = [
        before !== JSON.stringify(f.details ?? {})
          ? "Liên hệ và ứng tuyển"
          : "",
        c.branch ? "Chi nhánh" : "",
        c.shift && c.shift !== r.shift ? "Ca làm việc" : "",
        p.name !== c.name ? "Họ tên" : "",
        f.birthday !== c.birthday ? "Ngày sinh" : "",
        f.files.join() !== c.files.join() ? "Giấy tờ" : "",
        f.benefits !== c.benefits ? "Phúc lợi" : "",
        c.owner !== f.owner || c.due !== f.due ? "Người phụ trách và hạn" : "",
      ].filter(Boolean);
      p.name = c.name.trim();
      f.birthday = c.birthday;
      f.benefits = c.benefits;
      if (c.extra) f.extra = checkExtra(b, today, c.extra);
      if (
        c.files.some(
          (item) =>
            !f.files.includes(item) &&
            f.requests?.some(
              (x) => x.item === item && x.state !== "Đã xác minh",
            ),
        )
      )
        throw Error("Xác minh bản nộp tại yêu cầu đang mở trước.");
      f.files = c.files;
      f.owner = c.owner;
      f.due = c.due;
      action = "Sửa hồ sơ";
      details = changes.join(" · ") || "Không đổi thông tin";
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
      if (
        f.contracts.some(
          (y) => y.number.toUpperCase() === x.number.toUpperCase(),
        )
      )
        throw Error("Số hợp đồng đã tồn tại.");
      if (
        x.on < (f.contracts.at(-1)?.on ?? "") ||
        (["Phụ lục", "Gia hạn"].includes(x.kind) && !f.contracts.length)
      )
        throw Error("Cần hợp đồng gốc và đúng thứ tự ngày hiệu lực.");
      validateContract(f.contracts, x, today);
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
      for (const target of [
        "Workflow",
        "CRM Kinh doanh",
        "Chấm công & Đơn từ",
        "VinaKIN ID",
        "Bảng lương",
        "Kho",
      ] as const)
        enqueue(d, id, target, x.kind + " · " + x.on, now);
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
      if (x.expires && x.expires < x.date)
        throw Error("Hạn bảo hộ trước ngày cấp.");
      if (
        x.serial &&
        (x.qty !== 1 ||
          Object.values(d.profiles).some((a) =>
            a.gear.some(
              (g) =>
                !g.returned &&
                g.serial?.toUpperCase() === x.serial?.toUpperCase(),
            ),
          ))
      )
        throw Error("Mỗi số sê-ri chỉ cấp cho một thiết bị chưa trả.");
      f.gear.push(x);
      enqueue(d, id, "Kho", "Kiểm tra bàn giao", now);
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
      else {
        x.returned = today;
        x.condition = c.condition?.trim() || undefined;
        enqueue(d, id, "Kho", "Đã thu hồi tài sản", now);
      }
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
        if (
          step === 3 &&
          (!f.standard?.receipt ||
            !f.standard.returnedTo ||
            !f.standard.lockedAt)
        )
          throw Error(
            "Cần biên nhận bàn giao và xác nhận khóa tài khoản tại Dữ liệu & vòng đời.",
          );
        f.exit++;
        action = exitStages[f.exit];
      } else {
        if (step >= 2 && !p.shift)
          throw Error("Cần xếp ca trong Sửa hồ sơ trước khi nhận việc.");
        if (step >= 1 && r.missing.length)
          throw Error("Còn thiếu giấy tờ. Mở Sửa hồ sơ để bổ sung.");
        if (step >= 2 && (!r.contract || (r.due !== undefined && r.due < 0)))
          throw Error("Cần hợp đồng có hiệu lực.");
        if (step === 5) {
          const blockers = readiness(r, d, today).blocks;
          if (blockers.length) throw Error(blockers[0]);
          f.officialOn = today;
        }
        f.stage++;
        if (f.stage === 3 && !b.config.requireHandover) f.stage++;
        p.phase = f.stage >= 4 ? 2 : f.stage >= 3 ? 1 : 0;
        if (f.stage === 4 || f.stage === 6) {
          for (const target of [
            "Workflow",
            "Chấm công & Đơn từ",
            "Bảng lương",
            "VinaKIN ID",
          ] as const)
            enqueue(d, id, target, intakeStages[f.stage], now);
        }
        action = intakeStages[f.stage];
      }
      f.since = today;
    }
  }
  if (!action) throw Error("Thao tác không được hỗ trợ.");
  if (d.undoUpdate && d.undoUpdate.revision <= rev) delete d.undoUpdate;
  d.events.unshift({
    id,
    at: now,
    actor: role === "hr" ? "Nhân sự" : role==="operations"?"Vận hành":teamAction?role:"Nhân viên",
    action,
    details,
  });
  return b;
}

export function runBatch(
  source: Book,
  topic: Topic,
  rows: Values[],
  now: string,
) {
  const current = structuredClone(source);
  const today = dayAt(Date.parse(now));
  for (const raw of rows) {
    const v = validateRow(topic, raw, today);
    const p = current.staff.find((x) => x.id === v.id);
    if (!p) throw Error("Không tìm thấy mã nhân viên.");
    const r = at(p, current.directory ?? emptyDirectory(), v.on || today);
    mutate(current, "hr", p.id, recordChange(topic, v, r), now, current.rev);
  }
  return current;
}

export function previewBatch(
  source: Book,
  topic: Topic,
  rows: Values[],
  today: string,
) {
  const now = today + "T05:00:00Z";
  const current = structuredClone(source);
  return rows.map((raw) => {
    try {
      const v = validateRow(topic, raw, today);
      const person = current.staff.find((p) => p.id === v.id);
      if (!person) throw Error("Không tìm thấy mã nhân viên.");
      const r = at(
        person,
        current.directory ?? emptyDirectory(),
        v.on || today,
      );
      mutate(current, "hr", v.id, recordChange(topic, v, r), now, current.rev);
      return {} as Values;
    } catch (e) {
      return {
        row:
          e instanceof Error && e.name === "Error"
            ? e.message
            : "Kiểm tra định dạng, ngày và loại nghiệp vụ.",
      } as Values;
    }
  });
}
