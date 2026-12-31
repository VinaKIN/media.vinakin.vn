import { writeXlsx } from "../../../shared/data/logic/sheet";
import type { Sheet } from "../../../shared/data/logic/guided-import";

export const baseCustomerColumns = [
  "id",
  "name",
  "phone",
  "email",
  "taxId",
  "group",
  "city",
  "address",
  "source",
  "rep",
  "note",
] as const;
export const fields = [...baseCustomerColumns, "contact", "interest"] as const;
export type Field = (typeof fields)[number];
export const labels: Record<Field, string> = {
  id: "Mã",
  name: "Tên",
  phone: "Điện thoại",
  email: "Email",
  taxId: "Mã số thuế",
  group: "Nhóm khách",
  city: "Tỉnh thành",
  address: "Địa chỉ",
  source: "Nguồn",
  rep: "Phụ trách",
  note: "Ghi chú",
  contact: "Người liên hệ",
  interest: "Thương hiệu quan tâm",
};
export type InputRow = { line: number } & Record<Field, string>;
export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export const maxRows = 5000;
export function template(short = false) {
  return writeXlsx([
    { name: "Khách hàng", rows: [(short ? fields.slice(0, 5) : fields).map((k) => labels[k])] },
    {
      name: "Hướng dẫn",
      rows: [
        ["Cột", "Cách nhập"],
        ["Mã, Tên", "Bắt buộc. Đặt mã, điện thoại, mã số thuế ở dạng văn bản để giữ số 0 đầu."],
        ["Phụ trách", "Để trống để tự phụ trách. Quản lý được điền họ tên Sale cùng đội như trong CRM."],
        ["Điện thoại", "Nhập một số, gồm cả đầu số 0 hoặc mã quốc gia."],
        [
          "Dữ liệu",
          "Chỉ nhập giá trị vào trang Khách hàng. Không dùng công thức. Tối đa 5.000 dòng và 10 MB.",
        ],
        ["Kiểm tra", "Không nhập những dòng lỗi, trùng hoặc nghi trùng. Không ghi đè hồ sơ cũ."],
      ],
    },
  ]);
}
export const customerFields = fields.map((key) => ({
  key,
  label: labels[key],
  required: key === "id" || key === "name",
}));
export function customerMap(header: string[]) {
  const aliases: Record<string, Field> = {
    makhachhang: "id",
    makh: "id",
    tencongty: "name",
    masale: "rep",
    tinhtp: "city",
    tenkhachhang: "name",
    tenkh: "name",
    mst: "taxId",
    sdt: "phone",
    sodienthoai: "phone",
    maphutrach: "rep",
    nhanvienphutrach: "rep",
    tinh: "city",
    nhom: "group",
  };
  const map = header.map(
    (h) =>
      fields.find((k) => fold(labels[k]) === fold(h) || fold(k) === fold(h)) ??
      (Object.hasOwn(aliases, fold(h)) ? aliases[fold(h)] : undefined),
  );
  return map.map((v) => v ?? "");
}
export function customerSheet(sheets: Sheet[]) {
  const matches = sheets.filter((s) => ["khachhang", "customer", "kh"].includes(fold(s.name)));
  const sheet = matches.length === 1 ? matches[0] : sheets.length === 1 ? sheets[0] : undefined;
  if (!sheet?.rows.length) throw Error("Cần một trang Khách hàng có tiêu đề theo mẫu.");
  return sheet;
}
export function parseCustomers(sheets: Sheet[]): InputRow[] {
  const sheet = customerSheet(sheets);
  const [header, ...data] = sheet.rows;
  const map = customerMap(header);
  const used = map.filter(Boolean);
  if (!used.includes("id") || !used.includes("name"))
    throw Error("Thiếu cột Mã hoặc Tên. Hãy dùng mẫu Khách hàng.");
  if (new Set(used).size !== used.length)
    throw Error("Có hai cột cùng ý nghĩa. Chỉ giữ một cột cho mỗi trường.");
  if (header.some((h, i) => h && !map[i]) || data.some((row) => row.some((v, i) => v && !map[i])))
    throw Error("Có cột ngoài mẫu. Kiểm tra lại tiêu đề trước khi nhập.");
  if (!data.length || data.length > maxRows) throw Error("Cần từ 1 đến 5.000 dòng khách hàng.");
  return data.map(
    (row, i) =>
      ({
        line: sheet.lines?.[i + 1] ?? i + 2,
        ...Object.fromEntries(fields.map((k) => [k, row[map.indexOf(k)]?.trim() ?? ""])),
      }) as InputRow,
  );
}
export function download(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  );
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const downloadShort = () => download(template(true), "Mau-khach-hang-rut-gon.xlsx");
export const downloadTemplate = () => download(template(), "Mau-khach-hang-VinaKIN.xlsx");
