import { z } from "zod";
const code = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/);
const reference = z.string().regex(/^[A-Za-zĐđ0-9_-]{1,90}$/);
const day = z.iso.date();
const sheet = z.strictObject({
  version: z.literal("VinaKIN-availability-1"),
  from: day,
  to: day,
  people: z
    .array(z.strictObject({ code, away: z.array(z.strictObject({ from: day, to: day })).max(366) }))
    .max(500),
  projects: z
    .array(
      z.strictObject({
        site: reference,
        order: reference,
        people: z.int().nonnegative(),
        planned: z.int().nonnegative(),
        allocated: z.int().nonnegative(),
      }),
    )
    .max(2000),
});
export type Availability = z.infer<typeof sheet>;
export type SalesViewer = "manager" | "director" | "sale" | "dealer";
export function canReadAvailability(role: SalesViewer) {
  return role === "director" || role === "manager";
}
export function readAvailability(value: unknown, role: SalesViewer, live: boolean) {
  if (live || !canReadAvailability(role)) throw Error("Không có quyền xem lịch vắng.");
  const parsed = sheet.safeParse(value);
  if (!parsed.success) throw Error("Chỉ nhận tệp đối chiếu mẫu đúng phiên bản, không kèm hồ sơ cá nhân.");
  const s = parsed.data;
  if (
    s.from > s.to ||
    new Set(s.people.map((x) => x.code)).size !== s.people.length ||
    new Set(s.projects.map((x) => x.site)).size !== s.projects.length ||
    s.people.some((p) => p.away.some((d) => d.from > d.to || d.from < s.from || d.to > s.to))
  )
    throw Error("Trùng mã hoặc sai kỳ đối chiếu.");
  return s;
}
export function absent(value: unknown, role: SalesViewer, live: boolean, code: string, date: string) {
  return (
    readAvailability(value, role, live)
      .people.find((x) => x.code === code)
      ?.away.some((x) => x.from <= date && x.to >= date) ?? false
  );
}
export function installation(value: unknown, role: SalesViewer, live: boolean, order: string) {
  return readAvailability(value, role, live).projects.filter((x) => x.order === order);
}
