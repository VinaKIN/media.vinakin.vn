export { categories, brands, type Lead } from "../imports/logic";
import type { Lead } from "../imports/logic";
export function preview(text: string, l?: Lead) {
  return text.replace(/\{\{(ten|thuong_hieu|san_pham)\}\}/g, (_, k: string) =>
    k === "ten"
      ? l?.name || "Quý khách"
      : k === "thuong_hieu"
        ? l?.brand || "VinaKIN"
        : l?.interest || "sản phẩm",
  );
}
