import { inReport } from "../period";
import { close, tiers, type Rank } from "../../../lib/web/tier";
import { eventSchema } from "../../../lib/web/contract";
import { norm, crmReady, type Lead as Contact } from "./imports/logic";
export { tiers, norm };
export const brands = ["GERTIO", "ROMADIO"] as const;
export type Brand = (typeof brands)[number];
export const team = [
  "Giám đốc",
  "Marketing",
  "Sale",
  "QLKD",
  "Quản trị",
] as const;
export type User = (typeof team)[number];
export type Role = User | "Cổng" | "Hệ thống";
export const faults = [
  "Thành công",
  "Mất kết nối",
  "Mất phản hồi",
  "Sai thương hiệu",
  "Sai phiên bản",
] as const;
export type Fault = (typeof faults)[number];
export const actors: Role[] = [
  "Cổng",
  "Marketing",
  "Sale",
  "QLKD",
  "Giám đốc",
  "Hệ thống",
  "Hệ thống",
];
export const steps = [
  "Gửi từ cổng",
  "Bàn giao Sale",
  "Sale tiếp nhận",
  "Đề xuất hạng",
  "Duyệt hạng",
  "Cập nhật cổng",
  "Đối soát",
];
export const action = [
  "Gửi yêu cầu thử",
  "Bàn giao Kinh doanh",
  "Nhận hồ sơ",
  "Đề xuất lên Vàng",
  "Duyệt lên Vàng",
  "Gửi hạng về cổng",
  "Đối soát hạng",
];
export const result = [
  "Nhận đăng ký",
  "Đã giao Minh Khang",
  "Đã tiếp nhận",
  "Chờ phê duyệt",
  "CRM đã duyệt Vàng",
  "Cổng xác nhận Vàng",
  "Khớp hai bên",
];
export const dealer = "Đại lý Thiên Lam";
export type Case = {
  brand: Brand;
  ref: string;
  step: number;
  author: string;
  crm: Rank;
  web: Rank;
  version: number;
  writes: number;
  fault: Fault;
  retries: number;
};
export type Entry = {
  id: number;
  brand: Brand;
  role: Role;
  title: string;
  key: string;
  step: number;
  fault: Fault;
  crm: Rank;
  web: Rank;
  at: string;
};
export type State = { cases: Record<Brand, Case>; log: Entry[]; round: number };
export function access(u: User, view: "logs" | "leads" | "all" | "export") {
  if (view === "logs") return u === "Giám đốc" || u === "Quản trị";
  if (view === "leads") return u !== "Quản trị";
  if (view === "export") return u === "Giám đốc" || u === "QLKD";
  return u === "Giám đốc";
}
export const other = (b: Brand): Brand =>
  b === "ROMADIO" ? "GERTIO" : "ROMADIO";
function initial(brand: Brand): Case {
  return {
    brand,
    ref: brand === "GERTIO" ? "GT-0088" : "RM-0092",
    step: 0,
    author: "",
    crm: 1,
    web: 1,
    version: 1,
    writes: 0,
    fault: "Thành công",
    retries: 0,
  };
}
export function start(round = 1): State {
  return {
    cases: { GERTIO: initial("GERTIO"), ROMADIO: initial("ROMADIO") },
    log: [],
    round,
  };
}
export function issues(s: State) {
  return Object.values(s.cases).filter((c) => c.fault !== "Thành công");
}
export function pending(s: State, role: User) {
  return Object.values(s.cases).filter(
    (c) =>
      c.step > 0 &&
      c.step < 7 &&
      c.fault === "Thành công" &&
      (role === "Giám đốc" ||
        actors[c.step] === role ||
        (role === "Quản trị" && c.step >= 5)),
  );
}
export function receive(
  portal: Case,
  brand: Brand,
  ref: string,
  rev: number,
  rank: Rank,
): Case {
  if (portal.brand !== brand || ref !== portal.ref)
    throw Error("Sai cổng hoặc sai mã đại lý");
  if (rev < portal.version || (rev === portal.version && rank !== portal.web))
    throw Error("Phiên bản cũ hoặc xung đột");
  if (rev === portal.version) return portal;
  return { ...portal, version: rev, web: rank, writes: portal.writes + 1 };
}
export const flowKey = (c: Case, round: number) =>
  "YC-" + c.ref + "-" + String(round).padStart(2, "0");
export const stamp = (i: number) =>
  "09:" +
  String(Math.floor(i / 60)).padStart(2, "0") +
  ":" +
  String(i % 60).padStart(2, "0");
export function change(
  s: State,
  brand: Brand,
  role: Role,
  expected: number,
  fault: Fault = "Thành công",
  actorId: string = role,
): State {
  const prev = s.cases[brand];
  if (
    !prev ||
    actors[expected] !== role ||
    !actorId.trim() ||
    prev.step !== expected
  )
    throw Error("Sai vai trò hoặc bước đã thay đổi");
  let c = { ...prev, fault: "Thành công" as Fault };
  const key = flowKey(c, s.round) + (expected >= 5 ? "-H2" : "-" + expected);
  let title = result[expected];
  if (expected === 0) eventSchema.parse(registration(brand, s.round));
  if (expected === 3) c.author = actorId;
  if (expected === 4) {
    if (!c.author || actorId === c.author)
      throw Error("Người đề xuất không được tự duyệt");
    c.crm = close(c.crm, 2, "2026-12-28").rank;
  }
  if (expected === 5) {
    if (c.crm !== 2) throw Error("Chưa có quyết định có hiệu lực");
    c.retries++;
    c.fault = fault;
    if (fault === "Mất kết nối") title = "Chưa gửi được · cổng ngoại tuyến";
    else if (fault === "Sai phiên bản") {
      try {
        receive(c, brand, c.ref, c.version - 1, c.crm);
        throw Error("Cổng đã nhận bản cũ");
      } catch (err) {
        if (
          !(err instanceof Error) ||
          err.message !== "Phiên bản cũ hoặc xung đột"
        )
          throw err;
      }
      title = "Cổng từ chối phiên bản cũ";
    } else if (fault === "Sai thương hiệu") {
      const dest = s.cases[other(brand)];
      try {
        receive(dest, brand, c.ref, 2, c.crm);
        throw Error("Kiểm tra cổng thất bại");
      } catch (e) {
        if (
          !(e instanceof Error) ||
          e.message !== "Sai cổng hoặc sai mã đại lý"
        )
          throw e;
      }
      title = "Chặn nhầm cổng " + dest.brand;
    } else {
      c = receive(c, brand, c.ref, 2, c.crm);
      if (fault === "Mất phản hồi") title = "Chưa nhận xác nhận · cần đối soát";
      else if (prev.version === 2) title = "Đã có phiên bản 2 · không ghi lặp";
    }
  }
  if (expected === 6 && (c.web !== c.crm || c.version !== 2 || c.writes !== 1))
    throw Error("Hạng hoặc phiên bản chưa khớp");
  if (c.fault === "Thành công") c.step++;
  const entry = {
    id: s.log.length + 1,
    brand,
    role,
    key,
    step: expected,
    title,
    fault: c.fault,
    crm: c.crm,
    web: c.web,
    at: stamp(s.log.length * 4),
  };
  return { ...s, cases: { ...s.cases, [brand]: c }, log: [...s.log, entry] };
}
export const stages = [
  "Tiếp nhận",
  "Kiểm tra trùng",
  "Xác định nhu cầu",
  "Phân loại",
  "Bàn giao",
  "Theo dõi",
  "Đo hiệu quả",
];
export const owners = ["Minh Khang", "Bảo Trâm", "Hoàng Anh", "Khánh Vy"];
export const channels = ["Website", "Facebook", "Zalo OA", "Sự kiện", "Email"];
export const products = [
  "GERTIO",
  "ROMADIO",
  "PONZIO",
  "CMECH",
  "VinaKIN DOOR",
];
export const regions = [
  "Đà Nẵng",
  "Hà Nội",
  "Hồ Chí Minh",
  "Hải Phòng",
  "Quảng Ninh",
  "Bình Dương",
  "Cần Thơ", "Huế", "Bắc Ninh",
];
export type Lead = {
  callAt?: number;
  intake?: Contact;
  id: string;
  name: string;
  brand: string;
  source: string;
  region: string;
  owner: string;
  day: number;
  receivedAt?: number;
  stage: number;
  late: boolean;
  interest: string;
  ref?: Brand;
  points: number;
};
function seed(): Lead[] {
  const names = [
    "An",
    "Bình",
    "Minh",
    "Hải",
    "Phúc",
    "Vân",
    "Tân",
    "Đức",
    "Ngọc",
    "Nam",
    "Mai",
    "Hòa",
    "Khải",
  ];
  const suffix = [
    "Kiến trúc",
    "Nhà đẹp",
    "Nội thất",
    "Xây dựng",
    "Nhôm kính",
    "Studio",
    "Đại lý",
    "Thiết kế",
  ];
  const last = [
    "Sơn",
    "Phú",
    "Đông",
    "Hưng",
    "Việt",
    "Gia",
    "Thịnh",
    "Long",
    "Khang",
    "Lâm",
    "Phát",
  ];
  const order = [
    2, 2, 2, 4, 5, 3, 2, 2, 4, 3, 3, 6, 4, 3, 2, 3, 4, 5, 3, 3, 6, 4, 3, 5, 4,
    6, 4, 7,
  ].flatMap((n, i) => Array<number>(n).fill(i + 1));
  return Array.from({ length: 104 }, (_, i) => {
    const ix = (i * 47) % 104,
      j = (i * 13) % 29,
      stage = [13, 18, 32, 49, 76, 88, 104].findIndex((n) => ix < n);
    const day = order[(i * 29) % 104];
    return {
      id: "TN-" + String(101 + i).padStart(3, "0"),
      name: suffix[i % 8] + " " + names[i % 13] + " " + last[i % 11],
      region: regions[(i + Math.floor(i / 7)) % 6],
      owner: owners[(i + Math.floor(i / 5)) % 4],
      brand: products[(i * 3 + Math.floor(i / 3)) % 5],
      day,
      stage,
      source: channels[j < 11 ? 0 : j < 20 ? 1 : j < 25 ? 2 : j < 28 ? 3 : 4],
      late: ix < 4 || ix === 13 || ix === 14 || stage === 5,
      points: 10 + ((i * 17) % 86),
      interest: [
        "Nhận catalogue",
        "Tư vấn hệ cửa",
        "Đặt lịch showroom",
        "Yêu cầu báo giá",
        "Mẫu vật liệu",
        "Tư vấn bản vẽ",
      ][i % 6],
    };
  }).sort((a, b) => b.day - a.day);
}
const sample = seed();
export type Intake = { contact: Contact; queue: boolean };
export function toLead({ contact: l, queue }: Intake, i: number): Lead {
  const id = "NK-" + String(i + 1).padStart(5, "0");
  const brand =
    products.find((p) => norm(p) === norm(l.brand)) ||
    l.brand ||
    "Chưa xác định";
  return {
    id,
    name:
      [l.last, l.name].filter(Boolean).join(" ") ||
      l.company ||
      "Liên hệ " + id,
    brand,
    source: l.source || "Nhập tệp",
    interest: l.interest,
    owner: queue && crmReady(l) ? "Chờ phân công" : "Chưa phân công",
    day: 28,
    region: l.region || "Chưa có địa bàn",
    stage: queue && crmReady(l) ? 3 : 0,
    late: false,
    points: 0,
    intake: l,
  };
}
export const sourceGroup = (r: Lead) =>
  channels.includes(r.source) ? r.source : "Khác";
export function rows(s: State, u: User, intake: Intake[] = []) {
  if (!access(u, "leads")) return [];
  const added: Lead[] = Object.values(s.cases)
    .filter((c) => c.step > 0)
    .map((c) => ({
      id: flowKey(c, s.round),
      ref: c.brand,
      name: dealer,
      brand: c.brand,
      source: "Website",
      region: "Đà Nẵng",
      owner: owners[0],
      day: 28,
      stage: c.step === 1 ? 3 : c.step === 2 ? 4 : c.step < 7 ? 5 : 6,
      late: false,
      points: 0,
      interest: "Xét hạng đại lý",
    }));
  return [
    ...added,
    ...(u === "Marketing" || u === "Giám đốc" ? intake.map(toLead) : []),
    ...sample,
  ].filter((r) =>
    u === "Sale"
      ? r.owner === owners[0] && r.stage >= 4
      : u === "QLKD"
        ? owners.slice(0, 2).includes(r.owner) && r.stage >= 4
        : true,
  );
}
export type Criteria = {
  query?: string;
  brand?: string;
  stage?: string;
  source?: string;
  owner?: string;
  region?: string;
  late?: boolean;
  days?: string;
  day?: string;
  focus?: string;
};
export function filterRows(data: Lead[], f: Criteria) {
  const key = norm(f.query || "");
  return data.filter(
    (r) =>
      (!key ||
        norm(
          [
            r.id,
            r.name,
            r.brand,
            r.region,
            r.owner,
            r.interest,
            r.source,
            r.intake?.email,
            r.intake?.phone,
            r.intake?.company,
          ].join(" "),
        ).includes(key)) &&
      (!f.brand || r.brand === f.brand) &&
      (!f.stage || String(r.stage) === f.stage) &&
      (!f.source || sourceGroup(r) === f.source) &&
      (!f.owner || r.owner === f.owner) &&
      (!f.region || r.region === f.region) &&
      (!f.late || r.late) &&
      (!f.days || inReport(r, 29 - Number(f.days))) &&
      (!f.day || inReport(r, Number(f.day), Number(f.day))) &&
      (!f.focus ||
        (f.focus === "sales" && r.stage >= 4) ||
        (f.focus === "active" && r.stage < 4)),
  );
}

export function registration(brand: Brand, round: number) {
  const c = initial(brand);
  const at = "2026-12-28T09:00:00+07:00";
  return {
    schema: "1",
    event_id:
      "dc17f22d-4f65-408e-ad87-" +
      String(2 * round + Number(brand === "ROMADIO")).padStart(12, "0"),
    occurred_at: at,
    type: "dealer.requested",
    data: {
      request_id: flowKey(c, round),
      company_name: dealer,
      contact_name: "An Lam",
      phone: "0900000088",
      email: "thienlam@example.test",
      consent: {
        purpose: "contact",
        granted: true,
        at,
        policy_version: "v1",
        notice_id: "dealer-v1",
      },
    },
  } as const;
}
