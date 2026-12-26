// Chỉ khai báo ở đây những gì phân hệ khác được dùng.
import { sample } from "./logic/sample";

// Dùng cùng bộ mã mẫu. Không đọc hoặc ghi kho Chấm công của người dùng.
export function exampleStaff(day: string) {
  return sample(day).employees.map(({ id, name, org, title, joined, shift }) => ({
    id, name, org, title, joined, shift,
  }));
}
