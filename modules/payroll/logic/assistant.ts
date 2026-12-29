import { fold } from "./catalog";
import { type PersonView, formatCash, signCash, formatRate } from "./scenario";

// Phân loại ý định bằng Naive Bayes ngay trong trình duyệt. Số liệu chỉ lấy từ bản tính.
const examples = {
  orders: [
    "hoa hồng của tôi tính thế nào đơn hàng nào chưa đủ tiền",
    "truy xuất doanh số trước vat",
    "khách hủy đơn cần thu bao nhiêu",
    "phiếu thu kế toán xác nhận",
  ],
  tasks: [
    "vì sao việc làm lại không cộng điểm kpi",
    "điểm phát sinh workflow duyệt",
    "hiệu suất công việc",
  ],
  time: [
    "ngày công chấm công đã khóa",
    "công chuẩn thiếu công lương cơ bản",
    "tháng này đi làm mấy ngày",
  ],
  diff: [
    "tại sao thực lĩnh tăng giảm chênh lệch",
    "so sánh thu nhập trước sau",
    "tác động thay đổi tỷ lệ",
  ],
  formula: [
    "đề xuất viết công thức hiệu suất kpi",
    "gợi ý cách tính theo ngày công",
    "tạo công thức có điều kiện",
  ],
};
type Intent = keyof typeof examples;
const tokens = (s: string) =>
  fold(s)
    .match(/[a-z]+/g)
    ?.filter(
      (x) =>
        ![
          "toi",
          "cua",
          "nao",
          "va",
          "cho",
          "la",
          "nay",
          "mot",
          "co",
          "sao",
          "bao",
          "nhieu",
        ].includes(x),
    ) ?? [];
const trained = (Object.keys(examples) as Intent[]).map((k) => ({
  k,
  words: tokens(examples[k].join(" ")),
}));
const vocabulary = new Set(trained.flatMap((t) => t.words));
export function intent(question: string) {
  const words = tokens(question).filter((t) => vocabulary.has(t));
  if (words.length < 2) return;
  const scored = trained
    .map(({ k, words: list }) => ({
      k,
      score: words.reduce(
        (a, w) =>
          a +
          Math.log(
            (list.filter((t) => t === w).length + 1) /
              (list.length + vocabulary.size),
          ),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  if (scored[0].score - scored[1].score < 0.18) return;
  return scored[0].k;
}
export function explain(
  question: string,
  row: PersonView,
  old: PersonView,
): { text: string; draft?: string } {
  switch (intent(question)) {
    case "orders":
      return {
        text:
          "Doanh số đủ điều kiện " +
          formatCash(row.eligible) +
          " đ. " +
          row.orders
            .map(
              (o) =>
                o.order +
                " · " +
                o.reason +
                " · " +
                formatRate(o.rate) +
                " → " +
                formatCash(o.commission) +
                " đ",
            )
            .join(". ") +
          (row.adjustment
            ? " Khoản đã trả của đơn hủy chờ đối chiếu, chưa trừ vào kỳ."
            : ""),
      };
    case "time":
      return {
        text: row.time?.locked
          ? "Lô " +
            row.time.lot +
            " đã khóa, " +
            row.time.days +
            "/" +
            row.time.standard +
            " công. Lương chức danh lấy từ hồ sơ và số công."
          : "Chưa có công đã khóa. Nhờ Nhân sự kiểm tra lô bàn giao.",
      };
    case "tasks":
      return {
        text:
          row.points +
          " điểm. " +
          row.tasks.map((t) => t.work + " · " + t.reason).join(". ") +
          ". Công thức mẫu " +
          row.formula,
      };
    case "diff":
      return {
        text:
          row.result && old.result
            ? "Thực lĩnh thay đổi " +
              signCash(row.result.net - old.result.net) +
              " đ. Hoa hồng " +
              signCash(row.commission - old.commission) +
              " đ, hiệu suất " +
              signCash(row.kpi - old.kpi) +
              " đ, khấu trừ " +
              signCash(row.result.deduct - old.result.deduct) +
              " đ."
            : "Chưa thể so sánh. Kiểm tra các dòng cảnh báo.",
      };
    case "formula":
      return {
        text: "Gợi ý thử tính theo điểm và tỷ lệ ngày công. Đơn giá 10.000 đ chỉ là ví dụ. Xem tác động trước khi giữ bản nháp.",
        draft: "=ROUND(DIEM_KPI*10000*SO_CONG/CONG_CHUAN,0)",
      };
    default:
      return {
        text: "Chưa đủ cơ sở để trả lời. Bạn có thể hỏi về đơn hàng, ngày công, điểm KPI hoặc nhờ Kế toán kiểm tra.",
      };
  }
}
