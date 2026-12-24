// The conditions of the sales steps and the quick figures of each salesperson.
import { list, type DB, type Row } from "./sales-model";
import { isDirect } from "./relations-model";
import {
  datedGoal,
  goalsFor,
  inventory,
  pipeline,
  quantity,
  sum,
  total,
} from "./sales-calc";

// What a deal still lacks to leave its current step. The command and the page
// read the same list, so the page never promises a move that is refused.
export function missingToMove(
  db: DB,
  r: Row,
  current: (q: Row) => boolean,
): string[] {
  const quotes = list(db, "quote").filter((q) => q.deal === r.id && current(q)),
    approvedOrder = list(db, "order").some(
      (o) =>
        o.deal === r.id &&
        o.customer === r.customer &&
        isDirect(o) &&
        o.status === "Đã duyệt" &&
        !!o.sender,
    ),
    lines = r.lines ?? [];
  const need: [unknown, string][] = (
    [
      [
        [r.customer, "khách hàng"],
        [r.rep, "người phụ trách"],
        [r.note, "nhu cầu"],
      ],
      [[r.verification, "kết quả kiểm tra"]],
      [
        [r.proposal, "phương án kỹ thuật"],
        [lines.length, "dòng hàng"],
      ],
      [
        [r.stockCheck, "xác nhận đã kiểm tồn"],
        [
          r.eta ||
            !lines.some((l) => inventory(db)(l.sku).available < quantity(l)),
          "ngày dự kiến có hàng vì đang thiếu tồn",
        ],
      ],
      [
        [
          approvedOrder || quotes.some((q) => q.sent),
          "báo giá đã gửi hoặc đơn đã duyệt",
        ],
      ],
      [[r.feedback?.trim(), "phản hồi của khách"]],
      [
        [
          approvedOrder || quotes.some((q) => q.status === "Đồng ý"),
          "báo giá khách đồng ý hoặc đơn đã duyệt",
        ],
      ],
      [],
    ] as [unknown, string][][]
  )[(r.step ?? 1) - 1];
  return (need ?? []).filter(([ok]) => !ok).map(([, name]) => name);
}

export function dealStats(
  db: DB,
  deals: Row[],
  reps: string[],
  from: string,
  to: string,
) {
  return reps.map((rep) => {
    const own = deals.filter((d) => d.rep === rep),
      // A won deal keeps the day its order was confirmed.
      won = own.filter(
        (d) =>
          d.status === "Thắng" &&
          (d.entered ?? d.date) >= from &&
          (d.entered ?? d.date) <= to,
      ),
      open = pipeline(own, db.settings);
    return {
      rep,
      goal: datedGoal(goalsFor(db.settings, rep), from, to),
      won: sum(won, total),
      wins: won.length,
      open: open.potential,
      count: open.active.length,
      forecast: open.forecast,
    };
  });
}
