import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Catalog from "../components/crm/Catalog";
import { menu } from "../config/business-menu.config";
import { tags } from "../config/crm-tags.config";
import {
  allowedColumn,
  columnFor,
  eligibleField,
  readValue,
} from "../shared/data/logic/form-file";
import { photoKey, acceptImage } from "../shared/ui/project-photo";
const screen = (
  slug: "crm-customers" | "crm-workspace",
  query: Record<string, string>,
) =>
  renderToStaticMarkup(
    createElement(Catalog, {
      slug,
      path: "/crm/" + slug.slice(4),
      query,
      portable: true,
      view: query.view,
    }),
  );
test("Dashboard giữ nền, số liệu và không còn hai hàng công cụ phụ", () => {
  const html = screen("crm-workspace", {});
  assert.match(html, /Dashboard/);
  assert.doesNotMatch(html, /Tùy chỉnh Dashboard|Thử giao diện Luxury|Dùng giao diện gốc/);
  assert.ok(!html.includes('class="at at-ribbon"'));
  assert.ok(html.includes("4,86 tỷ"));
});
test("CRM bỏ thanh phụ khỏi phân hệ và thẻ, giữ lối vào nội dung", () => {
  for (const item of menu) {
    for (const portable of [false, true]) {
      const html = renderToStaticMarkup(
        createElement(Catalog, { slug: item.slug, path: item.route, portable }),
      );
      assert.doesNotMatch(
        html,
        /vx-toolbar|sx-role|vx-open|Tiện ích kinh doanh|Tùy chỉnh Dashboard|Thử giao diện Luxury/,
        item.slug,
      );
      assert.match(html, /id="vk-more"/);
    }
  }
  for (const tag of tags) {
    const html = renderToStaticMarkup(
      createElement(Catalog, { slug: "crm-all", path: "/crm/all", portable: true, selected: tag.slug }),
    );
    assert.doesNotMatch(html, /vx-toolbar|sx-role|vx-open|Tiện ích kinh doanh/, tag.slug);
    assert.ok(html.includes('data-tag="' + tag.slug + '"'), tag.slug);
  }
  const task = screen("crm-workspace", { desk: "tasks" });
  assert.match(task, /Việc của tôi/);
  assert.match(task, /Quay lại/);
});
test("Menu đủ thao tác từ hồ sơ toàn trang và hồ sơ bên cạnh", () => {
  for (const extra of ["", "1"]) {
    const html = screen("crm-customers", { view: "KH-108", full: extra });
    for (const s of [
      "Thao tác khác",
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
    ])
      assert.ok(html.includes(s), s);
  }
});
test("Ghép cột không dấu và không đoán cột trùng", () => {
  assert.equal(
    columnFor("Tên khách hàng / doanh nghiệp", ["Tên khách hàng"]),
    0,
  );
  assert.equal(columnFor("Số điện thoại *", ["Tên", "SDT"]), 1);
  assert.equal(columnFor("Họ và tên", ["ho ten", "Nguồn"]), 0);
  assert.equal(columnFor("Số nhà và đường", ["Địa chỉ"]), 0);
  assert.equal(columnFor("Điện thoại", ["Điện thoại", "SĐT"]), -1);
  assert.equal(columnFor("Địa chỉ", ["Email"]), -1);
});
test("Không nhập nhầm thông tin bảo mật, điều hành, lương, trạng thái duyệt hoặc trường tìm kiếm", () => {
  for (const label of [
    "Hạn mức nợ (đ)",
    "Ngày thanh toán",
    "Mật khẩu",
    "Lương tháng",
    "Mã OTP",
    "Khóa API",
    "Vai trò",
    "Giá vốn",
    "Số tiền",
    "Tìm kiếm",
    "Trạng thái duyệt",
    "Tài khoản ngân hàng",
    "Token",
    "Phụ trách",
  ])
    assert.equal(eligibleField(label), false, label);
  assert.equal(eligibleField("Tên khách hàng"), true);
});
test("Cột nhạy cảm không xuất hiện trong bộ ghép thủ công", () => {
  for (const label of [
    "Hạn mức nợ (đ)",
    "Giá vốn",
    "Salary",
    "Mật khẩu",
    "Vai trò",
    "API token",
  ])
    assert.equal(allowedColumn(label), false);
  assert.equal(allowedColumn("Họ tên tư vấn viên"), true);
});
test("Kiểm tra ngày, số điện thoại và từ chối công thức", () => {
  assert.equal(readValue("31/01/2027", "date"), "2027-01-31");
  assert.equal(readValue("29/02/2026", "date"), null);
  assert.equal(readValue("000123", "text"), "000123");
  assert.equal(readValue("+84 900000995", "tel"), "+84 900000995");
  assert.equal(readValue("=1+1", "text"), null);
  assert.equal(readValue("a.gmail", "email"), null);
});
test("Kho ảnh tách hồ sơ và người dùng, chỉ nhận định dạng ảnh tĩnh", () => {
  assert.notEqual(
    photoKey(["sale", "A", "KH-108"]),
    photoKey(["sale", "B", "KH-108"]),
  );
  assert.notEqual(photoKey(["a:b", "c"]), photoKey(["a", "b:c"]));
  assert.equal(acceptImage({ type: "image/svg+xml", size: 120 }), false);
  assert.equal(acceptImage({ type: "image/jpeg", size: 1024 }), true);
  assert.equal(
    acceptImage({ type: "image/png", size: 12 * 1024 * 1024 }),
    false,
  );
});
