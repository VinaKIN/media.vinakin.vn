// Cảnh báo công trình có thể trùng. Kết quả không mang tên, giá hay hồ sơ của bên kia.
import { normalizePhone } from "./contract";

export type Site = {
  id: string;
  name: string;
  province: string;
  address?: string;
  ownerPhone?: string;
};
export type Reason = "address" | "name" | "owner_phone";

export const fold = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function similar(a: string, b: string) {
  const x = new Set(fold(a).split(" ").filter(Boolean));
  const y = new Set(fold(b).split(" ").filter(Boolean));
  const shared = [...x].filter((w) => y.has(w)).length;
  const union = x.size + y.size - shared;
  return union > 0 && shared / union >= 0.7;
}

export function duplicateSites(site: Site, others: readonly Site[]) {
  return others.flatMap((o) => {
    if (o.id === site.id) return [];
    const reasons: Reason[] = [];
    if (site.address && o.address && fold(site.address) === fold(o.address)) reasons.push("address");
    if (fold(site.province) === fold(o.province) && similar(site.name, o.name)) reasons.push("name");
    if (
      site.ownerPhone &&
      o.ownerPhone &&
      normalizePhone(site.ownerPhone) === normalizePhone(o.ownerPhone)
    )
      reasons.push("owner_phone");
    return reasons.length ? [{ id: o.id, reasons }] : [];
  });
}
