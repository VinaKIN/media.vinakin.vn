// Kỳ số liệu mẫu kết thúc 28/12/2026. Tránh lẫn ngày cùng số ở tháng khác.
const localDate = (ts: number) => new Date(ts + 7 * 3600000);
type Entry = { day: number; receivedAt?: number };

export function receiptDate(receivedAt: number) {
  return { receivedAt, day: localDate(receivedAt).getUTCDate() };
}

export function receiptLabel(row: Entry) {
  const date = row.receivedAt === undefined
    ? new Date(Date.UTC(2026, 11, row.day))
    : localDate(row.receivedAt);
  return date.toISOString().slice(0, 10).split("-").reverse().join("/");
}

export function inPeriod(timestamp: number, from: number, to = 28) {
  const d = localDate(timestamp);
  return d.getUTCFullYear() === 2026 && d.getUTCMonth() === 11 &&
    d.getUTCDate() >= from && d.getUTCDate() <= to;
}

export function inReport(row: Entry, from: number, to = 28) {
  // Các bản lưu trước đây chỉ lưu ngày trong kỳ mẫu.
  return row.receivedAt === undefined
    ? row.day >= from && row.day <= to
    : inPeriod(row.receivedAt, from, to);
}
