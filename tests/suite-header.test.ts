import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useTheme } from "../components/crm/Appearance";
import { SuiteBrand, HeaderTools } from "../components/crm/SuiteHeader";
import { themeName } from "../components/crm/theme";

test("Q09 · sáng mặc định, chỉ dùng tối khi được chọn", () => {
  function Probe() {
    return createElement("span", null, useTheme()[0] ? "sáng" : "tối");
  }
  assert.equal(renderToStaticMarkup(createElement(Probe)), "<span>sáng</span>");
  for (const value of [null, "", "light", "other"]) assert.equal(themeName(value), "light");
  assert.equal(themeName("dark"), "dark");
});

test("Bảy ứng dụng · menu chín ô đứng trước logo và tên trang", () => {
  const html = renderToStaticMarkup(createElement(SuiteBrand, null, "Chấm công"));
  const items = ["vk-switch", "vn-logo", "VinaKIN", "Chấm công"].map((x) => html.indexOf(x));
  assert.ok(items[0] >= 0 && items.every((n, i) => !i || n > items[i - 1]));
  assert.equal(html.match(/popoverTarget="vk-picker"/gi)?.length, 1);
});

test("Thanh công cụ · đúng thứ tự, không tự thêm hành động thiếu quyền", () => {
  const html = renderToStaticMarkup(
    createElement(HeaderTools, {
      light: true,
      toggle: () => {},
      search: { label: "Tìm hồ sơ", run: () => {} },
      bell: createElement("button", null, "Chuông"),
      account: createElement("button", null, "Tài khoản"),
    }),
  );
  assert.match(html, /Tìm hồ sơ.*Bật giao diện tối.*Chuông.*Chức năng khác.*Tài khoản/s);
  assert.doesNotMatch(html, /Thiết lập|Thêm nhanh|Trình bày/);
});
