import { accounts, key, group, type Choice } from "./preview-identity";

// Only the four-level sandbox reads this flag. Any ordinary choice clears it.
export function rememberOperator(
  storage: Pick<Storage, "getItem" | "setItem">,
) {
  storage.setItem(
    key,
    JSON.stringify({
      actor: "admin",
      id: accounts.admin[0],
      crm: storage.getItem(group),
      operating: true,
    }),
  );
}
export function operatorSelected(
  storage: Pick<Storage, "getItem">,
  verified: Choice | null,
) {
  return (
    verified?.actor === "admin" &&
    verified.id === accounts.admin[0] &&
    JSON.parse(storage.getItem(key) ?? "null")?.operating === true
  );
}
