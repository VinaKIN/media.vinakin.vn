import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Chat nhanh · đọc trọn tin dài và giữ chỗ cho danh sách ở tỷ lệ 125%",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width: 1513, height: 734 },
      deviceScaleFactor: 1.25,
      serviceWorkers: "block",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/^https?:/, (r) => r.abort());
    await page.goto(pathToFileURL(resolve("home.html")).href);
    const panel = page.locator('.vh-window[aria-label="VINAKIN CHAT nhanh"]');
    const btn = (name) => panel.getByRole("button", { name, exact: true });
    const shot = async (name) => {
      if (process.env.VK_CHAT_SHOTS)
        await panel.screenshot({
          path: resolve(process.env.VK_CHAT_SHOTS, name + ".png"),
        });
    };
    await page.locator(".vh-ball").click();
    await panel.locator(".vh-thread").first().waitFor();
    const inbox = await panel.evaluate((el) => {
      const list = el.querySelector(".vq-list").getBoundingClientRect();
      const rows = [...el.querySelectorAll(".vh-thread")].filter(
        (t) => t.getBoundingClientRect().bottom <= list.bottom + 1,
      );
      return [el.offsetWidth, el.offsetHeight, rows.length];
    });
    await shot("inbox");
    await panel.locator(".vh-thread > button:first-child").first().click();
    const messages = panel.locator(".vh-messages");
    const input = panel.locator(".vh-compose textarea");
    await input.waitFor();
    const reading = await messages.evaluate((n) => n.clientHeight);
    await shot("thread");
    console.log({ inbox, reading });
    assert.ok(inbox[0] <= 336 && inbox[1] <= 464);
    assert.ok(inbox[2] >= 5);
    assert.ok(reading >= 310);
    await btn("Thêm công cụ").click();
    await btn("Đính kèm tệp").waitFor();
    await btn("Thu gọn công cụ").click();
    const text =
      "Nội dung kiểm tra\n" + "VinaKIN".repeat(98) + "\nDòng cuối cùng";
    await input.fill(text);
    await input.press("Enter");
    const bubble = messages
      .locator("article")
      .filter({ hasText: "Dòng cuối cùng" })
      .last();
    await bubble.waitFor();
    await shot("long");
    await bubble.getByRole("button", { name: "Tùy chọn tin nhắn" }).click();
    await bubble.getByRole("button", { name: "Trả lời" }).click();
    await panel.getByRole("button", { name: /^Trả lời .*×/ }).click();
    for (const [width, height] of [
      [1280, 720],
      [1024, 540],
      [768, 850],
      [390, 844],
      [320, 580],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );
      const ok = await panel.evaluate((el) =>
        [
          el,
          el.querySelector(".vh-messages"),
          el.querySelector(".vh-entry"),
          el.querySelector(".vh-messages article:last-of-type > div"),
        ].every((n) => n && n.scrollWidth <= n.clientWidth + 1),
      );
      assert.ok(ok, String(width));
      const end = await messages.evaluate((n) => {
        n.scrollTop = n.scrollHeight;
        return (
          n.querySelector("article:last-of-type").getBoundingClientRect()
            .bottom <=
          n.getBoundingClientRect().bottom + 1
        );
      });
      assert.ok(end, String(width));
    }
    assert.deepEqual(errors, []);
  },
);
