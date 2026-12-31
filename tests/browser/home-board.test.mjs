import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
const home = pathToFileURL(resolve("home.html")).href;
const button = (page, name) => page.getByRole("button", { name, exact: true });

test("Bàn Làm Việc · hồ sơ, cảnh báo, tìm kiếm và giao việc", { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route(/^https?:/, route => route.abort());
  await page.goto(home);
  const tab = name => button(page.locator(".vh-pages"), name).click();
  const summary = page.locator("section.vh-card").filter({ hasText: "Cần xử lý" });
  const before = await summary.innerText();
  assert.match(before, /Khách tiềm năng/);
  for (const metric of (await page.locator(".vh-stat").all()).slice(0, 3)) {
    await metric.click();
    assert.equal(await summary.innerText(), before);
  }
  await page.locator(".vh-stat").last().click();
  const alerts = page.locator("section.vh-card").filter({ hasText: "Trung tâm cảnh báo" });
  assert.match(await alerts.innerText(), /5 đơn · 980\.000\.000/);
  await page.getByLabel("Lọc cảnh báo").fill("ZZZ");
  await button(page, "Thông báo").click();
  assert.equal(await page.getByLabel("Lọc cảnh báo").inputValue(), "");
  assert.equal(await alerts.locator("a.vh-line").count(), 41);
  await tab("Khách hàng");
  const query = page.getByLabel("Tìm khách hàng", { exact: true });
  await query.fill("KH-104");
  await page.locator(".vh-scroll button").first().click();
  await query.fill("ZZZ");
  await page.getByText("Không tìm thấy khách hàng phù hợp.").waitFor();
  await query.fill("KH-101");
  const detail = page.locator("a.vh-primary");
  assert.equal(await detail.count(), 0);
  await page.locator(".vh-scroll button").first().click();
  await detail.click();
  await page.waitForURL(/business\.html.*KH-101/);
  await page.goBack();
  await detail.waitFor();
  assert.equal(await query.inputValue(), "KH-101");
  assert.match(await detail.getAttribute("href"), /KH-101/);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("Gertio");
  await page.locator("dialog").getByText(/10 \/ 48 hồ sơ/).waitFor();
  await button(page.locator("dialog"), "Đóng").click();
  await tab("Vận hành");
  for (const step of await page.locator(".vh-process button").all()) {
    await step.click();
    await step.click();
    await page.getByText("Nguồn tiếp nhận", { exact: true }).waitFor();
  }

  // Tin nhắn có menu riêng. Chỉ giao cho chính mình trong trình duyệt tạm.
  await page.locator(".vh-ball").click();
  const panel = page.locator('.vh-window[aria-label="VINAKIN CHAT nhanh"]');
  await panel.locator(".vh-thread > button:first-child").first().click();
  const text = "Đối chiếu hồ sơ giả định";
  await panel.locator(".vh-compose textarea").fill(text);
  await panel.locator(".vh-compose .vh-primary").click();
  const message = panel.locator(".vh-messages article").filter({ hasText: text }).last();
  await button(message, "Tùy chọn tin nhắn").click();
  await button(message, "Giao việc").click();
  await panel.locator(".vh-compose .vh-primary").click();
  await button(panel, "Về hộp thư").click();
  await button(panel, "Việc").click();
  await panel.locator(".vh-tools").getByText(text, { exact: false }).first().waitFor();
  assert.ok(await panel.getByLabel("Chỉ việc giao cho tôi").isChecked());
  assert.equal(await panel.locator('a[href*="crm-activities"]').count(), 0);
  assert.deepEqual(errors, []);
});
