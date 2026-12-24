import { appendFileSync, existsSync, statSync } from "node:fs";
import { z } from "zod";

const shape = z.strictObject({
  text: z.string().trim().min(1).max(2000),
  by: z.string().trim().max(80).default(""),
  page: z.string().max(300),
  role: z.string().max(20).default(""),
});
const roles: Record<string, string> = {
  director: "Giám đốc",
  manager: "Quản lý Kinh doanh",
  sale: "Kinh doanh",
  dealer: "Đại lý",
};
const maxFile = 5_000_000,
  perMinute = 30;

// Opinions about the trial go to a plain text file on this computer, readable
// in Notepad. Nothing is sent anywhere.
export class Feedback {
  private recent: number[] = [];
  constructor(
    private file: string,
    private now = () => new Date(),
  ) {}
  add(input: unknown) {
    const x = shape.safeParse(input);
    if (!x.success) return 400;
    const at = this.now(),
      { text, by, page, role } = x.data;
    this.recent = this.recent.filter((t) => t > at.getTime() - 60_000);
    if (
      this.recent.length >= perMinute ||
      (existsSync(this.file) && statSync(this.file).size > maxFile)
    )
      return 429;
    // One line each, so a sender cannot fake the header of another entry.
    const line = (s: string) => s.replace(/\p{Cc}+/gu, " ").trim(),
      when = at.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
    appendFileSync(
      this.file,
      [
        `=== ${when} | ${line(by) || "Không ghi tên"} | ${Object.hasOwn(roles, role) ? roles[role] : "Giám đốc (mặc định)"} | ${line(page)}`,
        ...text.split(/\r?\n/).map((s) => "    " + line(s)),
        "",
        "",
      ].join("\r\n"),
    );
    this.recent.push(at.getTime());
    return 200;
  }
}
