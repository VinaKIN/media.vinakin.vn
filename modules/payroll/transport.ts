export async function payrollRequest(
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
) {
  // Chỉ thử lại yêu cầu đọc. Lệnh ghi, xuất và xác nhận mã chỉ gửi một lần.
  const read = (init.method ?? "GET") === "GET";
  for (let attempt = 0; ; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 450));
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, read ? 12000 : 30000);
    try {
      const response = await fetch(path, {
        ...init,
        signal: controller.signal,
        cache: "no-store",
      });
      if (read && !attempt && [502, 503, 504].includes(response.status)) {
        await response.body?.cancel();
        continue;
      }
      const data = await response.json().catch((error) => {
        if (error instanceof SyntaxError) return null;
        throw error;
      });
      return { response, data };
    } catch (e) {
      if (controller.signal.aborted || e instanceof TypeError) {
        if (read && !attempt && !signal?.aborted) continue;
        throw Error(
          read
            ? "Không kết nối được phòng thử. Kiểm tra máy chủ và tải lại."
            : "Chưa nhận được xác nhận. Kiểm tra kết nối trước khi thử lại.",
        );
      }
      throw e;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
}
