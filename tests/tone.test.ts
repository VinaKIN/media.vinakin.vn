import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { statusTone, toneOf } from "../lib/crm/tone";

test("màu chỉ số theo ý nghĩa", () => {
  assert.equal(toneOf("Khách hàng", 40), undefined);
  assert.equal(toneOf("Đã thu", "3,72 tỷ"), "good");
  assert.equal(toneOf("Còn phải thu", "1,14 tỷ"), "wait");
  assert.equal(toneOf("Đã giao, chờ ghi", 2), "wait");
  assert.equal(toneOf("Quá hạn", "320 triệu"), "late");
  assert.equal(toneOf("Chưa mua", "7 ngày"), undefined);
});

test("bằng 0 hoặc chưa có số thì không cảnh báo", () => {
  for (const v of [0, "0 đ", "0%", "—", ""])
    assert.equal(toneOf("Quá hạn", v), undefined);
  assert.equal(toneOf("Quá hạn", "0,5 tỷ"), "late");
});

test("nhãn trạng thái lấy mức nặng nhất", () => {
  assert.equal(statusTone("Đã giao"), "green");
  assert.equal(statusTone("Đã giao chưa thu đủ"), "gold");
  assert.equal(statusTone("Đã giao chưa thu đủ · Quá hạn"), "red");
  assert.equal(statusTone("Nháp quá 3 ngày"), "gold");
  assert.equal(statusTone("Gia Hòa"), undefined);
});

const css = readFileSync("assets/crm/navigation.css", "utf8");
const day = css.slice(css.indexOf("--vk-canvas: var(--bg-surface-light);"));
const hex = (name: string) => {
  const found = day.match(new RegExp(`--vk-${name}: (#[0-9a-f]{6});`))?.[1];
  assert.ok(found, name);
  return found;
};
function light(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(color.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test("màu nền sáng đạt tương phản AA", () => {
  for (const tone of ["base", "good", "wait", "late"]) {
    assert.ok(contrast(hex(tone), "#ffffff") >= 4.5, tone);
    assert.ok(contrast(hex(tone), hex(tone + "-bg")) >= 4.5, tone + "-bg");
  }
  for (const name of ["cta", "band"])
    assert.ok(contrast("#ffffff", hex(name)) >= 4.5, name);
  // Thanh bên và thanh trên trắng: chữ đậm trên nền trắng.
  assert.match(day, /--vk-rail:\s*white;/);
  for (const name of ["fg", "soft", "muted", "primary"])
    assert.ok(contrast(hex(name), "#ffffff") >= 4.5, name);
  // Chữ trắng trên mọi mốc màu của nền đậm.
  for (const name of [
    "on",
    "hero",
    "cta-fill",
    "cta-fill-hover",
    "fill-first",
    "fill-base",
    "fill-good",
    "fill-wait",
    "fill-late",
  ]) {
    const value = day.match(new RegExp(`--vk-${name}:([^;]+);`))?.[1] ?? "";
    const stops = value.match(/#[0-9a-f]{6}/g) ?? [];
    assert.ok(stops.length > 1, name);
    for (const stop of stops)
      assert.ok(contrast("#ffffff", stop) >= 4.5, name + " " + stop);
  }
});
