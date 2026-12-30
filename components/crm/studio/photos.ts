export function photo(portable: boolean, name: string) {
  return (
    (portable ? "assets/crm/atelier/" : "/assets/crm/atelier/") + name + ".webp"
  );
}
export const gallery = [
  "p-3ray",
  "p-amsan",
  "p-goc90",
  "p-horizon",
  "p-panorama",
  "p-quaylat",
  "p-quayluoi",
  "p-s65",
  "p-taynam",
  "p-tayvang",
  "p-truotluoi",
  "p-truotnang",
];
export function illustration(label: string) {
  const map: [RegExp, string][] = [
    [/tay|khóa|khoá/i, "p-taynam"],
    [/ray/i, "p-3ray"],
    [/kính|vách/i, "c-vachkinh"],
    [/panorama/i, "p-panorama"],
    [/cửa trượt/i, "p-truotnang"],
    [/lưới/i, "p-truotluoi"],
    [/góc/i, "p-goc90"],
    [/bản lề/i, "c-khungcua"],
  ];
  return map.find(([r]) => r.test(label))?.[1] ?? "c-kemau";
}
