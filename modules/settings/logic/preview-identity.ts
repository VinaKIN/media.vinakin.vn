// Public simulation only. A session selection is never a server credential.
import type { Actor } from "./control";

export const accounts = {
  director: ["GD", "director"],
  manager: ["QL", "manager"],
  sale: ["NV01", "sale"],
  finance: ["KT", "finance"],
  warehouse: ["KH", "stock"],
  admin: ["AD", "admin"],
  hr: ["NS", "hr"],
  purchasing: ["MH", "buy"],
  technical: ["KTN", "tech"],
  marketing: ["MK", "marketing"],
} as const satisfies Record<Actor, readonly [string, string]>;

export const key = "vk.settings.preview.person.v1";
export const group = "vk.group.position";
export type Choice = { actor: Actor; id: string };
export function fromAccount(id: string, base: string): Choice {
  const actor = (Object.keys(accounts) as Actor[]).find(
    (a) => accounts[a][1] === base,
  );
  if (!actor || !id) throw Error("Tài khoản chưa có vai trò tương ứng.");
  return { actor, id };
}

// The operations preview offers a deputy role without a system account.
// Keep it scoped to that preview and never restore the previous director.
export function previewChoice(
  storage: Pick<Storage, "getItem">,
): Choice | { actor: "deputy" } | null {
  const raw = storage.getItem(key);
  const crm = storage.getItem(group);
  if (crm === "dealer") throw Error("Đại lý không có quyền vào Thiết lập.");
  if (raw) {
    const val = JSON.parse(raw);
    if (val?.actor === "deputy" && val.scope === "operations" && val.crm === crm)
      return { actor: "deputy" };
    if (
      !val ||
      !Object.hasOwn(accounts, val.actor) ||
      typeof val.id !== "string" ||
      !val.id
    )
      throw Error("Lựa chọn vai trò không hợp lệ.");
    if (val.crm === crm) return { actor: val.actor, id: val.id };
  }
  if (!crm) return null;
  if (crm !== "sale" && crm !== "manager" && crm !== "director")
    throw Error("Vai trò chưa được xác định.");
  return { actor: crm, id: accounts[crm][0] };
}

export function chosen(storage: Pick<Storage, "getItem">): Choice | null {
  const choice = previewChoice(storage);
  if (choice?.actor === "deputy")
    throw Error("Vai trò này chỉ dùng trong Vận hành.");
  return choice;
}

export function rememberDeputy(storage: Pick<Storage, "getItem" | "setItem">) {
  const crm = storage.getItem(group);
  if (crm === "dealer") throw Error("Đại lý không có quyền vào Thiết lập.");
  storage.setItem(key, JSON.stringify({ actor: "deputy", scope: "operations", crm }));
}

export function remember(
  storage: Pick<Storage, "getItem" | "setItem">,
  actor: Actor,
  id: string = accounts[actor][0],
  automatic = false,
) {
  storage.setItem(
    key,
    JSON.stringify({ actor, id, crm: storage.getItem(group), ...(automatic ? { automatic } : {}) }),
  );
}

type Person = {
  id: string;
  locked: boolean;
  first?: { verified: boolean | number };
};
export function verifyChoice(
  choice: Choice,
  person: Person | undefined,
  base?: string,
) {
  if (
    !person ||
    person.id !== choice.id ||
    person.locked ||
    (person.first && !person.first.verified) ||
    accounts[choice.actor][1] !== base
  )
    throw Error(
      "Tài khoản chưa ghép, chưa kích hoạt, đã khóa hoặc đã đổi quyền. Vui lòng chọn lại vai trò.",
    );
  return person.id;
}

export function canConnect(
  actor: Actor,
): actor is "director" | "admin" | "finance" | "marketing" {
  return (
    actor === "director" ||
    actor === "admin" ||
    actor === "finance" ||
    actor === "marketing"
  );
}
