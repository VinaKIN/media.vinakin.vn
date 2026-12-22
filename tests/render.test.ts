import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BusinessMenuIcon, MenuLink } from "../components/crm/BusinessMenuIcon";
import Catalog from "../components/crm/Catalog";
import { GET, POST } from "../app/api/records/route";
import { menu } from "../config/business-menu.config";
test("public preview has no operational controls and direct unauthenticated calls fail", async () => {
  const html = renderToStaticMarkup(
    createElement(Catalog, { slug: "crm-quotes", path: "/crm/quotes" }),
  );
  assert.doesNotMatch(html, /<button[^>]*>[^<]*(Duyệt|Xuất|Xóa|Thêm mới)/);
  assert.equal(
    (await GET(new Request("http://localhost/api/records?export=1"))).status,
    401,
  );
  assert.equal(
    (
      await POST(
        new Request("http://localhost/api/records", { method: "POST" }),
      )
    ).status,
    401,
  );
});
test("collapsed accessible navigation and icon fallback", () => {
  const html = menu
    .map((item) =>
      renderToStaticMarkup(
        createElement(MenuLink, {
          item,
          path: "/crm/products/123",
          collapsed: true,
        }),
      ),
    )
    .join("");
  assert.equal(html.match(/aria-current="page"/g)?.length, 1);
  assert.equal(html.match(/aria-label=/g)?.length, 13);
  assert.equal(html.match(/role="tooltip"/g)?.length, 13);
  const svg = renderToStaticMarkup(
    createElement(BusinessMenuIcon, { name: "<script>bad</script>" }),
  );
  assert.ok(svg.includes("<svg") && !svg.includes("script"));
});
