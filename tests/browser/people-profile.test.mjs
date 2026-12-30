import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test("Hồ sơ · việc cần chú ý mở đúng tab, đúng người và giữ quyền xem", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    locale: "vi-VN",
    serviceWorkers: "block",
  });
  await page.route(/^https?:/, (r) => r.abort());
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  const url = pathToFileURL("people.html").href + "?sample=248&tab=list&view=";
  const profile = page.locator("dialog[open]").last();
  const click = (name) =>
    profile.getByRole("button", { name, exact: true }).click();
  const stats = profile.getByRole("group", { name: "Tóm tắt hồ sơ" });
  await page.goto(url + "NS244");
  await profile.locator(".pp-banner").waitFor();
  assert.equal(await stats.count(), 1);
  assert.match(await stats.innerText(), /0%/);
  await profile.getByRole("button", { name: /Bổ sung 3 giấy tờ/ }).click();
  assert.equal(
    await profile.locator(".pp-content h3").first().innerText(),
    "Giấy tờ & Phúc lợi",
  );
  await click("Tổng quan");
  await click("Hồ sơ trước");
  await stats.getByText("100%", { exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("view"), "NS243");
  assert.equal(await profile.getByText(/Bổ sung 3 giấy tờ/).count(), 0);
  await stats.locator("button").nth(2).click();
  assert.equal(new URL(page.url()).searchParams.get("panel"), "7");
  await page.goto(url + "NS001");
  await stats.getByText("Còn 2 ngày", { exact: true }).waitFor();
  await stats.locator("button").nth(1).click();
  await profile.locator(".pp-paper").waitFor();
  assert.match(await profile.locator(".pp-paper").innerText(), /HD-NS001/);
  await click("Toàn màn hình");
  await click("Thu nhỏ");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url + "NS001&role=NS001");
  await stats.waitFor();
  assert.equal(
    await profile.getByRole("button", { name: "Hồ sơ sau" }).isDisabled(),
    true,
  );
  assert.equal(
    await profile.getByRole("button", { name: "Sửa hồ sơ" }).count(),
    0,
  );
  for (const width of [320, 360, 390, 430, 600, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await profile.evaluate((el) => el.scrollWidth <= el.clientWidth),
      "Tràn ngang tại " + width,
    );
  }
  assert.equal(
    await profile.evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  await click("Đóng");
  await profile.waitFor({ state: "hidden" });
  await page.goto(pathToFileURL("people.html").href + "?tab=list&view=VNK01");
  await stats.locator("button").nth(2).click();
  assert.equal(await profile.locator(".pp-line").count(), 4);
  await click("Quá hạn · 1");
  assert.equal(await profile.locator(".pp-line").count(), 1);
  await click("Tất cả · 5");
  assert.equal(await profile.locator(".pp-line").count(), 5);
  assert.deepEqual(errors, []);
});
