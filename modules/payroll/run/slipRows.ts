import { lines } from "../logic/public-sample";
import type { Result } from "./model";
import { formatMonth } from "./book";

export function slipMonth(month: string) {
  const [year, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const period = formatMonth(month);
  return "Lương T" + period + " · 01/" + period + " – " + last + "/" + period;
}

export const slipNumber = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2 });

type Value = string | number;
type Detail = { label: string; value: Value; formula?: string };
type Row = {
  label: string;
  value?: Value;
  description: string;
  maskedDescription: string;
  explanation: string;
  formula?: string;
  details: Detail[];
};

// Use the period snapshot only. Zero is a value, an unallocated amount is not.
export function slipRows(
  r: Result,
  allowFormula: boolean,
  combined = false,
): Row[] {
  const { employee: e, input: x } = r;
  const beforeTax = r.deduct - r.tax;
  const visible = r.extras.filter((v) => v.show);
  const values: Record<string, Value> = {
    "Mã nhân sự": e.id,
    "Tên nhân sự": e.name,
    "Tên vị trí": e.job,
    CHI_TIEU: e.target,
    TONG_DOANH_SO: x.sales,
    LUONG_CHUC_DANH: r.wage,
    PHU_CAP: r.allowance,
    LUONG_HIEU_SUAT: x.kpi,
    "BHXH + BHYT + BHTN": r.insurance,
    SO_CONG_CHUAN: r.standard,
    TONG_CONG_DI_LAM_THUC_TE_THEO_NGAY: x.days,
    HOA_HONG_B2C: x.commission,
    CONG_THU_NHAP_KHAC: x.other,
    GIAM_TRU_KHAC: r.otherDed,
    TONG_THU_NHAP: r.gross,
    "Tổng các khoản giảm trừ": beforeTax,
    "Thu nhập trước thuế TNCN": r.gross - beforeTax,
    THUE_TNCN: r.tax,
    THUC_LINH: r.net,
  };
  if (e.target > 0)
    values.TI_LE_HOAN_THANH = slipNumber((100 * x.sales) / e.target) + "%";
  const descriptions: Record<string, string> = {
    "Mã nhân sự": "Mã nhân sự trong hồ sơ VinaKIN",
    "Tên nhân sự": "Họ và tên nhân viên",
    "Tên vị trí": "Chức danh trong kỳ lương",
    CHI_TIEU: "Mục tiêu doanh số trong kỳ",
    TONG_DOANH_SO: "Doanh số ghi nhận trong kỳ",
    TI_LE_HOAN_THANH: e.target
      ? "Tỷ lệ doanh số đạt được so với chỉ tiêu"
      : "Chưa có chỉ tiêu lớn hơn 0 để tính tỷ lệ",
    LUONG_CHUC_DANH: "Lương chức danh theo số ngày công thực tế",
    PHU_CAP: "Các khoản phụ cấp áp dụng trong kỳ",
    LUONG_HIEU_SUAT: "Tiền hiệu suất đã ghi nhận",
    "BHXH + BHYT + BHTN": "Tổng bảo hiểm nhân viên đóng",
    SO_CONG_CHUAN: "Số ngày công chuẩn của kỳ",
    TONG_CONG_DI_LAM_THUC_TE_THEO_NGAY: "Số ngày công thực tế trong kỳ",
    DIEM_HIEU_SUAT: "Điểm KPI trong kỳ",
    HOA_HONG_B2C: combined
      ? "Hoa hồng đủ điều kiện theo đơn hàng"
      : "Hoa hồng bán lẻ trong kỳ",
    HOA_HONG_CHUC_VU__KIEM_NHIEM:
      "Hoa hồng theo vị trí hoặc nhiệm vụ kiêm nhiệm",
    CONG_THU_NHAP_KHAC: "Thu nhập bổ sung đã ghi nhận",
    GIAM_TRU_KHAC: "Các khoản giảm trừ khác trong kỳ",
    GIAM_TRU_DI_TRE_VE_SOM__NGUON_CONG_:
      "Đối chiếu nguồn chấm công, không tự trừ lương",
    TONG_THU_NHAP: "Tổng các khoản thu nhập trước khấu trừ",
    "Tổng các khoản giảm trừ":
      "Bảo hiểm và các khoản trừ khác, chưa gồm thuế và tạm ứng",
    "Thu nhập trước thuế TNCN": "Thu nhập còn lại sau các khoản giảm trừ",
    THUE_TNCN: "Thuế thu nhập cá nhân trong kỳ",
    THUC_LINH: x.advance
      ? "Sau thuế và tạm ứng " + slipNumber(x.advance) + " đ"
      : "Số tiền nhận sau các khoản khấu trừ",
  };
  const rule: Record<string, string> = {
    LUONG_CHUC_DANH:
      "LUONG_CHUC_DANH · Lương áp dụng × " + x.days + " / " + r.standard,
    TI_LE_HOAN_THANH: "Doanh số / Chỉ tiêu × 100%",
    THUC_LINH: "THUC_LINH · TONG_THU_NHAP − TONG_KHAU_TRU − TAM_UNG",
  };
  const item = (label: string, value: Value): Detail => ({ label, value });
  const supplementary = (income: boolean) => {
    const all = r.extras.filter((v) => (v.kind === "Thu nhập") === income);
    const result: Detail[] = all
      .filter((v) => v.show)
      .map((v) => ({
        label: v.name,
        value: v.amount,
        formula: allowFormula ? v.formula : undefined,
      }));
    const privateItems = all.filter((v) => !v.show);
    if (privateItems.length)
      result.push(
        item(
          "Khoản gộp khác",
          privateItems.reduce((sum, v) => sum + v.amount, 0),
        ),
      );
    return result;
  };
  const origin: Record<string, string> = {
    CHI_TIEU: "Chỉ tiêu của nhân viên tại thời điểm tính kỳ lương.",
    TONG_DOANH_SO: "Lấy từ cột Doanh số trong dữ liệu đầu vào của kỳ.",
    TI_LE_HOAN_THANH: "So sánh doanh số thực hiện với mục tiêu của cùng kỳ.",
    LUONG_CHUC_DANH:
      "Tính theo lương áp dụng và tỷ lệ ngày công thực tế so với công chuẩn.",
    PHU_CAP: "Các khoản áp dụng theo đơn vị và chức danh của nhân viên.",
    LUONG_HIEU_SUAT:
      "Lấy tiền hiệu suất từ đầu vào KPI, tách biệt với điểm đánh giá.",
    SO_CONG_CHUAN: "Công chuẩn áp dụng cho bảng lương đã tính.",
    TONG_CONG_DI_LAM_THUC_TE_THEO_NGAY:
      "Theo số công đã chốt của nhân viên trong kỳ.",
    HOA_HONG_B2C: "Lấy từ cột Hoa hồng trong dữ liệu đầu vào của kỳ.",
    CONG_THU_NHAP_KHAC: "Lấy từ cột Thu nhập khác trong dữ liệu đầu vào.",
    GIAM_TRU_KHAC:
      "Gồm khoản trừ nhập trong kỳ và khoản áp dụng theo chính sách.",
  };
  const details: Record<string, Detail[]> = {
    "BHXH + BHYT + BHTN": r.insParts.map((n, i) =>
      item(["BHXH", "BHYT", "BHTN"][i], n),
    ),
    TONG_THU_NHAP: [
      item("Lương chức danh", r.wage),
      item("Phụ cấp", r.allowance),
      item("Lương hiệu suất", x.kpi),
      item("Sản phẩm", x.product),
      item("Làm thêm", x.overtime),
      item(combined ? "Hoa hồng bán hàng" : "Hoa hồng B2C", x.commission),
      item("Cộng thu nhập khác", x.other),
      ...supplementary(true),
    ],
    "Tổng các khoản giảm trừ": [
      item("Bảo hiểm", r.insurance),
      item("Giảm trừ khác", r.otherDed),
      ...supplementary(false),
    ],
    "Thu nhập trước thuế TNCN": [
      item("Tổng thu nhập", r.gross),
      item("Trừ các khoản giảm trừ", beforeTax),
    ],
    THUE_TNCN: [
      item("Phương pháp", e.tax),
      ...(r.bands.length
        ? [
            item("Giảm trừ gia cảnh", r.relief),
            item("Căn cứ thuế lũy tiến", r.taxable),
            ...r.bands.map((n, i) => item("Thuế bậc " + (i + 1), n)),
          ]
        : []),
      item("Thuế TNCN", r.tax),
    ],
    THUC_LINH: [
      item("Tổng thu nhập", r.gross),
      item("Trừ khấu trừ gồm thuế", r.deduct),
      item("Trừ tạm ứng", x.advance),
      item("Thực lĩnh", r.net),
    ],
  };
  return lines.map(([label, code]) => {
    const key = code || label;
    const extra = visible.find((v) => v.code === key);
    const value = values[key] ?? extra?.amount;
    const description =
      descriptions[key] ??
      (key.startsWith("HOA_HONG_") || key.startsWith("HH_B2B_MAU_")
        ? "Hoa hồng bán buôn theo nhóm hàng"
        : "Doanh số theo nhóm hàng");
    const explanation =
      value === undefined
        ? key === "TI_LE_HOAN_THANH"
          ? "Chỉ tiêu bằng 0 nên không thể tính tỷ lệ."
          : "Chưa có dữ liệu riêng cho dòng này trong kỳ lương."
        : extra
          ? extra.name +
            " · Đã tính trong " +
            (extra.kind === "Thu nhập"
              ? "tổng thu nhập."
              : "tổng các khoản giảm trừ.")
          : (origin[key] ?? e.unit + " · " + e.job);
    return {
      label: combined && key === "HOA_HONG_B2C" ? "Hoa hồng bán hàng" : label,
      value,
      description:
        value === undefined && key !== "TI_LE_HOAN_THANH"
          ? "Chưa có dữ liệu riêng trong kỳ"
          : description,
      maskedDescription:
        key === "THUC_LINH"
          ? "Số tiền nhận sau khấu trừ và tạm ứng"
          : key === "TI_LE_HOAN_THANH"
            ? "Tỷ lệ doanh số đạt được so với chỉ tiêu"
            : description,
      explanation,
      details: details[key] ?? [],
      formula:
        allowFormula && value !== undefined
          ? extra?.formula || rule[key]
          : undefined,
    };
  });
}
