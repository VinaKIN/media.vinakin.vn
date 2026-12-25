// Mã chống giả mạo của phiên web, do máy chủ đặt sẵn trong trang. Không có phiên web thì không thêm gì.
let renewed: string | undefined;
export const renewCsrf = (value: string) => {
  renewed = value;
};
export function csrfHeader(): Record<string, string> {
  const value = renewed ?? document.querySelector<HTMLMetaElement>('meta[name="vk-csrf"]')?.content;
  return value ? { "X-VK-CSRF": value } : {};
}
