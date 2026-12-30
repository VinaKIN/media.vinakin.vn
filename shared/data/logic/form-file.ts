// Ánh xạ tường minh, không suy đoán theo một phần tên cột.
const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const aliases: Record<string, string> = {
  "so dien thoai": "dien thoai",
  sdt: "dien thoai",
  phone: "dien thoai",
  mobile: "dien thoai",
  "di dong": "dien thoai",
  "ho va ten": "ho ten",
  "full name": "ho ten",
  name: "ten",
  "ten kh": "ten khach hang",
  "ten khach hang doanh nghiep": "ten khach hang",
  "so nha va duong": "dia chi",
  "dia chi hoa don": "dia chi",
  "dia chi chi tiet": "dia chi",
  "tinh thanh pho": "tinh thanh",
  tinh: "tinh thanh",
  "ten khach": "ten khach hang",
  "e mail": "email",
  "thu dien tu": "email",
  "dia chi email": "email",
  address: "dia chi",
  mst: "ma so thue",
  "thong tin them": "ghi chu",
  note: "ghi chu",
  "ngay hen": "ngay hen",
  description: "mo ta",
  title: "tieu de",
};
const canonical = (s: string) => aliases[key(s)] ?? key(s);
export function columnFor(label: string, headers: string[]) {
  const matches = headers
    .map((h, i) => (canonical(h) === canonical(label) && h.trim() ? i : -1))
    .filter((i) => i >= 0);
  return matches.length === 1 ? matches[0] : -1;
}
export function allowedColumn(label: string) {
  const s = key(label);
  if (
    !s ||
    s.length > 88 ||
    /\b(cost|salary|debt|bank|price|credit limit|amount|role|permission|han muc|cong no|no qua han|thanh toan|doanh so|chuyen khoan|chiet khau|tam ung|mat khau|xac thuc|ma bao mat|otp|password|quyen|token|secret|api|khoa|tien|gia|ngan hang|tai khoan|luong|thuong|ton kho|duyet|tim|trang thai|nguoi dung|vai tro|phan quyen|phu trach|dinh danh|cccd|can cuoc|nguoi nhan|nguoi gui|ma pin|xac nhan|he thong|hoa hong|webhook|url|ket noi|mau nhap|chu ky|gui den|so du|ngan sach)\b/.test(
      s,
    )
  )
    return false;
  return true;
}
export function eligibleField(label: string) {
  if (!allowedColumn(label)) return false;
  const s = key(label);
  return /^(so nha va duong|ten|ho ten|ho va ten|tieu de|email|dien thoai|so dien thoai|di dong|sdt|dia chi|ghi chu|mo ta|noi dung|nhu cau|san pham|hang hoa|quy cach|mau sac|thuong hieu|nguon|don vi tinh|cong ty|to chuc|chuc danh|ma so thue|tinh|thanh pho|quan|huyen|phuong|xa|khu vuc|ngay|han|thoi gian|gio|nguoi lien he|khach hang|cong trinh|kien truc su|nha thau|chu dau tu|dia diem|muc tieu|ly do|nhan xet|phuong an|kenh|doi tuong|tu khoa|tom tat|thong tin them|zalo|website|ung vien|chi nhanh|chuyen mon|hoc van|que quan|nghe nghiep|nganh nghe|yeu cau|ket qua|chien dich|chu de|phong ban|loai hinh|van phong|muc dich|nhan hieu|tham chieu|chi tiet|nguoi dai dien|noi cap|noi lam viec|gioi thieu|lead|ghi lai|cong viec|noi dung cong viec|du an|ma san pham|ma hang|ma khach hang)\b/.test(
    s,
  );
}
export function readValue(value: string, type: string): string | null {
  const s = value.trim();
  if (
    !s ||
    s.length > 12000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)
  )
    return null;
  if (/^[=+@-]/.test(s) && !/^\+\d[ \d().-]{6,19}$/.test(s)) return null;
  if (type === "date") {
    const day = s.replace(
      /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/,
      (_, d: string, m: string, y: string) =>
        y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0"),
    );
    if (
      !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day
    )
      return null;
    return day;
  }
  if (type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return null;
  if (type === "tel" && !/^\+?\d[ \d().-]{6,19}$/.test(s)) return null;
  if (type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return null;
  if (type !== "textarea" && /[\r\n]/.test(s)) return null;
  return s;
}
