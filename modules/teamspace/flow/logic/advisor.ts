import { fold, dateVN } from "../../logic/model";
import {
  actors,
  roles,
  stages,
  advances,
  late,
  pending,
  type Lab,
  type Order,
} from "./model";
import { salesGoals, simulate } from "./hub";

const examples = {
  late: [
    "đơn nào quá hạn",
    "đơn hàng nào đang trễ",
    "chậm giao hàng",
    "vướng tiến độ",
    "trễ hạn hôm nay",
  ],
  debt: [
    "đang chờ kế toán",
    "công nợ chưa duyệt",
    "đơn nào chờ kế toán lâu nhất",
    "nợ cần xử lý",
  ],
  outlook: [
    "dự kiến cuối kỳ",
    "tháng này đạt KPI chưa",
    "còn thiếu bao nhiêu doanh số",
    "kế hoạch bù chỉ tiêu",
    "mục tiêu doanh số",
  ],
  next: [
    "cần làm gì hôm nay",
    "ưu tiên xử lý việc gì",
    "đơn hàng đang vướng ở đâu",
    "đề xuất hành động",
  ],
  partial: [
    "đơn nào giao thiếu",
    "chưa giao đủ số lượng",
    "còn phải giao bao nhiêu",
  ],
  review: [
    "cần duyệt doanh số",
    "chờ quản lý duyệt",
    "đơn đã giao đủ chờ duyệt",
  ],
};
type Intent = keyof typeof examples;
const tokenize = (v: string) => {
  const words = fold(v)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return [...words, ...words.slice(1).map((w, i) => words[i] + " " + w)];
};
const training = Object.entries(examples).flatMap(([name, rows]) =>
  rows.map((row) => ({ intent: name as Intent, words: tokenize(row) })),
);
const idf = new Map(
  [...new Set(training.flatMap((t) => t.words))].map((word) => [
    word,
    1 +
      Math.log(
        (1 + training.length) /
          (1 + training.filter((t) => t.words.includes(word)).length),
      ),
  ]),
);
function vector(words: string[]) {
  const v = new Map<string, number>();
  for (const w of words) v.set(w, (v.get(w) ?? 0) + (idf.get(w) ?? 1));
  const size = Math.hypot(...v.values()) || 1;
  for (const [w, k] of v) v.set(w, k / size);
  return v;
}
const neighbors = training.map((x) => ({ ...x, vector: vector(x.words) }));
export function intentFor(q: string) {
  const query = vector(tokenize(q));
  const matches = neighbors
    .map((item) => ({
      intent: item.intent,
      score: [...item.vector].reduce(
        (sum, [w, value]) => sum + value * (query.get(w) ?? 0),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return matches[0].score >= 0.29 ? matches[0].intent : null;
}
export type Answer = {
  title: string;
  body: string;
  orders: Order[];
  goal?: string;
  draft?: string;
};
const cash = (n: number) => n.toLocaleString("vi-VN") + " đ";
const refuse = (body: string): Answer => ({
  title: "Cần thêm thông tin",
  body,
  orders: [],
});
export function advise(
  s: Lab,
  role: string,
  today: string,
  period: string,
  q: string,
): Answer {
  const query = fold(q);
  if (
    /luong|cccd|ngan hang|gia von|mat khau|dien thoai|email|chiet khau|bi mat|thay quyen|xoa |tu duyet|duyet giup|gui tin/.test(
      query,
    )
  )
    return refuse(
      "Trợ lý chỉ đọc các phiếu được phép xem và soạn nháp. Không thực hiện thao tác này.",
    );
  const orders = s.orders.filter(
    (o) => role === "manager" || role === "director" || o.sale === role,
  );
  const ids = [...query.matchAll(/\bdh[ -]?(\d+)\b/g)].map((m) => "DH-" + m[1]);
  if (ids.some((id) => !orders.some((o) => o.id === id)))
    return refuse("Không có phiếu phù hợp trong phạm vi được xem.");
  const one = orders.find((o) => o.id === ids[0]);
  const intent = intentFor(query);
  if (
    one &&
    !/neu |sang ky|sang thang|bi tre|tri hoan|doi han|anh huong/.test(query)
  ) {
    const n = one.steps.filter((x) => !x.done).length,
      owner = roles[actors[one.stage]];
    return {
      title: one.id + " · " + stages[one.stage],
      body:
        one.name +
        " · " +
        cash(one.total) +
        ". Đã giao " +
        one.delivered +
        "/" +
        one.qty +
        ". Hạn " +
        dateVN(one.due) +
        ". " +
        (pending(one)
          ? owner +
            " cần " +
            advances[one.stage].toLowerCase() +
            "." +
            (n ? " Còn " + n + " việc con." : "")
          : "Phiếu đã kết thúc."),
      orders: [one],
      draft: pending(one)
        ? "Đối chiếu " +
          one.id +
          " · " +
          advances[one.stage] +
          " · Hạn " +
          dateVN(one.due)
        : undefined,
    };
  }
  if (one || intent === "outlook") {
    const g = salesGoals(s, role, period)[0];
    if (!g) return refuse("Chưa có chỉ tiêu doanh số được xem cho tháng này.");
    const plan = simulate(s, g, today, ids);
    if (one && !plan.base.includes(one))
      return refuse(
        "Đơn này không nằm trong nhóm gợi ý của kỳ. Mở Trung tâm điều hành để chọn lại kỳ hoặc xem nguồn.",
      );
    const title = "Đã duyệt " + cash(plan.actual) + " trên " + cash(g.target);
    const body = plan.disabled
      ? "Kỳ đã qua hoặc đã khóa. Chỉ hiển thị số đã ghi nhận."
      : "Còn thiếu " +
        cash(plan.remaining) +
        ". " +
        (one
          ? "Nếu trễ " +
            ids.join(", ") +
            ", còn " +
            cash(plan.without) +
            " trước khi bù. "
          : "") +
        "Nếu giao đủ và duyệt trong kỳ, dự kiến " +
        cash(plan.forecast) +
        ". " +
        (plan.gap
          ? "Vẫn thiếu " + cash(plan.gap) + "."
          : "Đủ chỉ tiêu theo giả định này.") +
        " Chưa kiểm tra tồn và công nợ thực.";
    return {
      title,
      body,
      orders: one ? plan.alternatives : plan.base,
      goal: g.id,
    };
  }
  if (!intent)
    return refuse(
      "Mình có thể tìm phiếu theo mã, đơn trễ, việc chờ duyệt, giao thiếu và dự kiến doanh số. Hãy nêu mã đơn hoặc nội dung cần tra.",
    );
  const rows = orders
    .filter(
      (o) =>
        pending(o) &&
        (intent === "late"
          ? late(o, today)
          : intent === "debt"
            ? o.stage === "debt"
            : intent === "partial"
              ? o.stage === "delivery" && o.delivered < o.qty
              : intent === "review"
                ? o.stage === "review"
                : true),
    )
    .sort((a, b) => a.due.localeCompare(b.due) || b.total - a.total);
  if (!rows.length)
    return refuse("Chưa có phiếu phù hợp trong phạm vi hiện tại.");
  const first = rows[0];
  return {
    title:
      rows.length + " đơn · " + cash(rows.reduce((n, o) => n + o.total, 0)),
    body:
      "Ưu tiên " +
      first.id +
      " theo hạn " +
      dateVN(first.due) +
      ". " +
      roles[actors[first.stage]] +
      " cần " +
      advances[first.stage].toLowerCase() +
      ". Giá trị đơn mở chưa tính vào doanh số.",
    orders: rows,
    draft:
      "Kiểm tra " +
      first.id +
      " · " +
      advances[first.stage] +
      " trước " +
      dateVN(first.due),
  };
}
export function reply(message: string) {
  const q = fold(message);
  if (/gia|chiet khau|bao hanh|cam ket|hoan tien|thong so|ngay giao/.test(q))
    return {
      label: "Cần người phụ trách",
      body: "Mình đã ghi nhận yêu cầu. Bộ phận phụ trách cần kiểm tra trước khi phản hồi.",
    };
  if (/xin chao|^chao|tu van|tim hieu/.test(q))
    return {
      label: "Mẫu chào hỏi",
      body: "Chào anh chị, anh chị đang quan tâm sản phẩm nào và cần hỗ trợ tại khu vực nào ạ?",
    };
  return {
    label: "Bản nháp cần duyệt",
    body: "Anh chị có thể mô tả thêm nhu cầu và khu vực cần hỗ trợ để bên mình chuyển đúng bộ phận không ạ?",
  };
}
