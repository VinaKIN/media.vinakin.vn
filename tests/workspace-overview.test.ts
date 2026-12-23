import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { demoNow } from "../lib/group/demo";
import { seed } from "../lib/crm/sales-seed";
import { salesBrands } from "../lib/crm/sales-model";
import { scope } from "../lib/crm/sales-store";
import { localDay, sum } from "../lib/crm/sales-calc";
import { figures } from "../lib/crm/workspace";
import {
  calendarSeries,
  cardOverview,
  percent,
} from "../lib/crm/workspace-overview";
import { Aging, Revenue } from "../components/crm/charts/Overview";
import Catalog from "../components/crm/Catalog";

test("Web and offline use the four overview charts and one customer-list create action", () => {
  for (const portable of [false, true]) {
    const render = (slug: "crm-workspace" | "crm-customers") =>
      renderToStaticMarkup(
        createElement(Catalog, {
          slug,
          portable,
          path: "/crm/" + slug.slice(4),
        }),
      );
    const workspace = render("crm-workspace");
    assert.equal(
      (workspace.match(/class="panel vz-card ws-chart /g) ?? []).length,
      4,
    );
    assert.match(workspace, /class="ws-ring"/);
    assert.match(workspace, /aria-label="Đơn vị thời gian"/);
    const hero = (html: string) => {
      const match = html.match(/<section class="hero">[\s\S]*?<\/section>/);
      assert.ok(match);
      return match[0];
    };
    assert.match(hero(workspace), /Điều hành kinh doanh/);
    assert.doesNotMatch(hero(workspace), /Thêm khách hàng|customers\?view=new/);
    const shortcuts = Array.from(
      hero(workspace).matchAll(
        /<button [^>]*aria-haspopup="dialog"[^>]*>([^<]+)/g,
      ),
      (match) => match[1].trim(),
    );
    assert.deepEqual(shortcuts, [
      all.panels["cho-duyet"].slices[0].entries.length + " chờ duyệt",
      all.panels["viec-xu-ly"].slices[0].entries.length + " việc cần xử lý",
    ]);
    const customers = render("crm-customers");
    assert.match(hero(customers), /Khách hàng/);
    assert.doesNotMatch(hero(customers), /Thêm khách hàng/);
    assert.equal((customers.match(/Thêm khách hàng/g) ?? []).length, 1);
    assert.match(customers, /Dán từ Excel/);
  }
});

const db = seed(demoNow),
  today = localDay(demoNow);
const all = figures(db, "director", today, {});
const M = 1e6;

test("The four cards and their breakdowns distinguish monthly and total debt", () => {
  const cards = cardOverview(all);
  assert.equal(cards["doanh-so"].progress, 0.81);
  assert.equal(cards["don-hang"].progress, 5 / 8);
  assert.deepEqual(
    cards["don-hang"].rows.map((r) => r[1]),
    [5, 2, 1],
  );
  assert.equal(cards["da-thu"].info, "76,5% doanh số");
  assert.deepEqual(
    cards["con-phai-thu"].rows.map((r) => r[1]),
    [320 * M, 820 * M],
  );
  const aging = all.panels["tuoi-no"].slices;
  const total = sum(aging, (s) => sum(s.entries, (e) => e.amount));
  assert.equal(total, 1800 * M);
  assert.equal(
    percent(total - sum(aging[0].entries, (e) => e.amount), total),
    "54,4%",
  );
});

test("Each quarter, its drill-down and the selected date filter agree per role and brand", () => {
  for (const role of ["director", "manager", "sale"] as const) {
    const visible = scope(db, role);
    for (const brand of ["", ...salesBrands]) {
      const f = figures(visible, role, today, { brand });
      const months = calendarSeries(f, false);
      for (const [i, q] of calendarSeries(f, true).entries()) {
        const rows = months.slice(3 * i, 3 * i + 3);
        const slice = f.panels.quy.slices[i];
        assert.equal(
          sum(rows, (m) => m.value),
          q.value,
        );
        assert.equal(q.count, new Set(slice.entries.map((e) => e.id)).size);
        assert.equal(
          q.target,
          brand ? undefined : sum(rows, (m) => m.target ?? 0),
        );
        const filtered = figures(visible, role, today, {
          brand,
          period: "Tùy chọn",
          ...slice.range,
        });
        assert.deepEqual(
          slice.entries,
          filtered.panels["doanh-so"].slices[0].entries,
        );
        const cards = cardOverview(filtered);
        assert.equal(
          sum(cards["con-phai-thu"].rows, (r) => r[1]),
          sum(
            filtered.panels["con-phai-thu"].slices[0].entries,
            (e) => e.amount,
          ),
        );
        if (brand) assert.equal(cards["doanh-so"].progress, undefined);
      }
    }
  }
});

test("The current quarter is capped at today. Future points are distinct from zero", () => {
  assert.deepEqual(calendarSeries(all, true).at(-1), {
    key: "4",
    label: "Quý 4",
    value: 16000 * M,
    count: 42,
    target: 17100 * M,
    selected: true,
    missing: false,
  });
  const march = figures(db, "director", "2026-03-12", {});
  assert.deepEqual(march.panels.thang.slices[1].range, {
    start: "2026-02-01",
    end: "2026-02-28",
  });
  assert.deepEqual(march.panels.quy.slices[0].range, {
    start: "2026-01-01",
    end: "2026-03-12",
  });
  assert.equal(calendarSeries(march, true).filter((q) => q.missing).length, 3);
  const html = renderToStaticMarkup(
    createElement(Revenue, { f: march, open: () => {} }),
  );
  assert.equal((html.match(/disabled=""/g) ?? []).length, 9);
  assert.ok(!html.includes("NaN"));
});

test("A return in another month adjusts revenue and does not count as a second order", () => {
  const data = structuredClone(db);
  const order = all.orders.find(
    (o) => o.recorded?.startsWith("2026-10") && !o.returns?.length,
  );
  assert.ok(order);
  data[order.id].returns = [
    {
      id: "test-return",
      date: "2026-11-10",
      amount: M,
      booked: true,
      items: [{ index: 0, value: M }],
    },
  ];
  const f = figures(data, "director", today, {});
  const q = calendarSeries(f, true)[3];
  assert.equal(q.count, 42);
  assert.equal(q.value, 15999 * M);
  assert.equal(
    calendarSeries(f, false)[10].value,
    calendarSeries(all, false)[10].value - M,
  );
});

test("No orders or debt yields an empty state without a misleading percentage", () => {
  const data = Object.fromEntries(
    Object.entries(db).filter(([, r]) => r.kind !== "order"),
  );
  const f = figures(data, "director", today, {});
  const cards = cardOverview(f);
  assert.equal(cards["da-thu"].progress, undefined);
  assert.equal(cards["con-phai-thu"].progress, undefined);
  const html = renderToStaticMarkup(
    createElement(Aging, {
      f,
      items: f.panels["tuoi-no"].slices.map((s) => ({ ...s, value: 0 })),
      open: () => {},
    }),
  );
  assert.ok(html.includes("Không có công nợ"));
  assert.doesNotMatch(html, /NaN|Infinity|<circle/);
  assert.doesNotMatch(html, /Xem dạng bảng/);
});
