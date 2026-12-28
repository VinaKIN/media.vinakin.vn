import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Catalog from "../components/crm/Catalog";
import { seedAll } from "../lib/crm/sales-seed-web";
import { empty, live } from "../lib/crm/sales-model";
import { execute } from "../lib/crm/sales-store";
import { demoNow } from "../lib/group/demo";
import { guess, plan, rehearsing } from "../shared/data/logic/import-plan";

test("Tất cả giữ 34 thẻ, đánh dấu trang hiện tại thay cho liên kết vòng", () => {
  for (const portable of [true, false]) {
    const page = renderToStaticMarkup(
      createElement(Catalog, {
        slug: "crm-all",
        path: "/crm/all",
        query: {},
        portable,
      }),
    );
    assert.equal(page.match(/class="vx-tag"/g)?.length, 34);
    assert.match(
      page,
      /aria-current="page"[^>]*>[^]*?<h3>Tất cả<\/h3>[^]*?Chi tiết/,
    );
    assert.match(page, /href="[^"]*\?tag=crm-all"/);
  }
});

test("Nhập theo lô giữ nguyên bản gốc, nhật ký, quyền và kết quả từng dòng khi một dòng sai", () => {
  const base = seedAll(demoNow),
    delta = empty();
  const items = plan({
    db: live(base),
    role: "director",
    kind: "customer",
    rows: Array.from({ length: 205 }, (_, i) => [
      "Khách thử " + i,
      "0900000" + String(i).padStart(3, "0"),
      "Hà Nội",
    ]),
    map: guess("customer", ["Tên khách hàng", "Điện thoại", "Tỉnh/thành"]),
    options: {
      mode: "both",
      match: "phone",
      clear: false,
      loose: false,
      rep: "Hoàng Anh",
    },
    today: demoNow.slice(0, 10),
  });
  assert.ok(items[100].command);
  items[100].command.id = "__proto__";
  const keep = structuredClone(delta);
  let expected = delta;
  const work = rehearsing(base, delta, "director", items, demoNow);
  for (const mark of [100, 200]) {
    assert.deepEqual(work.next(), { done: false, value: mark });
    assert.deepEqual(delta, keep);
  }
  const done = work.next();
  assert.ok(done.done);
  for (const [i, item] of items.entries()) {
    if (i === 100) continue;
    assert.ok(item.command);
    expected = execute(base, expected, "director", item.command, demoNow);
  }
  assert.equal(done.value.items[100].status, "error");
  assert.equal(done.value.next.revision, 204);
  assert.deepEqual(done.value.next, expected);
  assert.deepEqual(delta, keep);
  const blocked = rehearsing(
    base,
    delta,
    "dealer",
    items.slice(0, 1),
    demoNow,
  ).next();
  assert.ok(blocked.done);
  assert.equal(blocked.value.items[0].status, "error");
  assert.deepEqual(blocked.value.next, keep);
});
