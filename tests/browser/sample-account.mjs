// Tạo phiên mẫu trước khi tải lại trang tĩnh. Không phụ thuộc vào bộ chọn vai trò.
export function sampleAccount(who) {
  if (location.protocol !== "file:") throw Error("Chỉ kiểm thử tệp trên máy");
  const ids = { director: "GD", sale: "NV01", finance: "KT", warehouse: "KH", admin: "AD" };
  const actor = who === "operator" ? "admin" : who;
  const crm = sessionStorage.getItem("vk.group.position");
  if (actor !== "deputy" && !Object.hasOwn(ids, actor)) throw Error("Thiếu tài khoản mẫu");
  const account = actor === "deputy"
    ? { actor, scope: "operations", crm }
    : { actor, id: ids[actor], crm, operating: who === "operator" };
  sessionStorage.setItem("vk.settings.preview.person.v1", JSON.stringify(account));
}
