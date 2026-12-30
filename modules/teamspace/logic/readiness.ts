import type { Row } from "./directory";
import type { Directory, Contract } from "./people-data";
import { standardLabels, standardSchema, type Standard } from "./standards";
import { enqueue } from "./operations";

export function latestProof(p: Row, item: string) {
  const last = p.info.requests?.filter((x) => x.item === item).at(-1);
  return (
    p.info.files.includes(item) &&
    last?.state === "Đã xác minh" &&
    !!(last.original || last.versions.length)
  );
}
export function officialContract(p: Row, day: string) {
  return p.info.contracts
    .filter((x) => x.on <= day && x.kind !== "Phụ lục" && x.kind !== "Gia hạn")
    .at(-1);
}
export function readiness(p: Row, d: Directory, day: string) {
  const c = p.info.details,
    s = p.info.standard,
    root = officialContract(p, day);
  const verified = d.docs.filter((item) => latestProof(p, item));
  const missing = d.docs.filter((x) => !verified.includes(x));
  const fields: [string, unknown][] = [
    ["Điện thoại", c?.phone],
    ["Ngày sinh", p.info.birthday],
    ["Địa chỉ", c?.address],
    [
      "Email cơ quan hoặc không áp dụng",
      c?.workEmail || c?.emailStatus === "Không áp dụng",
    ],
    [
      "Liên hệ khẩn cấp",
      c?.emergencyName && c.emergencyPhone && c.phone !== c.emergencyPhone,
    ],
    ["Quản lý hoặc lý do ngoại lệ", p.manager || s?.managerException],
    ["Ca làm việc", p.shift],
    ["Chi nhánh", p.branch !== "Chưa xác định"],
    ["Pháp nhân", s?.company],
    ["Ngày nhận việc", s?.started],
  ];
  const gaps = fields.filter(([, value]) => !value).map(([k]) => k);
  const blocks = [
    !root || root.kind === "Thử việc" || (p.due !== undefined && p.due < 0)
      ? "Cần hợp đồng chính có hiệu lực, không dùng hợp đồng thử việc."
      : "",
    missing.length ? "Chưa xác minh · " + missing.join(", ") : "",
    gaps.length ? "Cần bổ sung · " + gaps.join(", ") : "",
    !s?.evaluated ||
    !s.reviewer ||
    !s.evidence ||
    !s.evaluation ||
    s.evaluation === "Chưa đạt"
      ? "Cần đánh giá đạt hoặc ghi căn cứ miễn thử việc."
      : "",
    p.joined > day ? "Chưa đến ngày nhận việc." : "",
  ].filter(Boolean);
  return {
    verified,
    missing,
    gaps,
    blocks,
    complete: Math.round((100 * (fields.length - gaps.length)) / fields.length),
    proof: Math.round((100 * verified.length) / d.docs.length),
    ready: blocks.length === 0,
  };
}
export function validateContract(list: Contract[], x: Contract, day: string) {
  const base = list
    .filter((y) => y.kind !== "Phụ lục" && y.kind !== "Gia hạn")
    .at(-1);
  const prev = list.filter((y) => y.kind !== "Phụ lục").at(-1);
  if (x.signed && x.signed > day) throw Error("Ngày ký chưa đến.");
  if (x.kind === "Gia hạn" || x.kind === "Phụ lục") {
    if (!base || (x.parent && x.parent !== base.number))
      throw Error("Kiểm tra số hợp đồng gốc.");
    if (x.kind === "Gia hạn" && (!prev?.end || x.end <= prev.end))
      throw Error("Gia hạn phải kéo dài thời hạn hiện tại.");
    x.parent = base.number;
  } else {
    if (x.parent)
      throw Error("Chỉ điền hợp đồng gốc cho phụ lục hoặc gia hạn.");
    const overlap = list.find(
      (y) =>
        y.kind !== "Phụ lục" &&
        (!y.end || x.on <= y.end) &&
        (!x.end || y.on <= x.end),
    );
    if (overlap)
      throw Error(
        "Hợp đồng trùng thời hạn với " +
          overlap.number +
          ". Kiểm tra ngày hiệu lực hoặc lập phụ lục.",
      );
  }
}
export function setStandard(
  p: Row,
  d: Directory,
  staff: { id: string; joined: string }[],
  raw: Standard,
  day: string,
  now: string,
) {
  const s = standardSchema.parse(raw);
  const prior = p.info.standard ?? {};
  if (p.info.exit === 4 && prior.lockedAt && prior.receipt && prior.returnedTo)
    throw Error("Đã chốt bàn giao, không thể thay đổi dữ liệu chuẩn.");
  if (s.started && (s.started < p.joined || s.started > day))
    throw Error("Ngày nhận việc phải từ ngày vào làm đến hôm nay.");
  const review = [s.evidence, s.evaluated, s.evaluation, s.reviewer];
  if (
    review.some(Boolean) &&
    (!review.every(Boolean) ||
      s.evaluated! < (s.started || p.joined) ||
      s.evaluated! > day)
  )
    throw Error(
      "Điền đủ kết quả, người đánh giá, căn cứ và ngày từ khi nhận việc đến hôm nay.",
    );
  if ((s.receipt || s.returnedTo || s.lockedAt) && !p.quit)
    throw Error("Chưa có quyết định nghỉ việc.");
  if (
    s.lockedAt &&
    (!p.left ||
      !Number.isFinite(Date.parse(s.lockedAt + "+07:00")) ||
      Date.parse(s.lockedAt + "+07:00") > Date.parse(now) ||
      s.lockedAt.slice(0, 10) < p.quit!.on)
  )
    throw Error("Kiểm tra thời điểm đã khóa tài khoản.");
  for (const key of [
    "account",
    "attendance",
    "payroll",
    "engagement",
    "application",
  ] as const) {
    if (
      s[key] &&
      staff.some(
        ({ id: other }) =>
          p.id !== other &&
          (d.profiles[other]?.standard?.[key] === s[key] ||
            ((key === "attendance" || key === "payroll") && other === s[key])),
      )
    )
      throw Error(standardLabels[key] + " đã dùng cho hồ sơ khác.");
  }
  if (
    s.personKey &&
    staff.some(({ id: other, joined }) => {
      const x = d.profiles[other];
      if (p.id === other || x?.standard?.personKey !== s.personKey)
        return false;
      if (p.quit && p.quit.on < joined && x.standard?.engagement) return false;
      return (
        !s.engagement ||
        !x.orders.some((y) => y.kind === "Nghỉ việc" && y.on < p.joined)
      );
    })
  )
    throw Error(
      "Trùng mã người. Đối chiếu ngày nghỉ và mã lần làm việc khi tái tuyển.",
    );
  const keys = (Object.keys(standardLabels) as (keyof Standard)[]).filter(
    (k) => s[k] !== prior[k],
  );
  if (!keys.length) throw Error("Không có thay đổi.");
  if (
    p.info.officialOn &&
    keys.some((k) =>
      ["reviewer", "evidence", "evaluation", "evaluated", "started"].includes(
        k,
      ),
    )
  )
    throw Error("Đã chốt căn cứ tiếp nhận chính thức.");
  p.info.standard = s;
  for (const [key, target] of [
    ["account", "VinaKIN ID"],
    ["attendance", "Chấm công & Đơn từ"],
    ["payroll", "Bảng lương"],
  ] as const) {
    if (keys.includes(key))
      enqueue(d, p.id, target, "Đối chiếu mã liên kết", now);
  }
  return keys.map((k) => standardLabels[k]).join(" · ");
}
export function recordOriginal(
  p: Row,
  d: Directory,
  item: string,
  note: string,
  now: string,
) {
  if (
    !/^[\p{L}\d][\p{L}\d ._/-]{0,59}$/u.test(note.trim()) ||
    !d.docs.includes(item) ||
    latestProof(p, item)
  )
    throw Error("Kiểm tra loại giấy tờ và căn cứ đối chiếu.");
  const requests = (p.info.requests ??= []);
  const index = requests.findIndex(
    (x) => x.item === item && x.state !== "Đã xác minh",
  );
  const x = requests[index];
  if (x?.versions.length)
    throw Error("Cần xử lý bản nộp trên yêu cầu đang mở.");
  const result = {
    item,
    state: "Đã xác minh" as const,
    due: x?.due ?? "",
    versions: [],
    original: note,
    messages: [
      ...(x?.messages ?? []),
      { at: now, by: "Nhân sự", text: "Đã đối chiếu bản giấy · " + note },
    ],
  };
  if (x) requests[index] = result;
  else requests.push(result);
  if (!p.info.files.includes(item)) p.info.files.push(item);
  enqueue(d, p.id, "Workflow", "Đã đối chiếu bản giấy", now);
}
