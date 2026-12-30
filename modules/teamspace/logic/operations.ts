import { standardLabels, standardGroups } from "./standards";
import {
  type Attachment,
  type Directory,
  type Topic,
  type Profile,
  targets,
  fileSchema,
  extraFieldSchema,
  topics,
} from "./people-data";
import { type Book, fold, dayAt } from "./model";
import {
  type IntakeField,
  normalizeHeader,
  restrictedHeader,
  aliases,
  extendable,
  intakeFields,
} from "./intake";
import type { Values } from "./inputs";
import type { Row, Change } from "./directory";
import type { z } from "zod";
export const topicTitles: Record<Topic, string> = {
  standard: "Dữ liệu & vòng đời",
  contracts: "Hợp đồng & Phụ lục",
  changes: "Quá trình công tác",
  equipment: "Đồng phục & Bảo hộ",
  assets: "Tài sản & Bàn giao",
  courses: "Đào tạo & Chứng chỉ",
  papers: "Giấy tờ & Phúc lợi",
  exit: "Quyết định nghỉ việc",
};
export const isTopic = (s: string): s is Topic => topics.some((t) => t === s);
export type Operation =
  | { kind: "field"; field: z.infer<typeof extraFieldSchema> }
  | { kind: "catalog"; key: string; values: string[] }
  | { kind: "stageBatch"; topic: Topic; rows: Values[] }
  | { kind: "applyBatch" | "cancelBatch"; batch: number }
  | { kind: "paper"; item: string; note: string }
  | { kind: "request"; item: string; due: string }
  | { kind: "reply" | "returnFile" | "verify"; index: number; text: string }
  | { kind: "upload"; files: { id: string; item: string; file: Attachment }[] }
  | { kind: "dispatch"; target: (typeof targets)[number] }
  | {
      kind: "deliver";
      code: number;
      result: "lost" | "denied" | "accepted" | "resume";
    }
  | { kind: "readFile"; index: number; version: number };
export function businessFields(t: Topic, day: string): IntakeField[] {
  const f = (
    key: string,
    label: string,
    example: string,
    optional = false,
  ): IntakeField => ({ key, label, example, group: topicTitles[t], optional });
  const id = f("id", "Mã nhân viên", "VNK01"),
    signer = f("signer", "Người ký", "Người ký mẫu"),
    on = f("on", "Ngày hiệu lực", day),
    end = f("end", "Ngày kết thúc", "", true);
  const order = [
    f("number", "Số quyết định", "QD-001"),
    f("signed", "Ngày ký", day),
    signer,
    on,
  ];
  const gear = [
    f("item", "Tên vật phẩm", t === "assets" ? "Máy tính" : "Áo bảo hộ"),
    f("qty", "Số lượng", "1"),
    f("date", "Ngày cấp", day),
    f("serial", "Số sê-ri", "", true),
    f("size", "Quy cách", "", true),
    f("expires", "Hạn bảo hộ", "", true),
  ];
  return [
    id,
    ...{
      standard: standardGroups
        .slice(0, 3)
        .flatMap(([, keys]) =>
          keys
            .filter((k) => k !== "managerException")
            .map((k) =>
              f(
                k,
                standardLabels[k],
                k === "company" ? "Công ty mẫu" : "",
                true,
              ),
            ),
        ),
      contracts: [
        f("number", "Số hợp đồng", "HD-001"),
        f("kind", "Loại hợp đồng", "Không xác định thời hạn"),
        on,
        end,
        signer,
        f("terms", "Điều khoản", "Theo bản đã ký"),
        f("signed", "Ngày ký", "", true),
        f("parent", "Số hợp đồng gốc", "", true),
        f("edition", "Phiên bản ký", "", true),
      ],
      changes: [
        ...order,
        f("kind", "Loại quyết định", "Điều chuyển"),
        f("department", "Phòng ban", "Kỹ thuật"),
        f("title", "Chức danh", "Chuyên viên"),
        f("position", "Vị trí công việc", "Kỹ thuật", true),
        f("org", "Khối", "VP", true),
        f("branch", "Chi nhánh", "Đà Nẵng", true),
        f("team", "Tổ hoặc nhóm", "", true),
        f("manager", "Mã quản lý", "", true),
      ],
      equipment: [f("kind", "Loại cấp phát", "Bảo hộ"), ...gear],
      assets: gear,
      exit: [...order, f("reason", "Lý do nghỉ", "", true)],
      courses: [
        f("name", "Khóa học", "An toàn"),
        f("issued", "Ngày cấp", day),
        end,
        f("percent", "Tiến độ (%)", "100"),
        f("certificate", "Mã chứng chỉ", "", true),
        f("issuer", "Nơi cấp", "", true),
      ],
      papers: [
        f("item", "Loại giấy tờ", "Hồ sơ tiếp nhận"),
        f("note", "Ký hiệu hồ sơ", "GT-01"),
      ],
    }[t],
  ];
}
export function validateRow(t: Topic, r: Values, today: string) {
  const fields = businessFields(t, today);
  const v: Values = {};
  for (const field of fields) {
    let x = (r[field.key] ?? "").trim();
    if (!x && !field.optional) throw Error("Cần nhập " + field.label);
    if (x.length > 100 || /^[=+@-]/.test(x))
      throw Error("Có công thức hoặc dữ liệu quá dài.");
    if (
      ["on", "date", "issued", "signed", "end", "expires", "started"].includes(
        field.key,
      ) &&
      /^\d{2}\/\d{2}\/\d{4}$/.test(x)
    )
      x = x.split("/").reverse().join("-");
    if (["qty", "percent"].includes(field.key) && !/^\d+$/.test(x))
      throw Error("Số lượng hoặc tiến độ cần là số nguyên.");
    v[field.key] = field.key === "id" ? x.toUpperCase() : x;
  }
  return v;
}
export function recordChange(t: Topic, v: Values, p: Row): Change {
  if (t === "standard") {
    if (p.left) throw Error("Nhân viên đã nghỉ việc.");
    const extra = Object.entries(v).filter(([k, x]) => k !== "id" && x);
    if (!extra.length) throw Error("Cần ít nhất một giá trị cập nhật.");
    return {
      kind: "standard",
      values: { ...p.info.standard, ...Object.fromEntries(extra) },
    };
  }
  if (t === "contracts")
    return {
      kind: "contract",
      value: {
        number: v.number,
        on: v.on,
        end: v.end,
        signer: v.signer,
        terms: v.terms,
        signed: v.signed || undefined,
        parent: v.parent || undefined,
        edition: v.edition || undefined,
        kind: v.kind as NonNullable<Row["contract"]>["kind"],
      },
    };
  if (t === "courses") {
    if (
      p.info.courses.some(
        (x) => x.issued === v.issued && fold(x.name) === fold(v.name),
      )
    )
      throw Error("Trùng khóa học và ngày cấp.");
    return {
      kind: "course",
      value: {
        name: v.name,
        issued: v.issued,
        end: v.end,
        percent: Number(v.percent),
        certificate: v.certificate || undefined,
        issuer: v.issuer || undefined,
      },
    };
  }
  if (t === "papers") return { kind: "paper", item: v.item, note: v.note };
  if (t === "equipment" || t === "assets") {
    const kind =
      t === "assets"
        ? "Tài sản"
        : v.kind === "Đồng phục"
          ? "Đồng phục"
          : "Bảo hộ";
    if (t === "equipment" && kind !== v.kind)
      throw Error("Chọn Đồng phục hoặc Bảo hộ.");
    if (
      p.info.gear.some(
        (g) =>
          g.date === v.date && fold(g.item) === fold(v.item) && g.kind === kind,
      )
    )
      throw Error("Đã cấp cùng vật phẩm trong ngày. Kiểm tra phiếu.");
    return {
      kind: "gear",
      value: {
        item: v.item,
        qty: Number(v.qty),
        serial: v.serial || undefined,
        size: v.size || undefined,
        expires: v.expires || undefined,
        kind,
        date: v.date,
        received: "",
        returned: "",
      },
    };
  }
  const kind = t === "exit" ? "Nghỉ việc" : v.kind;
  if (
    t === "changes" &&
    !["Điều chuyển", "Bổ nhiệm", "Đổi chức danh"].includes(kind)
  )
    throw Error("Kiểm tra loại quyết định.");
  const { org, branch, team, title, position, department, manager } = p;
  return {
    kind: "order",
    value: {
      kind: kind as Profile["orders"][number]["kind"],
      number: v.number,
      on: v.on,
      signed: v.signed,
      reason: v.reason || undefined,
      signer: v.signer,
      to: {
        org: (v.org || org) as Row["org"],
        branch: (v.branch || branch) as Row["branch"],
        team: v.team || team,
        title: v.title || title,
        position: v.position || position,
        department: v.department || department,
        manager: v.manager || manager,
      },
    },
  };
}
export function configure(
  b: Book,
  d: Directory,
  today: string,
  c: Extract<Operation, { kind: "field" | "catalog" }>,
) {
  if (c.kind === "field") {
    const f = extraFieldSchema.parse(c.field),
      label = normalizeHeader(f.label);
    if (
      !label ||
      restrictedHeader(f.label) ||
      intakeFields(b, today).some((x) =>
        [x.label, x.key, ...(aliases[x.key] ?? [])].some(
          (k) => normalizeHeader(k) === label,
        ),
      )
    )
      throw Error("Tên trường trùng, không hợp lệ hoặc thuộc nhóm hạn chế.");
    if (f.type === "select" && !f.options?.length)
      throw Error("Cần ít nhất một lựa chọn.");
    if (f.options && new Set(f.options.map(fold)).size !== f.options.length)
      throw Error("Danh mục có lựa chọn trùng.");
    (d.fields ??= []).push(f);
    return "Thêm trường hồ sơ";
  }
  const f = intakeFields(b, today).find((f) => f.key === c.key);
  if (
    !f ||
    (!extendable.includes(c.key) && !(/^x\d+$/.test(c.key) && f.options))
  )
    throw Error("Không cho phép mở rộng danh mục này.");
  const list = f.options
    ? d.fields![Number(c.key.slice(1))].options!
    : ((d.catalog ??= {})[c.key] ??= []);
  const before = list.length;
  for (const value of c.values) {
    if (!list.some((x) => fold(x) === fold(value.trim())))
      list.push(value.trim());
  }
  if (before === list.length) throw Error("Giá trị đã có trong danh mục.");
  return "Thêm vào danh mục";
}
export function enqueue(
  d: Directory,
  id: string,
  target: (typeof targets)[number],
  reason: string,
  at: string,
) {
  const q = (d.packets ??= []);
  const links = d.profiles[id]?.standard;
  const linkCode =
    target === "Chấm công & Đơn từ"
      ? links?.attendance
      : target === "Bảng lương"
        ? links?.payroll
        : target === "VinaKIN ID"
          ? links?.account
          : undefined;
  q.unshift({
    ...(linkCode ? { linkCode } : {}),
    code: (q[0]?.code ?? 0) + 1,
    id,
    target,
    reason,
    status: "Chờ gửi",
    tries: 0,
    at,
  });
}
export function operate(
  d: Directory,
  p: Row,
  role: string,
  c: Extract<
    Operation,
    {
      kind:
        | "request"
        | "reply"
        | "verify"
        | "returnFile"
        | "dispatch"
        | "deliver"
        | "paper"
        | "readFile";
    }
  >,
  now: string,
) {
  const id = p.id,
    f = p.info,
    requests = (f.requests ??= []);
  if (c.kind === "dispatch") {
    if (
      !targets.includes(c.target) ||
      d.packets?.some(
        (x) => x.id === id && x.target === c.target && x.status !== "Đã nhận",
      )
    )
      throw Error("Kiểm tra kênh hoặc yêu cầu đang chờ.");
    enqueue(d, id, c.target, "Đề nghị đối chiếu", now);
    return "Tạo yêu cầu đối chiếu";
  }
  if (c.kind === "deliver") {
    const x = d.packets?.find((q) => q.id === id && q.code === c.code);
    if (
      !x ||
      x.status === "Đã nhận" ||
      (x.status === "Bị chặn") !== (c.result === "resume") ||
      (x.status === "Chờ đối chiếu" && c.result !== "accepted")
    )
      throw Error("Kiểm tra lại trạng thái gửi.");
    if (c.result === "resume") {
      x.status = "Chờ gửi";
      return "Đã kiểm tra lại quyền thử";
    }
    if (!x.receipt) x.tries++;
    if (c.result === "denied") x.status = "Bị chặn";
    else {
      x.receipt ??= "BN-" + x.code;
      x.status = c.result === "lost" ? "Chờ đối chiếu" : "Đã nhận";
    }
    return x.status;
  }
  if (c.kind === "paper" || c.kind === "request") {
    if (
      !d.docs.includes(c.item) &&
      !(c.kind === "request" && Object.values(topicTitles).includes(c.item))
    )
      throw Error("Giấy tờ ngoài danh mục.");
    if (c.kind === "paper") {
      if (f.declarations?.includes(c.item)) throw Error("Đã khai giấy tờ này.");
      (f.declarations ??= []).push(c.item);
      (f.references ??= []).push({ item: c.item, note: c.note });
      return "Khai giấy tờ chờ kiểm tra";
    }
    if (requests.some((x) => x.item === c.item && x.state !== "Đã xác minh"))
      throw Error("Đã có yêu cầu đang mở cho giấy tờ này.");
    if (c.due && c.due < dayAt(Date.parse(now)))
      throw Error("Hạn phản hồi đã qua.");
    requests.push({
      item: c.item,
      due: c.due,
      state: "Chờ bổ sung",
      versions: [],
      messages: [
        {
          at: now,
          by: "Nhân sự",
          text: p.active
            ? "Vui lòng bổ sung tài liệu trong hồ sơ."
            : "Nhân sự nhận hộ trước ngày nhận việc.",
        },
      ],
    });
    enqueue(d, id, "Workflow", "Bổ sung hồ sơ", now);
    if (p.active) enqueue(d, id, "VinaKIN CHAT", "Có yêu cầu bổ sung", now);
    return "Yêu cầu bổ sung";
  }
  const x = requests[c.index];
  if (!x) throw Error("Không tìm thấy yêu cầu.");
  if (c.kind === "readFile") {
    if (!x.versions[c.version]) throw Error("Không tìm thấy phiên bản.");
    return "Tải tệp theo quyền";
  }
  if (x.state === "Đã xác minh" || !c.text.trim())
    throw Error("Kiểm tra trạng thái và nội dung.");
  if (c.kind !== "reply") {
    if (x.state !== "Chờ kiểm tra" || !x.versions.length)
      throw Error("Chưa có bản nộp chờ kiểm tra.");
    x.state = c.kind === "verify" ? "Đã xác minh" : "Chờ bổ sung";
    if (c.kind === "verify" && !f.files.includes(x.item)) f.files.push(x.item);
    enqueue(d, id, "Workflow", x.state, now);
  }
  x.messages.push({
    at: now,
    by: role === "hr" ? "Nhân sự" : "Nhân viên",
    text: c.text,
  });
  if (p.active) enqueue(d, id, "VinaKIN CHAT", "Có cập nhật hồ sơ", now);
  return c.kind === "reply" ? "Trao đổi hồ sơ" : x.state;
}
export function attach(p: Row, item: string, file: Attachment, now: string) {
  const f = p.info,
    requests = (f.requests ??= []);
  const x = requests.find((x) => x.item === item && x.state === "Chờ bổ sung");
  if (!x) throw Error("Cần mở yêu cầu trước khi nộp hoặc gửi lại.");
  const checked = fileSchema.parse(file);
  if (
    requests.some(
      (t) =>
        t.item === item &&
        t.versions.some((y) => y.file.digest === file.digest),
    )
  )
    throw Error("Đã nộp cùng tệp cho mục này.");
  x.versions.push({ file: checked, at: now });
  x.state = "Chờ kiểm tra";
  x.messages.push({
    at: now,
    by: "Hệ thống",
    text: "Đã nộp phiên bản " + x.versions.length,
  });
}
