// Notices come from the records in the role's scope, never from a fixed list.
import { isOpenTask, list, type DB, type Role, type Row } from "./sales-model";
import { cash, days, debt, dues, sum, vi } from "./sales-calc";
import {
  releaseTurn,
  docKinds,
  docLabels,
  isDoc,
  claimTurn,
  myTurn,
  overdue,
  turnOf,
} from "./after-view";
import { answerDue, answerText, callsOff } from "./web-view";
import { lateLot } from "./lots";

export const noticeGroups = [
  "Chờ tôi duyệt",
  "Công nợ quá hạn",
  "Đơn đến hạn thu",
  "Hoạt động quá hạn",
  "Đến giờ hôm nay",
  "Bảo hành quá hẹn",
  "Chăm sóc quá hạn",
  "Khách web quá hạn phản hồi",
  "Lô hàng về trễ",
] as const;
export type Notice = {
  id: string;
  group: (typeof noticeGroups)[number];
  record: Row;
  title: string;
  info: string;
};
// Seen, or put off until a day. A new due date makes a new notice.
export type Noted = { id: string; until?: string };

export function notices(
  db: DB,
  role: Role,
  today: string,
  now?: string,
): Notice[] {
  if (role === "dealer") return [];
  const result: Notice[] = [];
  const push = (
    group: Notice["group"],
    record: Row,
    title: string,
    info: string,
    mark: string,
  ) =>
    result.push({
      id: [record.id, group, mark].join("|"),
      group,
      record,
      title,
      info,
    });
  for (const r of myTurn(db, role, today))
    push(
      "Chờ tôi duyệt",
      r,
      (isDoc(r.kind)
        ? docLabels[r.kind]
        : r.kind === "quote"
          ? "Báo giá"
          : turnOf(r, role) === "record"
            ? "Ghi doanh số"
            : turnOf(r, role)
              ? "Đơn hàng"
              : claimTurn(r, role)
                ? "Xác nhận thu tiền · đơn"
                : releaseTurn(db, r, role, today)
                  ? "Duyệt xuất kho · đơn"
                  : "Công nợ vượt mức · đơn") +
        " " +
        r.id,
      r.name,
      isDoc(r.kind)
        ? ""
        : String(r.approved?.length ?? 0) +
            // A later report on the same order is news again.
            (claimTurn(r, role) ? "-" + r.claims!.length : ""),
    );
  for (const kind of docKinds)
    for (const r of list(db, kind)) {
      if (["warranty", "care"].includes(r.kind) && overdue(r, today)) {
        const due = (r.kind === "warranty" ? r.eta : r.due)!;
        push(
          r.kind === "warranty" ? "Bảo hành quá hẹn" : "Chăm sóc quá hạn",
          r,
          [r.kind === "care" && r.group, r.id].filter(Boolean).join(" · "),
          r.name + " · hẹn " + vi(due),
          due,
        );
      }
    }
  for (const o of list(db, "order")) {
    if (!debt(o)) continue;
    const plan = dues(o).filter((x) => x.amount > 0),
      late = plan.filter((x) => x.date < today),
      soon = plan.filter((x) => x.date >= today && days(today, x.date) <= 7);
    if (late.length)
      push(
        "Công nợ quá hạn",
        o,
        o.id + " · " + (db[o.customer ?? ""]?.name ?? o.name),
        cash(sum(late, (x) => x.amount)) + " · từ " + vi(late[0].date),
        late[0].date,
      );
    if (soon.length)
      push(
        "Đơn đến hạn thu",
        o,
        o.id + " · " + (db[o.customer ?? ""]?.name ?? o.name),
        cash(sum(soon, (x) => x.amount)) + " · hạn " + vi(soon[0].date),
        soon[0].date,
      );
  }
  for (const a of list(db, "activity")) {
    if (!isOpenTask(a) || a.date > today || callsOff(db, a)) continue;
    push(
      a.date < today ? "Hoạt động quá hạn" : "Đến giờ hôm nay",
      a,
      a.name,
      [a.group, a.date < today ? vi(a.date) : a.time || "Cả ngày", a.rep]
        .filter(Boolean)
        .join(" · "),
      a.date + (a.time ?? ""),
    );
  }
  for (const r of now ? list(db, "lead") : [])
    if ((answerDue(db, r, now!) ?? 0) < 0)
      push(
        "Khách web quá hạn phản hồi",
        r,
        r.name + " · " + r.id,
        [answerText(db, r, now!), r.rep || "Chưa giao"].join(" · "),
        "",
      );
  if (role !== "sale")
    for (const r of list(db, "lot"))
      if (lateLot(r, today))
        push(
          "Lô hàng về trễ",
          r,
          "Lô " + r.id,
          (r.org ?? "") + " · hẹn " + vi(r.eta),
          r.eta!,
        );
  return result;
}
export function sortNotices(all: Notice[], noted: Noted[], today: string) {
  const known = new Map(noted.map((n) => [n.id, n]));
  // Put off: out of the list until its day. Seen: listed, but not counted.
  const listed = all.filter((x) => (known.get(x.id)?.until ?? "") <= today);
  return {
    listed,
    fresh: listed.filter((x) => {
      const n = known.get(x.id);
      return !n || !!n.until;
    }),
  };
}
// Marks of notices that no longer exist are dropped.
export const note = (
  noted: Noted[],
  ids: string[],
  all: Notice[],
  until?: string,
): Noted[] => [
  ...noted.filter((n) => !ids.includes(n.id) && all.some((x) => x.id === n.id)),
  ...ids.map((id) => (until ? { id, until } : { id })),
];
