// Đọc hết nội dung gửi lên trước khi mượn kết nối cơ sở dữ liệu: gửi nhỏ giọt không giữ được kết nối nào.
// Đếm byte thật, vì nội dung chia khúc không khai Content-Length. Quá lớn thì null.
export async function readBody(req: Request, max: number) {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}
