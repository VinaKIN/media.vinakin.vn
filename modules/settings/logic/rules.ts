// Defaults and readers of the settings. Every figure here is an example for the
// trial page; the company's own figures are entered by the director.
import {
  datedKeys,
  type DatedKey,
  type DatedRule,
  type DocRules,
  type DupeRules,
  type HoldRules,
  type PrintKind,
  type PrintView,
  type Scoring,
} from "./schema";

export const defaultDocs: DocRules = {
  quoteDays: 15,
  quoteWarn: 3,
  draftDays: 7,
  quoteNote: "",
  orderNote: "",
};
export const defaultHolds: HoldRules = { days: 10, ranks: [2, 4, 6] };
export const defaultDupes: DupeRules = {
  fields: ["taxId", "phone", "email"],
  block: false,
};
export const defaultIdle = 45;
export const defaultScoring: Scoring = {
  rules: [
    {
      id: "phone",
      name: "Có điện thoại",
      field: "phone",
      test: "has",
      points: 20,
    },
    {
      id: "project",
      name: "Có công trình",
      field: "building",
      test: "has",
      points: 30,
    },
    {
      id: "referral",
      name: "Nguồn giới thiệu",
      field: "source",
      test: "is",
      value: "Giới thiệu",
      points: 15,
    },
    {
      id: "city",
      name: "Thiếu tỉnh, thành",
      field: "city",
      test: "lacks",
      points: -10,
    },
  ],
  hot: 50,
  warm: 20,
};
type Settings =
  | {
      docs?: DocRules;
      holds?: HoldRules;
      dupes?: DupeRules;
      idle?: number;
      scoring?: Scoring;
      later?: DatedRule[];
      prints?: Partial<Record<PrintKind, PrintView>>;
    }
  | undefined;
export const docsOf = (s: Settings) => s?.docs ?? defaultDocs;
export const holdsOf = (s: Settings) => s?.holds ?? defaultHolds;
export const dupesOf = (s: Settings) => s?.dupes ?? defaultDupes;
export const idleOf = (s: Settings) => s?.idle ?? defaultIdle;
export const scoringOf = (s: Settings) => s?.scoring ?? defaultScoring;

export const isDated = (key: string): key is DatedKey =>
  datedKeys.some((k) => k === key);
// The settings in force on a day: rules whose start day has come replace the
// ones before them. Documents already sent keep what was written on them.
export function inForce<T extends object>(settings: T, today: string): T {
  const later = (settings as { later?: DatedRule[] }).later;
  const due = later
    ?.filter((x) => x.from <= today)
    .sort((a, b) => a.from.localeCompare(b.from));
  if (!due?.length) return settings;
  return Object.assign({}, settings, ...due.map((x) => x.data), {
    later: later!.filter((x) => x.from > today),
  }) as T;
}

export const printNames: Record<PrintKind, string> = {
  quoteShort: "Báo giá rút gọn",
  quoteFull: "Báo giá đầy đủ",
  orderConfirm: "Xác nhận đơn hàng",
  delivery: "Phiếu giao hàng",
  payment: "Đề nghị thanh toán",
};
// Columns that may be left out; the code, name and quantity always print.
export const printColumns: Record<PrintKind, string[]> = {
  quoteShort: ["Màu", "Kích thước", "Đơn vị", "VAT"],
  quoteFull: ["Màu", "Kích thước", "Đơn vị", "Giảm", "VAT", "Ghi chú dòng"],
  orderConfirm: ["Màu", "Kích thước", "Đơn vị", "Giảm", "VAT", "Ghi chú dòng"],
  delivery: ["Màu", "Kích thước", "Đơn vị", "Ghi chú dòng"],
  payment: ["Ngày đến hạn", "Đã thu"],
};
const signers: Record<PrintKind, string[]> = {
  quoteShort: ["Người lập", "Khách hàng"],
  quoteFull: ["Người lập", "Khách hàng"],
  orderConfirm: ["Người lập", "Khách hàng"],
  delivery: ["Người giao", "Người nhận", "Thủ kho"],
  payment: ["Người đề nghị", "Kế toán"],
};
export const printOf = (s: Settings, kind: PrintKind): PrintView =>
  s?.prints?.[kind] ?? {
    hide: [],
    opening: "",
    closing: "",
    signers: signers[kind],
  };
