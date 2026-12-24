import { reps } from "../crm/presentation";
import type { Position } from "./model";

// Fictional staff list of the trial. People with a `role` can be picked as
// "me"; the others can be added to groups but have no screen of their own.
export type Person = {
  id: string;
  name: string;
  team: string;
  role?: Position;
  outside?: true;
};
export const people: readonly Person[] = [
  { id: "gd", name: "Lê Quang Minh", team: "Ban giám đốc", role: "director" },
  {
    id: "ql-1",
    name: "Trần Minh Đức",
    team: "Quản lý kinh doanh",
    role: "manager",
  },
  {
    id: "ql-2",
    name: "Phạm Thu Hà",
    team: "Quản lý kinh doanh",
    role: "manager",
  },
  ...reps.map((name, i): Person => ({
    id: "sale-" + (i + 1),
    name,
    team: "Kinh doanh",
    role: "sale",
  })),
  { id: "tk-1", name: "Vũ Hải Nam", team: "Thiết kế" },
  { id: "tk-2", name: "Đỗ Ngọc Lan", team: "Thiết kế" },
  { id: "kho-1", name: "Bùi Văn Thắng", team: "Kho vận" },
  { id: "kho-2", name: "Ngô Thành Long", team: "Kho vận" },
  { id: "kt-1", name: "Hồ Thanh Vân", team: "Kế toán" },
  { id: "mkt-1", name: "Dương Mỹ Linh", team: "Marketing" },
  {
    id: "dl-1",
    name: "Đại lý An Phát",
    team: "Đại lý",
    role: "dealer",
    outside: true,
  },
  {
    id: "dl-2",
    name: "Đại lý Tân Tiến",
    team: "Đại lý",
    role: "dealer",
    outside: true,
  },
];
export const person = (id: string) => people.find((p) => p.id === id);
export const staff = (id: string) => {
  const p = person(id);
  return !!p && !p.outside;
};
export const personas = (role: Position) =>
  people.filter((p) => p.role === role);
export const meOf = (role: Position, saved?: string | null) =>
  personas(role).find((p) => p.id === saved) ?? personas(role)[0];
