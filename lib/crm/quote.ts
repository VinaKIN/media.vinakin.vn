// What a quote page shows beyond its amounts: versions side by side and the
// approval levels it goes through.
import type { Line, Role, Row } from "./sales-model";
import { quantity, totals } from "./sales-calc";

type Side = { line: Line; amount: number };
export type Difference = {
  key: string;
  sku: string;
  before?: Side;
  after?: Side;
  change: "Thêm" | "Bỏ" | "Đổi" | "Giữ nguyên";
  gap: number;
};
// Lines match by product and size; a repeated line matches by its position
// among the same ones.
function sides(r: Row) {
  const result = new Map<string, Side>(),
    { breakdown } = totals(r.lines ?? [], r.discount);
  (r.lines ?? []).forEach((line, i) => {
    const base = [line.sku, line.width, line.height].join("|");
    let n = 1;
    while (result.has(base + "|" + n)) n++;
    result.set(base + "|" + n, { line, amount: breakdown[i].amount });
  });
  return result;
}
export function compareQuotes(before: Row, after: Row): Difference[] {
  const old = sides(before),
    now = sides(after);
  return [...new Set([...old.keys(), ...now.keys()])].map((key) => {
    const a = old.get(key),
      b = now.get(key),
      gap = (b?.amount ?? 0) - (a?.amount ?? 0);
    const same =
      a &&
      b &&
      !gap &&
      quantity(a.line) === quantity(b.line) &&
      a.line.price === b.line.price &&
      a.line.discount === b.line.discount &&
      a.line.vat === b.line.vat;
    return {
      key,
      sku: (a ?? b)!.line.sku,
      before: a,
      after: b,
      gap,
      change: !a ? "Thêm" : !b ? "Bỏ" : same ? "Giữ nguyên" : "Đổi",
    };
  });
}
export type Level = {
  role: Exclude<Role, "dealer">;
  state: "Đã duyệt" | "Đang chờ" | "Chưa tới lượt" | "Đã dừng";
};
export const approvalLevels = (r: Row): Level[] =>
  (r.approval ?? []).map((role, i) => {
    const done = r.approved?.length ?? 0;
    return {
      role,
      state:
        i < done
          ? "Đã duyệt"
          : r.status !== "Chờ duyệt"
            ? "Đã dừng"
            : i === done
              ? "Đang chờ"
              : "Chưa tới lượt",
    };
  });
