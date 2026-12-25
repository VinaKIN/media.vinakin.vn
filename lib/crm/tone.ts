export type Tone = "good" | "wait" | "late";

const rules: [Tone, RegExp][] = [
  ["late", /quá hạn|quá kỳ|hết hàng|thu gấp/i],
  [
    "wait",
    /chờ|còn nợ|còn phải thu|công nợ|chưa (?!mua)|thấp|đang giao|đang đàm phán|sắp|hẹn|hôm nay|đặt lịch|nháp/i,
  ],
  [
    "good",
    /^đã |thắng|hoàn thành|đang áp dụng|đang bán|còn hàng|có giao dịch/i,
  ],
];

/** Màu theo ý nghĩa của chỉ số. Bằng 0 hoặc chưa có số thì không cảnh báo. */
export function toneOf(
  title: string,
  value: string | number,
): Tone | undefined {
  if (/^(0+(?![\d.,])|—|$)/.test(String(value).trim())) return undefined;
  return rules.find(([, rule]) => rule.test(title))?.[0];
}

/** Màu nhãn trạng thái trong bảng. Cảnh báo ghép nhiều ý lấy mức nặng nhất. */
export function statusTone(
  value: string,
): "green" | "gold" | "red" | undefined {
  if (/^(Quá hạn|Quá kỳ|Hết hàng|Thua|Trả lại|Từ chối)| · Quá hạn/.test(value))
    return "red";
  if (/^(Chờ|Nháp|Tồn thấp|Sắp đến kỳ|Đang |Đã giao chưa|Hạn thu)/.test(value))
    return "gold";
  if (/^(Đã |Thắng|Hoàn thành|Đồng ý|Còn hàng)/.test(value)) return "green";
  return undefined;
}
