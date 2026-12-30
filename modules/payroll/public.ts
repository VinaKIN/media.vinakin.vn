import { z } from "zod";
// Bản xem thử chỉ trả mã và trạng thái. Không chuyển bảng lương vào hồ sơ.
export function payrollLinks() {
  const raw = localStorage.getItem("vk.pay.period.preview.1");
  if (!raw) return undefined;
  const { people } = z
    .object({
      people: z.array(z.object({ id: z.string(), active: z.boolean() })),
    })
    .parse(JSON.parse(raw));
  return new Map(people.map((x) => [x.id, x.active]));
}
