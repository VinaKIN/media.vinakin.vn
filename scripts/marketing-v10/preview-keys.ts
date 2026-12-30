// Hai trang độc lập dùng cùng kho khách, đơn, bản nháp và thông báo B.
// Giữ nguyên phiên đăng nhập chung và giao diện. Áp dụng trước khi tính CSP.
export function scopePreviewKeys(js: string) {
  return js
    .replaceAll("vk.crm.", "vk.crm.previewB.")
    .replaceAll("vk.mkt.seat.v10", "vk.mkt.seat.previewB");
}
