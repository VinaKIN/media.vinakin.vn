import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Dash } from "../scripts/marketing-v10/ui/Dashboard";
import {
  type Criteria,
  filterRows,
} from "../scripts/marketing-v10/ui/logic";
import {
  canPortal,
  clockStart,
  initial,
  type Seat,
  view,
} from "../scripts/marketing-v10/operations";

function dashboard(seat: Seat, filter: Criteria) {
  const portals = canPortal(seat);
  const { flow: s, data } = view(initial(), seat, clockStart);
  const noop = () => undefined;
  const html = renderToStaticMarkup(
    createElement(Dash, {
      s, data, portals, filter, waiting: [],
      overview: portals ? "Hiệu quả nội dung" : null,
      mascot: "mascot.webp",
      notify: noop, portal: noop, open: noop, logs: noop, present: noop,
      table: noop, setFilter: noop,
    }),
  );
  const filtered = filterRows(data, filter);
  return { html, filtered };
}

test("Marketing V10 · Banner và thẻ Lead dùng chung bộ lọc, tách số liệu nội dung", () => {
  for (const filter of [{}, { days: "7", brand: "GERTIO" }, { brand: "không có" }]) {
    const { html, filtered } = dashboard("Giám đốc", filter);
    const total = filtered.length;
    const sent = filtered.filter((r) => r.stage >= 4).length;
    const late = filtered.filter((r) => r.late).length;
    if (total) assert.ok(html.includes("<b>" + sent + "/" + total + "</b>"));
    else assert.match(html, /Không có Lead phù hợp/);
    assert.ok(html.includes(late + " Lead quá hạn"));
    const values = [...html.matchAll(/class="number">(\d+)</g)].map((m) => Number(m[1]));
    assert.deepEqual(values.slice(0, 3), [total, sent, late]);
    assert.equal(values.length, 4);
    assert.match(html, /Tổng quan Marketing.*Hiệu quả nội dung.*Tiếp nhận và bàn giao Lead/s);
    assert.match(html, /Hành trình đại lý/);
  }
});

test("Marketing V10 · Sale chỉ có số liệu được giao và thẻ chờ nhận", () => {
  const seat: Seat = "Bảo Trâm";
  const { html, filtered } = dashboard(seat, {});
  assert.ok(filtered.length > 0);
  assert.ok(filtered.every((r) => r.owner === seat));
  assert.ok(html.includes("/" + filtered.length + "</b>"));
  assert.match(html, /Chờ nhận/);
  assert.doesNotMatch(html, /Hành trình đại lý|Lỗi kết nối|Hiệu quả nội dung/);
});
