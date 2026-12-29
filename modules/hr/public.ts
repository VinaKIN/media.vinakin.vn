// Chỉ khai báo ở đây những gì phân hệ khác được dùng.
import { sample } from "./logic/sample";
import { z } from "zod";

// Chỉ trả mã đã xác minh, không đưa sổ công ra khỏi ứng dụng.
export function linkedPeople(): Set<string> {
  const raw = localStorage.getItem("vk.hr.preview.1");
  if (!raw) return new Set();
  const { staffLinks } = z.object({
    staffLinks: z.array(z.object({ employee: z.string(), code: z.string() })).default([]),
  }).parse(JSON.parse(raw));
  return new Set(new Map(staffLinks.map(x=>[x.employee,x.code])).values());
}

// Dùng cùng bộ mã mẫu. Không đọc hoặc ghi kho Chấm công của người dùng.
export function exampleStaff(day: string) {
  return sample(day).employees.map(({ id, name, org, title, joined, shift }) => ({
    id, name, org, title, joined, shift,
  }));
}
