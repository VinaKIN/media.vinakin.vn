import { creditStatus, released } from "../../../lib/crm/sales-links";
import type { DB } from "../../../lib/crm/sales-model";
import { total } from "../../../lib/crm/sales-calc";
import {
  defaults,
  display,
  keys,
  rules,
  simulate,
  valid,
  type Actor,
  type Book,
  type Policy,
  type Rule,
  type Ticket,
} from "./control";

export const useOf: Record<
  Rule,
  { target: string; area: string; check: string }
> = {
  credit: {
    target: "sales/credit",
    area: "Đơn hàng · Hạn mức",
    check:
      "Thử đơn vượt hạn mức nhưng chưa quá hạn. Kiểm tra thêm trường hợp đúng bằng ngưỡng.",
  },
  days: {
    target: "sales/days",
    area: "Đơn hàng · Tuổi nợ",
    check:
      "Đặt mức vượt bằng 0 và tăng số ngày quá hạn. So sánh người duyệt trước và sau.",
  },
  team: {
    target: "roles",
    area: "Xuất danh sách của đội",
    check:
      "Thử cùng một thao tác xuất dưới vai trò Quản lý và Sale. Kiểm tra phạm vi ngoài đội.",
  },
  kerf: {
    target: "catalog",
    area: "Kho · Phương án cắt",
    check:
      "Đối chiếu cây SG-01 trước và sau hao hụt. Thử cả cây đúng chiều dài và cây đã giữ.",
  },
  deal: {
    target: "sales/deal",
    area: "Báo giá · Giá theo thương hiệu",
    check:
      "So sánh dòng A và B cùng số lượng. Giá chỉ nhận mức giảm có lợi hơn giữa hạng và chương trình.",
  },
  bank: {
    target: "company",
    area: "Mẫu in · Đề nghị thanh toán",
    check:
      "Đối chiếu đơn chưa xác nhận với đơn đã phát hành. Khi in lại, chứng từ cũ phải giữ phiên bản ban đầu.",
  },
};
export const scopes = [...new Set(keys.map((k) => rules[k].scope))];
export function policyAt(book: Book, version: number) {
  const p: Policy = { ...defaults };
  for (const t of book.requests
    .filter((t) => t.status === "Đã duyệt" && t.version < version)
    .sort((a, b) => a.version - b.version)) {
    p[t.key] = t.to;
  }
  return p;
}
export function replay(book: Book, t: Ticket) {
  const p = policyAt(book, t.version);
  if (
    p[t.key] !== t.from ||
    t.actor !== rules[t.key].owner ||
    !valid(t.key, t.to) ||
    t.to === t.from ||
    (t.key === "bank" && !t.to)
  )
    return;
  return simulate({ ...book, config: p, version: t.version }, t.key, t.to).rows;
}
export function sameResult(a: Ticket["comparison"], b: Ticket["comparison"]) {
  return (
    !!a &&
    !!b &&
    a.length === b.length &&
    a.every(
      ({ name, old, value }, i) =>
        name === b[i].name && old === b[i].old && value === b[i].value,
    )
  );
}
export function reviewScope(
  book: Book,
  scope: string,
  companyBank: string | undefined,
) {
  const requests = book.requests
    .filter((t) => t.status === "Đã duyệt" && rules[t.key].scope === scope)
    .sort((a, b) => b.version - a.version);
  const wanted = requests.length ? requests[0].version + 1 : 1;
  const received = book.received[scope] ?? 0;
  const problems: string[] = [];
  const expected = policyAt(book, book.version);
  const relevant = keys.filter((k) => rules[k].scope === scope);
  if (!relevant.length || wanted > book.version || received > book.version)
    problems.push("Phiên bản ngoài phạm vi.");
  if (relevant.some((k) => expected[k] !== book.config[k]))
    problems.push("Giá trị hiện tại khác phiếu đã duyệt.");
  if (
    scope === rules.bank.scope &&
    book.config.bank &&
    companyBank !== display("bank", book.config.bank)
  )
    problems.push("Tài khoản trên mẫu in CRM chưa khớp phiếu đã duyệt.");
  let tested = 0;
  for (const t of requests) {
    const rows = replay(book, t);
    if (!rows || !sameResult(t.comparison ?? rows, rows))
      problems.push("Cần xem lại kết quả phiếu #" + t.id + ".");
    else tested += rows.length;
  }
  return {
    scope,
    requests,
    received,
    wanted,
    tested,
    problems,
    pending: received < wanted || problems.length > 0,
  };
}
export function acknowledge(
  book: Book,
  who: Actor,
  scope: string,
  bank: string | undefined,
  checkedVersion: number,
) {
  if (who !== "director" && who !== "admin")
    throw Error("Không có quyền đối soát.");
  const check = reviewScope(book, scope, bank);
  if (
    book.version !== checkedVersion ||
    check.problems.length ||
    !check.pending
  )
    throw Error("Kết quả không còn phù hợp. Kiểm tra lại trước khi đồng bộ.");
  return { ...book, received: { ...book.received, [scope]: check.wanted } };
}

// Giữ dữ liệu CRM nguyên trạng. Chỉ thay hai tham số trong phép tính đối chiếu.
export function creditImpact(
  db: DB,
  today: string,
  p: Policy,
  key: "days" | "credit",
  to: number,
) {
  const model = (policy: Policy): DB => ({
    ...db,
    settings: {
      ...db.settings,
      creditTier: {
        ...db.settings.creditTier,
        over: policy.credit,
        late: policy.days,
      },
    },
  });
  const a = model(p),
    b = model({ ...p, [key]: to });
  return Object.values(db)
    .flatMap((row) => {
      if (
        row.kind !== "order" ||
        !row.active ||
        row.deleted ||
        row.status === "Đã hủy" ||
        released(row)
      )
        return [];
      const missing =
        !row.customer ||
        !db[row.customer] ||
        !row.lines?.length ||
        total(row) <= 0;
      const outcome = (snapshot: DB) => {
        if (missing) return "Chưa đủ dữ liệu";
        const calc = creditStatus(snapshot, row, today);
        if (calc.limit === undefined) return "Chưa có hạn mức";
        if (!calc.required) return "Kiểm tra thường";
        if (calc.approved) return "Đã duyệt hợp lệ";
        return row.creator === "manager" || calc.level === "director"
          ? "Giám đốc"
          : "Quản lý kinh doanh";
      };
      return [
        { id: row.id, status: row.status, old: outcome(a), value: outcome(b) },
      ];
    })
    .sort(
      (x, y) =>
        Number(y.old !== y.value) - Number(x.old !== x.value) ||
        x.id.localeCompare(y.id, "vi"),
    );
}
