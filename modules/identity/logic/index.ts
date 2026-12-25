// Hàm thuần của phần đăng nhập. Không SQL, không React, không nhập từ server/.

// Nơi quay về sau khi đăng nhập: chỉ trang trong CRM, không bao giờ là địa chỉ ngoài.
export const home = "/crm/workspace";
export function returnPath(value: unknown) {
  if (typeof value !== "string" || value.length > 300 || value[0] !== "/" || /[\\\u0000-\u0020\u007f]/.test(value)) return home;
  const url = URL.parse(value, "https://crm.invalid");
  if (!url || url.origin !== "https://crm.invalid" || !/^\/(crm|tai-khoan)(\/|$)/.test(url.pathname)) return home;
  return url.pathname + url.search;
}

// Tên máy để người dùng nhận ra trong danh sách. Không dùng làm bằng chứng thiết bị.
export function deviceLabel(agent: string | null) {
  const ua = agent ?? "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /SamsungBrowser\//.test(ua)
        ? "Samsung Internet"
        : /(Chrome|CriOS)\//.test(ua)
          ? "Chrome"
          : /(Firefox|FxiOS)\//.test(ua)
            ? "Firefox"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Trình duyệt";
  const system = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad/.test(ua)
      ? "iPhone, iPad"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "máy Mac"
          : /Linux/.test(ua)
            ? "Linux"
            : "máy khác";
  return browser + " trên " + system;
}

// Google chặn đăng nhập trong khung trình duyệt của ứng dụng khác.
export const embedded = (agent: string | null) =>
  /Zalo|FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)/i.test(agent ?? "");

export const loginErrors: Record<string, string> = {
  "het-han": "Lần đăng nhập đã hết hạn. Bấm để thử lại.",
  "khong-duoc": "Tài khoản này chưa được dùng CRM. Liên hệ Quản trị.",
  google: "Chưa kết nối được Google. Người đang đăng nhập vẫn dùng bình thường.",
  huy: "Bạn đã dừng đăng nhập. Bấm để thử lại.",
  nhieu: "Có quá nhiều lần đăng nhập cùng lúc. Chờ một phút rồi thử lại.",
  loi: "Hệ thống đang bận. Thử lại sau ít phút.",
};

export const answers: Record<string, string> = {
  NO_SESSION: "Phiên đã hết. Đăng nhập lại để làm tiếp.",
  REAUTH_REQUIRED: "Nhập mã 6 số để xác nhận trước khi làm việc này.",
  RELOGIN: "Để cài mã 6 số, hãy đăng xuất rồi đăng nhập lại và làm trong 10 phút.",
  FORBIDDEN: "Bạn không có quyền làm việc này.",
  STALE_PAGE: "Trang đã cũ. Tải lại trang rồi làm tiếp.",
  RATE_LIMITED: "Thao tác quá nhanh. Chờ một phút rồi thử lại.",
  INVALID: "Thông tin chưa đúng. Kiểm tra lại các ô.",
  CODE: "Mã chưa đúng hoặc đã dùng. Chờ mã mới rồi nhập lại. Sai 5 lần thì chờ 5 phút.",
  SELF: "Không tự sửa tài khoản của mình. Nhờ quản trị còn lại.",
  ROLES: "Vai trò chưa hợp lệ. QLKD và Sale cần chọn đội; Quản trị không đi cùng vai trò khác.",
  EMAIL_TAKEN: "Email này đang thuộc về người khác.",
  NAME_TAKEN: "Đã có đội tên này.",
  NOT_FOUND: "Không tìm thấy người này.",
  CONFLICT: "Hồ sơ vừa được người khác sửa. Đã tải lại, hãy kiểm tra trước khi làm tiếp.",
  STATE: "Người đã nghỉ hẳn thì không sửa được. Mở lại tài khoản trước.",
  REASON: "Nhập lý do trước khi lưu.",
  UNAVAILABLE: "Hệ thống đang bận. Thử lại sau ít phút.",
};
export const explain = (code: string) => answers[code] ?? answers.UNAVAILABLE;
