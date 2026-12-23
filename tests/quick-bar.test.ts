import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Catalog from "../components/crm/Catalog";
import { Reason } from "../components/crm/People";
import { SalesProvider } from "../components/crm/useSales";
import { menu } from "../config/business-menu.config";
import { extensions } from "../config/group.config";
import { demoNow } from "../lib/group/demo";
import { reps } from "../lib/crm/presentation";
import { seed } from "../lib/crm/sales-seed";
import { localDay, plus } from "../lib/crm/sales-calc";
import { list } from "../lib/crm/sales-model";
import { scope } from "../lib/crm/sales-store";
import {
  awaiting,
  findAll,
  findGoods,
  reminders,
} from "../lib/crm/quick-find";

const db = seed(demoNow),
  today = localDay(demoNow);
const first = (q: string, from = db) => findAll(from, q, today)[0]?.hits[0];

test("search finds a record by code, name without accents, phone and tax number", () => {
  const nam = db["KH-104"];
  assert.equal(first("kh-104")?.id, "KH-104");
  assert.equal(first("nam son")?.id, nam.id);
  assert.equal(first("NAM SƠN")?.id, nam.id);
  assert.equal(first(nam.taxId!)?.id, nam.id);
  const phone = nam.phone!.replace(/\D/g, "");
  for (const typed of [
    phone,
    phone.slice(0, 4) + "." + phone.slice(4),
    "+84 " + phone.slice(1),
  ])
    assert.ok(
      findAll(db, typed, today, 99)
        .flatMap((g) => g.hits)
        .some((h) => h.id === nam.id),
      typed,
    );
  assert.deepEqual(findAll(db, "   ", today), []);
  assert.deepEqual(findAll(db, "khongcogiongvay", today), []);
});

test("search groups results, limits each group and keeps the full count", () => {
  const found = findAll(db, "nam son", today, 2);
  assert.ok(found.length > 1);
  assert.ok(found.every((g) => g.hits.length <= 2 && g.count >= g.hits.length));
  assert.ok(
    found.some((g) => g.kind === "order") &&
      found.some((g) => g.kind === "customer"),
  );
});

test("search never returns what the role cannot open, and never a cost", () => {
  const own = scope(db, "sale");
  const hidden = list(db, "customer").find((c) => c.rep !== reps[0])!;
  assert.equal(first(hidden.id)?.id, hidden.id);
  assert.deepEqual(findAll(own, hidden.id, today), []);
  assert.deepEqual(findAll(own, hidden.name, today), []);
  assert.deepEqual(findAll(scope(db, "dealer"), "nam", today), []);
  for (const g of findAll(own, "a", today, 999))
    for (const h of g.hits)
      assert.ok(own[h.id], h.id + " is outside the scope of Sale");
  assert.doesNotMatch(
    JSON.stringify(findAll(db, "sp", today, 999)),
    /giá vốn|giá mua|lãi gộp/i,
  );
});

test("reminders split open work into late, today and the next seven days", () => {
  const due = reminders(db, today);
  const all = [...due.late, ...due.today, ...due.soon];
  assert.ok(due.late.length && due.today.length && due.soon.length);
  assert.ok(all.every((r) => r.kind === "activity"));
  assert.ok(all.every((r) => r.status !== "Hoàn thành"));
  assert.ok(due.late.every((r) => r.date < today));
  assert.ok(due.soon.every((r) => r.date > today && r.date <= plus(today, 7)));
  assert.deepEqual(reminders(db, today, 0).soon, []);
  assert.ok(
    reminders(scope(db, "sale"), today).late.every((r) => r.rep === reps[0]),
  );
});

test("only the role whose turn it is sees a quote waiting for approval", () => {
  const quote = {
    ...list(db, "quote")[0],
    id: "BG-999",
    status: "Chờ duyệt",
    creator: "sale" as const,
    sender: "sale" as const,
    approval: ["manager" as const, "director" as const],
    approved: [],
  };
  const ids = (role: "manager" | "director" | "sale", q: object) =>
    awaiting({ q: { ...quote, ...q } }, role).length;
  assert.equal(ids("manager", {}), 1);
  assert.equal(ids("director", {}), 0);
  assert.equal(ids("sale", {}), 0);
  assert.equal(ids("director", { approved: ["manager"] }), 1);
  assert.equal(ids("manager", { creator: "manager" }), 0);
  assert.equal(ids("manager", { status: "Đã duyệt" }), 0);
});

test("closing a reminder names the task it closes", () => {
  const row = list(db, "activity").find((x) => x.customer)!;
  const props = {
    role: "director" as const,
    slug: "crm-activities" as const,
    portable: true,
    initial: {},
    children: createElement(Reason, {
      row,
      action: "finish",
      title: "Hoàn thành",
    }),
  };
  const html = renderToStaticMarkup(createElement(SalesProvider, props));
  assert.ok(html.includes(row.id + " · " + row.name));
});

test("the stock lookup lists goods on sale only", () => {
  const p = list(db, "product").find((x) => x.active)!;
  assert.ok(findGoods(db, p.id).some((x) => x.id === p.id));
  assert.deepEqual(
    findGoods({ [p.id]: { ...p, active: false } }, p.id),
    [],
  );
});

test("every sales page has the tools, and connected or partner pages have none", () => {
  const ids = [
    "vk-search",
    "vk-stock",
    "vk-reminders",
    "vk-create",
    "vk-notifications",
    "vk-help",
    "vk-settings",
    "vk-more",
    "vk-account",
  ];
  for (const portable of [false, true])
    for (const item of portable ? menu.slice(0, 2) : menu) {
      const html = renderToStaticMarkup(
        createElement(Catalog, { slug: item.slug, path: item.route, portable }),
      );
      for (const id of ids) {
        assert.equal(html.split('id="' + id + '"').length, 2, item.slug + id);
        assert.ok(html.toLowerCase().includes('popovertarget="' + id + '"'));
      }
      assert.match(html, /aria-label="Gợi ý bán hàng"/);
      assert.equal(html.split('class="panel metric"').length - 1, 4);
    }
  for (const page of [...menu, ...extensions]) {
    const live = renderToStaticMarkup(
      createElement(Catalog, { slug: page.slug, path: page.route, live: true }),
    );
    assert.doesNotMatch(live, /vk-search|vk-account|vk-stock/);
  }
  for (const page of extensions)
    assert.doesNotMatch(
      renderToStaticMarkup(
        createElement(Catalog, { slug: page.slug, path: page.route }),
      ),
      /id="vk-search"/,
    );
});
