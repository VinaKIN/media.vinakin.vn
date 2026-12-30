import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { menu } from "../config/business-menu.config";
import { extensions } from "../config/group.config";
import {
  orders,
  team,
  sales,
  late,
  received,
  balance,
  target,
  gap,
  total,
  closing,
  trend,
  previous,
  growth,
  tables,
  quotes,
  receivables,
} from "../lib/crm/presentation";
import Catalog from "../components/crm/Catalog";
import { LauncherMenu, LauncherButton } from "../components/crm/Launcher";
test("Q123 · Menu bốn ứng dụng gồm Nhân sự trên web và bản tĩnh", () => {
  for (const portable of [false, true]) {
    for (const active of ["marketing", "sales", "chat", "hr"]) {
      const html = renderToStaticMarkup(
        createElement(LauncherMenu, {
          portable,
          marketing: active === "marketing",
          marketingV10: active === "marketing" && portable,
          chat: active === "chat",
          hr: active === "hr",
        }),
      );
      assert.deepEqual(
        [...html.matchAll(/<strong>([^<]+)<\/strong>/g)].map((m) => m[1]),
        ["CRM Marketing", "CRM Kinh doanh", "VINAKIN CHAT", "Nhân sự"],
      );
      assert.doesNotMatch(html, /crm-dealer|crm-media|Cổng đại lý|Kho media/);
      assert.doesNotMatch(html, /vk-legacy-marketing|vk-suite-links|Marketing cũ/);
      assert.equal(html.match(/aria-current="true"/g)?.length, 1);
      if (active === "hr") {
        assert.match(
          html,
          /<button[^>]*aria-current="true".*?<strong>Nhân sự<\/strong>.*?<\/button>/,
        );
      } else {
        assert.ok(html.includes(portable ? 'href="hr.html"' : 'href="/hr"'));
      }
      if (active === "chat") {
        assert.ok(
          html.includes(
            portable ? 'href="business.html"' : 'href="/crm/workspace"',
          ),
        );
        assert.match(
          html,
          /<button[^>]*aria-current="true".*?<strong>VINAKIN CHAT<\/strong>.*?<\/button>/,
        );
      } else {
        assert.ok(
          html.includes(portable ? 'href="chat.html"' : 'href="/crm/chat"'),
        );
      }
    }
  }
});
test("demo figures reconcile from orders through reports", () => {
  assert.equal(sales, 4860);
  assert.equal(received, 3720);
  assert.equal(late, 320);
  assert.equal(sales, received + balance);
  assert.equal(total(team), sales);
  assert.equal(
    team.reduce((n, r) => n + r.goal, 0),
    target,
  );
  assert.equal(
    team.reduce((n, r) => n + r.paid, 0),
    received,
  );
  assert.equal(gap, target - sales);
  assert.equal(total(closing), 1800);
  assert.equal(quotes.length, 5);
  assert.equal(trend.at(-1)?.amount, sales);
  assert.equal(previous.at(-1), 4050);
  assert.equal(growth, "20%");
  assert.equal(
    orders.filter((o) => o.dueAmount).length,
    receivables.rows.length,
  );
  for (const order of orders)
    assert.equal(
      order.qty * Number(order.product.price.split(" ")[0].replace(",", ".")),
      order.amount,
    );
});
test("both entry points have the same switch and all 13 routes have a nonempty demo", () => {
  const marketing = readFileSync("index.html", "utf8");
  const button = renderToStaticMarkup(createElement(LauncherButton));
  assert.equal(marketing.split(button).length, 3);
  assert.ok(
    marketing.includes(
      renderToStaticMarkup(
        createElement(LauncherMenu, { marketing: true, portable: true }),
      ),
    ),
  );
  for (const item of menu) {
    const html = renderToStaticMarkup(
      createElement(Catalog, { slug: item.slug, path: item.route }),
    );
    assert.match(html, /<footer>[\s\S]*Dữ liệu giả định[\s\S]*<\/footer>/);
    assert.doesNotMatch(
      html
        .replace(/<footer>[\s\S]*?<\/footer>/g, "")
        .replace(/\sclass="[^"]*"/g, ""),
      /\bdemo\b|Dữ liệu giả định/i,
    );
    assert.ok(html.includes('href="/marketing-v10.html"') && html.includes(button));
    assert.ok(!html.includes('href="/index.html"'));
    assert.ok(!html.includes("Chưa kết nối dữ liệu"));
    if (item.slug === "crm-workspace")
      assert.ok(html.includes("4,86 tỷ") && html.includes("320 triệu"));
    else if (item.slug === "crm-all") assert.match(html, /34 thẻ chức năng/);
    else
      assert.ok(
        tables[item.slug]?.rows.length && html.includes("<table>"),
        item.slug,
      );
  }
});

test("Q09 · các trang Kinh doanh mặc định sáng và cho phép chuyển sang tối trên web và khi mở tệp", () => {
  for (const portable of [false, true]) {
    for (const item of [...menu, ...extensions]) {
      const html = renderToStaticMarkup(
        createElement(Catalog, { slug: item.slug, path: item.route, portable }),
      );
      assert.match(html, /class="shell light\b/, item.slug);
      assert.match(html, /aria-label="Bật giao diện tối"/, item.slug);
      if (menu.some((m) => m.slug === item.slug)) {
        assert.match(html, /class="hero"/, item.slug);
        assert.match(html, /class="mascot"/, item.slug);
        assert.equal(
          html.split('class="panel metric"').length - 1,
          4,
          item.slug,
        );
      }
    }
  }
});

test("the sales directory uses four workspace cards and opens tag details in both entry points", () => {
  for (const portable of [false, true]) {
    const html = renderToStaticMarkup(
      createElement(Catalog, {
        slug: "crm-all",
        path: "/crm/all",
        selected: "action-create",
        portable,
      }),
    );
    const route = portable ? "#crm-all" : "/crm/all";
    assert.equal(html.split('class="panel metric"').length - 1, 4);
    assert.deepEqual(
      Array.from(html.matchAll(/<strong>(\d+)<\/strong>/g), (m) => m[1]),
      ["34", "13", "9", "12"],
    );
    assert.equal(html.split('href="' + route + "?tag=").length - 1, 34);
    assert.match(html, /<code>action-create<\/code>/);
    assert.ok(
      html.includes('aria-label="Đóng chi tiết thẻ" href="' + route + '"'),
    );
  }
});
