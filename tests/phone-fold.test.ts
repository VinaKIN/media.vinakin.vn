import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Fold } from "../components/crm/SalesUI";

test("nút gom bộ lọc báo trạng thái đóng và số ô đang lọc", () => {
  const props = { label: "Lọc", active: 2 } as ComponentProps<typeof Fold>;
  const html = renderToStaticMarkup(createElement(Fold, props, "ô chọn"));
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /<span class="count">2<\/span>/);
  assert.match(html, /<div class="sx-fold">ô chọn<\/div>/);
});

test("màn hình rộng không thấy nút gom và vẫn thấy các ô lọc", () => {
  const css = readFileSync("app/phone.css", "utf8");
  const wide = css.slice(0, css.indexOf("@media"));
  assert.match(wide, /\.sx-fold \{\s*display: contents;/);
  assert.match(wide, /:root \.shell \.sx-fold-toggle \{\s*display: none;/);
});
