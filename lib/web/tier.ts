// Hạng đại lý. Hàm thuần; nơi gọi truyền vào sổ doanh số đã ghi và hàng trả đã duyệt.
import { hasConsent, addMonths, type ConsentEntry } from "./rules";

export const tiers = ["Chưa xếp hạng", "Bạc", "Vàng", "Bạch kim"] as const;
export type Rank = 0 | 1 | 2 | 3;
/** Ngưỡng Bạc, Vàng, Bạch kim. Mức demo, chưa phải chính sách. */
export type Levels = [number, number, number];
export type Policy = { from: string; levels: Levels };
export const demoPolicy: Policy = { from: "2026-01-01", levels: [1e9, 3e9, 6e9] };

/** amount gồm VAT; hàng trả đã duyệt là số âm. Đơn nháp, hủy, chưa ghi không đưa vào sổ. */
export type Entry = {
  date: string;
  amount: number;
  brand?: string;
  /** Hàng được đánh dấu giữ hạng. */
  keep?: boolean;
};

export function policyAt(history: readonly Policy[], date: string) {
  const found = history.filter((p) => p.from <= date).sort((a, b) => a.from.localeCompare(b.from)).at(-1);
  if (!found) throw Error("no_policy");
  return found;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (date: string, months: number) => iso(addMonths(new Date(date), months));
const plusDays = (date: string, days: number) =>
  iso(new Date(Date.parse(date) + days * 86_400_000));
const total = (entries: readonly Entry[], after: string, until: string) =>
  entries.reduce((n, e) => (e.date > after && e.date <= until ? n + e.amount : n), 0);

/** Doanh thu 12 tháng gần nhất tính đến hết ngày asOf. */
export const revenue = (entries: readonly Entry[], asOf: string) =>
  total(entries, shift(asOf, -12), asOf);

export function rankOf(amount: number, levels: Levels): Rank {
  return levels.reduce<number>((r, level, i) => (amount >= level ? i + 1 : r), 0) as Rank;
}

export function standing(
  entries: readonly Entry[],
  asOf: string,
  levels: Levels,
  horizon = 90,
  /** Hạng đã duyệt ở kỳ chốt gần nhất. Doanh thu xuống dưới hạng này vẫn phải cảnh báo. */
  approved: Rank = 0,
) {
  const now = revenue(entries, asOf);
  const rank = rankOf(now, levels);
  const hold = Math.max(rank, approved) as Rank;
  const later = plusDays(asOf, horizon);
  // Cửa sổ tại ngày sau, không tính đơn mới.
  const remaining = total(entries, shift(later, -12), asOf);
  const floor = hold ? levels[hold - 1] : 0;
  let deadline: string | null = null;
  // Hàng trả ra khỏi cửa sổ thì doanh thu tăng lại, nên mức thấp nhất có thể nằm giữa kỳ.
  let lowest = remaining;
  for (let d = 0; hold && d <= horizon; d++) {
    const date = plusDays(asOf, d);
    const then = total(entries, shift(date, -12), asOf);
    lowest = Math.min(lowest, then);
    if (then < floor) deadline ??= date;
  }
  return {
    revenue: now,
    rank,
    /** Mức cần giữ: cao hơn giữa hạng đã duyệt và mức doanh thu đang đạt. */
    hold,
    toNext: hold < 3 ? levels[hold as 0 | 1 | 2] - now : 0,
    remaining,
    expectedRank: rankOf(remaining, levels),
    /** Hạng thấp nhất có thể chạm tới trong khoảng này nếu không mua thêm. */
    lowestRank: rankOf(lowest, levels),
    toKeep: hold ? Math.max(0, floor - lowest) : 0,
    /** Ngày đầu tiên doanh thu tụt dưới mức cần giữ nếu không mua thêm; asOf nếu đã tụt. */
    deadline,
  };
}

/** Kỳ trước bằng 0: "new", không tính phần trăm. */
export function momentum(entries: readonly Entry[], asOf: string, growth = 0.2, activeMonths = 2) {
  const recent = total(entries, shift(asOf, -3), asOf);
  const before = total(entries, shift(asOf, -6), shift(asOf, -3));
  if (before <= 0) return recent > 0 ? ("new" as const) : ("none" as const);
  const months = [0, 1, 2].filter((i) =>
    entries.some(
      (e) => e.amount > 0 && e.date > shift(asOf, -i - 1) && e.date <= shift(asOf, -i),
    ),
  ).length;
  return recent >= before * (1 + growth) && months >= activeMonths
    ? ("momentum" as const)
    : ("none" as const);
}

export type Closing = { rank: Rank; pending?: { rank: Rank; from: string } };
/** Giám đốc duyệt chốt: lên hạng ngay, xuống hạng sau thời gian ân hạn. */
export function close(current: Rank, computed: Rank, approvedOn: string, graceDays = 0): Closing {
  if (computed >= current || graceDays <= 0) return { rank: computed };
  return { rank: current, pending: { rank: computed, from: plusDays(approvedOn, graceDays) } };
}

type Standing = ReturnType<typeof standing>;
export function noticeFor(
  dealer: { name: string; consents: readonly ConsentEntry[] },
  s: Standing,
  /** Hạng đã được duyệt ở kỳ chốt gần nhất; bỏ trống thì dùng hạng tính theo doanh thu. */
  approved: Rank = s.rank,
  /** Khi xét hạng tách theo thương hiệu: mỗi thương hiệu một đoạn, thay cho số gộp. */
  brands?: readonly { brand: string; standing: Standing; approved: Rank }[],
) {
  if (!hasConsent(dealer.consents, "dealer_notice"))
    return { eligible: false as const, reason: "Chưa đồng ý nhận thông báo hạng" };
  const lines = brands
    ? brands.flatMap((b) => ["", b.brand, ...rankLines(b.standing, b.approved)])
    : rankLines(s, approved);
  if (brands && !brands.length) lines.push("Chưa có doanh thu trong 12 tháng gần nhất.");
  return { eligible: true as const, text: [`Kính gửi ${dealer.name},`, ...lines].join("\n") };
}
function rankLines(s: Standing, approved: Rank) {
  const vnd = (n: number) => n.toLocaleString("vi-VN") + " đ";
  const day = (d: string) => d.split("-").reverse().join("/");
  const lines = [`Hạng hiện tại: ${tiers[approved]}. Doanh thu 12 tháng: ${vnd(s.revenue)}.`];
  if (approved !== s.rank)
    lines.push(`Doanh thu đang đạt mức ${tiers[s.rank]}, áp dụng sau khi duyệt kỳ chốt.`);
  if (s.hold < 3) lines.push(`Còn thiếu ${vnd(s.toNext)} để lên ${tiers[s.hold + 1]}.`);
  if (s.toKeep > 0 && s.deadline)
    lines.push(
      s.lowestRank < approved
        ? `Cần mua thêm ${vnd(s.toKeep)} để giữ hạng. Nếu không, từ ${day(s.deadline)} có nguy cơ xuống hạng.`
        : `Cần mua thêm ${vnd(s.toKeep)} để giữ mức ${tiers[s.hold]}. Nếu không, từ ${day(s.deadline)} doanh thu có thể xuống dưới mức này.`,
    );
  return lines;
}

export type KeepInput = {
  /** Số tiền còn thiếu, gồm VAT. */
  missing: number;
  /** Đơn giá đại lý gồm VAT. */
  price: number;
  available: number;
  /** Số lượng đại lý đã mua mã này trong 90 ngày. */
  sold90: number;
  revenue: number;
  /** Tỷ lệ tối đa trong doanh thu xét hạng; null là chưa chốt. */
  share: number | null;
  /** Hàng giữ hạng đã mua, đã nằm trong doanh thu xét hạng. */
  kept?: number;
};
/** Gợi ý số lượng cho mức còn thiếu. Không bao giờ vượt tồn hoặc giới hạn tỷ lệ. */
export function keepPlan(x: KeepInput) {
  const need = x.price > 0 ? Math.ceil(x.missing / x.price) : 0;
  const cap =
    x.share === null || !(x.price > 0)
      ? Infinity
      : Math.floor((((x.revenue + x.missing) * x.share) / 100 - (x.kept ?? 0)) / x.price);
  const qty = Math.max(0, Math.min(need, Math.floor(x.available), cap));
  const days = x.sold90 > 0 ? Math.ceil((qty * 90) / x.sold90) : null;
  return {
    need,
    qty,
    amount: qty * x.price,
    days,
    limited: qty < need ? (cap < Math.floor(x.available) ? ("share" as const) : ("stock" as const)) : null,
    /** Mua nhiều hơn khả năng bán trong 90 ngày, hoặc chưa có tốc độ bán để đối chiếu. */
    warn: qty > 0 && (days === null || days > 90),
  };
}
