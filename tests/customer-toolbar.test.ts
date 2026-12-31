import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Catalog from "../components/crm/Catalog";

const show = (view: string, extra: Record<string, string> = {}) =>
  renderToStaticMarkup(
    createElement(Catalog, {
      slug: "crm-customers",
      path: "/crm/customers",
      view,
      query: { view, full: "1", ...extra },
      portable: true,
    }),
  );

test("Hồ sơ khách hàng có nhóm thao tác, menu và tab Marketing riêng", () => {
  const html = show("KH-108");
  const header = html.slice(
    html.indexOf('class="sx sx-record"'),
    html.indexOf('class="sx-record-cols"'),
  );
  for (const name of [
    "Thống kê nhanh",
    "Sửa",
    "Xem giao dịch",
    "Bàn giao công việc",
    "Gửi phê duyệt",
    "Kiểm tra trùng và gộp",
    "Xóa vị trí",
    "Chia sẻ qua VINAKIN CHAT",
    "Tùy chỉnh tóm tắt",
    "Nhật ký",
    "Nhân bản",
    "Chia sẻ",
    "Xóa",
    "Quay lại giao diện cũ",
  ])
    assert.ok(header.includes(name), name);
  assert.ok(!header.includes("Sinh đơn hàng"));
  assert.ok(html.includes(">Marketing"));
  assert.ok(
    show("KH-108", { section: "Marketing" }).includes("Nguồn và chiến dịch"),
  );
});

test("Hồ sơ không tồn tại không mở các lệnh của khách khác", () => {
  const html = show("KH-sai");
  assert.equal(html.includes("Chia sẻ qua VINAKIN CHAT"), false);
  assert.equal(html.includes("Tùy chỉnh tóm tắt"), false);
});
