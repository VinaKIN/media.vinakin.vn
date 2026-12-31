import { inPeriod, inReport } from "./period";
import type { Lead } from "./ui/logic";
import { allocated, type Marketing } from "./suite";
import { norm } from "./ui/imports/logic";
export const journey = [
  "Thu hút",
  "Thu Lead",
  "Làm rõ",
  "Nuôi dưỡng",
  "Bàn giao",
  "Đo và tối ưu",
];
export function totals(rows: Lead[], m: Marketing | null, cid = "", days = 28) {
  const from = 29 - days,
    match = (id: string) => !cid || cid === id;
  const data = rows.filter(
    (r) => inReport(r, from) && match(m?.attribution[r.id] ?? ""),
  );
  const steps = Array.from(
    { length: 7 },
    (_, i) => data.filter((r) => r.stage === i).length,
  );
  const sales =
    m?.sales.filter((s) => match(s.campaign) && inReport(s, from)) ?? [];
  const cost =
    m?.costs.reduce(
      (a, c) => a + (match(c.campaign) ? allocated(c, from, 28) : 0),
      0,
    ) ?? 0;
  const posts =
    m?.posts.filter(
      (p) =>
        p.status === "Đã đăng thử" &&
        match(p.campaign) &&
        inPeriod(p.due, from),
    ) ?? [];
  return {
    data,
    steps,
    cost,
    orders: sales.length,
    revenue: sales.reduce((a, c) => a + c.amount, 0),
    late: data.filter((r) => r.late).length,
    open: data.length - steps[6],
    handed: steps[4] + steps[5] + steps[6],
    received: steps[5] + steps[6],
    reach: posts.reduce((a, p) => a + p.reach, 0),
    clicks: posts.reduce((a, p) => a + p.clicks, 0),
  };
}
export const attention = (rows: Lead[]) =>
  rows
    .filter((t) => t.stage < 6 || t.late || t.callAt !== undefined)
    .sort((a, b) => Number(b.late) - Number(a.late) || b.points - a.points);
export const priority = (points: number, need: string, cut = 70) =>
  points >= cut || /bao gia|hen showroom/.test(norm(need))
    ? "Cao"
    : points >= 40
      ? "Vừa"
      : "Thấp";
export function extractFacts(raw: string) {
  const s = norm(raw);
  const region =
    [
      "Đà Nẵng",
      "Hà Nội",
      "Hồ Chí Minh",
      "Quảng Ninh",
      "Hải Phòng",
      "Bình Dương",
    ].find((r) => s.includes(norm(r))) ?? "";
  const size = raw.match(/\b\d+(?:[.,]\d+)?\s*(?:mm|cm|m)\b/i)?.[0] ?? "";
  const month = Number(s.match(/thang\s+(1[0-2]|0?[1-9])\b/)?.[1]) || 0;
  const human = /\bgia\b|khieu nai|bao hanh|gap nguoi|nhan vien|ban ve/.test(s);
  const brand =
    ["GERTIO", "ROMADIO", "PONZIO", "CMECH", "VinaKIN DOOR"].find((b) =>
      s.includes(norm(b)),
    ) ?? "";
  return { region, size, month, human, brand };
}
export function outreach(v: {
  consent: boolean;
  stopped: boolean;
  accepted: boolean;
  replied: boolean;
  last?: number;
  now: number;
  hour: number;
}) {
  if (v.stopped || !v.consent) return "Không có đồng ý còn hiệu lực";
  if (v.replied) return "Khách đã phản hồi";
  if (v.accepted) return "Sale đã nhận";
  if (v.hour < 8 || v.hour >= 20) return "Ngoài giờ chạy thử";
  if (v.last !== undefined && v.now - v.last < 86400000)
    return "Đã có tin trong 24 giờ";
  return "Có thể chạy thử";
}
