import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { menu } from "../config/business-menu.config";
import { extensions } from "../config/group.config";
import Catalog from "../components/crm/Catalog";
import ChatApp from "../components/chat/ChatApp";
import {
  check,
  command,
  mediaHead,
  view,
  timeline,
  type Command,
} from "../lib/group/model";
import { demoView, initialDemo, applyDemo } from "../lib/group/demo";
import { GET as group } from "../app/api/group/route";
import { POST as media } from "../app/api/media/route";

test("13 original modules and a separate design view, no demo identity in authenticated views", () => {
  assert.equal(menu.length, 13);
  for (const page of extensions) {
    const html = renderToStaticMarkup(
      createElement(Catalog, { slug: page.slug, path: page.route }),
    );
    assert.match(html, /<footer>[\s\S]*Dữ liệu giả định[\s\S]*<\/footer>/);
    assert.doesNotMatch(html.replace(/<footer>[\s\S]*?<\/footer>/g, "").replace(/\sclass="[^"]*"/g, ""), /\bdemo\b|Dữ liệu giả định/i);
    assert.equal(
      html
        .split('<nav aria-label="CRM Kinh doanh">')[1]
        .split("</nav>")[0]
        .match(/<a /g)?.length,
      14,
    );
    const restricted = renderToStaticMarkup(
      createElement(Catalog, { slug: page.slug, path: page.route, live: true }),
    );
    assert.doesNotMatch(
      restricted,
      /Villa Hồ Tây|Winboss|Vai trò demo|Trình bày 5 trang/,
    );
  }
});

test("chat is a standalone inbox with no CRM chrome or business navigation", () => {
  for (const portable of [true, false]) {
    const html = renderToStaticMarkup(createElement(ChatApp, { portable }));
    assert.match(html, /class="vc-inbox"/);
    assert.match(html, /role="log"/);
    assert.match(html, /id="vc-details"/);
    assert.doesNotMatch(
      html,
      /<aside|<nav|class="shell|gh-tabs|Trình bày|CRM Kinh doanh<\/h1>|Bàn làm việc|Cổng đại lý|Kho media|Hồ sơ khách hàng/,
    );
    const sales = renderToStaticMarkup(
      createElement(Catalog, {
        slug: "crm-workspace",
        path: "/crm/workspace",
        portable,
      }),
    );
    // Q09 · Chưa lưu lựa chọn thì Chat và Kinh doanh cùng dùng nền sáng.
    for (const page of [html, sales]) {
      assert.match(page, /class="vk-theme [^"]+"/);
      assert.match(page, /aria-label="Bật giao diện tối"/);
    }
    assert.match(html, /class="vc-app vc-day /);
    const withoutLauncher = sales.replace(
      /<div id="vk-picker"[\s\S]*?<\/div>/,
      "",
    );
    assert.doesNotMatch(
      withoutLauncher,
      /VINAKIN CHAT|crm-chat|crm\/chat|chat\.html|Mở chat/,
    );
  }
  const gated = renderToStaticMarkup(createElement(ChatApp, { live: true }));
  assert.doesNotMatch(gated, /Villa Hồ Tây|Vai trò demo|Bản demo|vc-compose/);
});

test("group and media refuse requests without server identity", async () => {
  assert.equal(
    (await group(new Request("http://localhost/api/group?role=director")))
      .status,
    401,
  );
  assert.equal(
    (await media(new Request("http://localhost/api/media", { method: "POST" })))
      .status,
    401,
  );
});

test("dealer cannot read internal mentions, share on behalf of director or self approve", () => {
  const seed = initialDemo();
  const director = view.parse(demoView(seed, "director"));
  const dealer = view.parse(demoView(seed, "dealer"));
  assert.ok(JSON.stringify(director).includes("@GiamDoc"));
  assert.ok(!JSON.stringify(dealer).includes("@GiamDoc"));
  const id = seed.projects[0].id;
  const review: Command = {
    op: "append",
    project: id,
    revision: 3,
    action: { op: "review", accept: true, reason: "" },
  };
  assert.equal(check(director, review), "");
  assert.ok(check({ ...director, rights: [] }, review));
  assert.ok(check(dealer, review));
  assert.ok(check({ ...director, now: seed.projects[0].until }, review));
  assert.ok(
    check(director, {
      ...review,
      action: { op: "review", accept: false, reason: "" },
    }),
  );
  const sharing: Command = {
    ...review,
    action: {
      op: "message",
      internal: false,
      text: "Tài liệu",
      asset: seed.media[0].id,
    },
  };
  assert.equal(check(director, sharing), "");
  assert.ok(check(dealer, sharing));
  assert.ok(
    check(director, {
      ...sharing,
      action: {
        op: "message",
        internal: true,
        text: "Tài liệu",
        asset: seed.media[5].id,
      },
    }),
  );
});

test("new drawing blocks stale review and requoting requires a fresh sample", () => {
  const s = initialDemo(),
    p = s.projects[0];
  const file = mediaHead(s.media, { kind: "Bản vẽ", brand: p.brand });
  assert.ok(file);
  const change: Command = {
    op: "publish",
    kind: file.kind,
    brand: file.brand,
    previous: file.version,
    objectId: randomUUID(),
  };
  assert.equal(check(demoView(s, "director"), change), "");
  assert.equal(
    command.safeParse({ ...change, cost: "SENTINEL" }).success,
    false,
  );
  const next = applyDemo(s, "director", change, randomUUID());
  assert.ok(timeline(next, p).obsolete);
  assert.ok(
    check(demoView(next, "director"), {
      op: "append",
      project: p.id,
      revision: 3,
      action: { op: "review", accept: true, reason: "" },
    }),
  );
  const sample: Command = {
    op: "append",
    project: p.id,
    revision: 3,
    action: {
      op: "sample",
      drawing: change.objectId,
      finish: "Graphite",
      light: "4000K",
    },
  };
  assert.equal(check(demoView(next, "sale"), sample), "");
  const submitted = applyDemo(next, "sale", sample, randomUUID());
  assert.equal(timeline(submitted, p).phase, 2);
  assert.equal(timeline(submitted, p).obsolete, false);
  assert.equal(s.media.length, 20);
});
