import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MarketingHeader } from "../scripts/marketing-v10/ui/MarketingHeader";
import { leadMetrics } from "../scripts/marketing-v10/ui/metrics";
import { areas } from "../scripts/marketing-v10/ui/kit";

const idle = () => {};
function header(light: boolean, allow: boolean) {
  return renderToStaticMarkup(
    createElement(MarketingHeader, {
      page: "Email",
      light,
      toggle: idle,
      seat: "Marketing",
      initials: "MK",
      open: idle,
      navigate: idle,
      menu: idle,
      mobile: false,
      alerts: allow ? 101 : 0,
      settings: allow,
      present: allow ? idle : undefined,
      create: allow ? idle : undefined,
    }),
  );
}

test("Q09 · Marketing giữ 28 mục và dùng thanh trên, chuyển ứng dụng và giao diện của Kinh doanh", () => {
  assert.equal(new Set(areas.flatMap(([, pages]) => pages)).size, 28);
  const html = header(true, true);
  for (const marker of [
    "vn-head",
    "vn-brand",
    "vn-tools",
    "vk-picker",
    "Bật giao diện tối",
    "99+",
    "business.html",
    "VinaKIN",
    "Trình bày",
    "Tạo Lead",
    "Cài đặt",
    "Email",
  ]) {
    assert.ok(html.includes(marker), marker);
  }
  const restricted = header(false, false);
  assert.match(restricted, /Bật giao diện sáng/);
  assert.doesNotMatch(restricted, /Tạo Lead|Trình bày|99\+|>Cài đặt</);
});

test("Thẻ Lead chỉ đếm danh sách trong phạm vi, phân biệt tiếp nhận và theo dõi sau bàn giao", () => {
  const rows = [
    { stage: 0, late: true },
    { stage: 3, late: false },
    { stage: 4, late: true },
    { stage: 5, late: false },
    { stage: 6, late: false },
  ].map((row, i) => ({
    id: String(i),
    name: "Mẫu",
    brand: "GERTIO",
    source: "Website",
    region: "Hà Nội",
    owner: "Sale",
    day: 28,
    points: 0,
    interest: "Cửa",
    ...row,
  }));
  assert.deepEqual(
    leadMetrics(rows, false).map((x) => x.total),
    [5, 3, 2, 1],
  );
  assert.deepEqual(
    leadMetrics(rows.slice(2), true).map((x) => x.total),
    [3, 1, 1, 1],
  );
  assert.deepEqual(
    leadMetrics([], false).map((x) => x.total),
    [0, 0, 0, 0],
  );
});
