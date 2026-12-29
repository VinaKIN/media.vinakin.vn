import { z } from "zod";
import { apps, quickOrder } from "../config";
import { accounts, normalize } from "./inbox";

function ordered<T extends string>(keys: readonly T[], complete = true) {
  return z
    .array(z.enum(keys))
    .refine(
      (v) =>
        new Set(v).size === v.length && (!complete || v.length === keys.length),
    );
}
const name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^<>\p{Cc}]+$/u);
const unique = (list: string[]) =>
  new Set(list.map(normalize)).size === list.length;
export const colors = [
  "#df4360",
  "#d18408",
  "#078965",
  "#3a72d3",
  "#8856c7",
] as const;
export const preferences = z.object({
  order: ordered(quickOrder),
  pins: ordered(quickOrder, false),
  accounts: ordered(accounts.map((a) => a.id)),
  dock: ordered(apps.map((a) => a.id)),
  visible: ordered(
    apps.map((a) => a.id),
    false,
  ),
  folders: z.array(name).refine(unique),
  labels: z
    .array(z.object({ name, color: z.enum(colors) }))
    .refine((rows) => unique(rows.map((r) => r.name))),
  compact: z.boolean(),
  folded: z.boolean(),
  dark: z.boolean(),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  order: [...quickOrder],
  pins: ["unified", "inbox"],
  accounts: accounts.map((a) => a.id),
  dock: apps.map((a) => a.id),
  visible: ["home", "chat", "sales", "marketing", "work", "people"],
  folders: ["Công trình", "Đối tác"],
  labels: [
    { name: "Phê duyệt", color: colors[0] },
    { name: "Báo giá", color: colors[1] },
    { name: "Nội bộ", color: colors[2] },
  ],
  compact: false,
  folded: false,
  dark: false,
};
export function readSettings(value: string | null): Preferences {
  return value === null ? defaults : preferences.parse(JSON.parse(value));
}
export function move<T>(items: T[], from: number, to: number) {
  if (
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length ||
    from === to
  )
    return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
export function toggle<T>(items: T[], item: T) {
  return items.includes(item)
    ? items.filter((i) => i !== item)
    : [...items, item];
}
