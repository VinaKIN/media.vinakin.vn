import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Chatbot · đăng nhập bản cũ rồi tự về đúng thẻ, không tạo hội thoại mới",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const host = "http://localhost:3055/";
    const centerURL = host + "marketing-v10.html#chatbot";
    const resumeURL = host + "index.html#resume-chatbot-v10";
    const page = await browser.newPage({
      serviceWorkers: "block",
      locale: "vi-VN",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 100)));
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (
        url.href ===
        "https://cdnjs.cloudflare.com/ajax/libs/echarts/5.4.3/echarts.min.js"
      )
        return route.fulfill({ contentType: "text/javascript", body: "" });
      const path = url.pathname.slice(1);
      if (
        url.origin + "/" === host &&
        /^((marketing-v10|index)\.html|(assets|fonts)\/[\w./-]+)$/.test(path) &&
        !path.includes("..") &&
        existsSync(path)
      )
        return route.fulfill({ path });
      errors.push("Yêu cầu ngoài phạm vi");
      return route.abort();
    });
    page.setDefaultTimeout(12000);
    const saved = () => page.evaluate(() => localStorage.getItem("vk_sim_v2"));
    const panel = page.locator(".botCenter");
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 840 });
      // The old local preview initializes its own sample snapshot before sign-in.
      await page.goto(host + "index.html");
      await page.locator("#loginMod.open").waitFor();
      const original = await saved();
      assert.ok(original);
      await page.goto(centerURL);
      await panel.getByText(/Có bản lưu trên máy/).waitFor();
      const link = panel.getByRole("link", { name: /Đăng nhập bản cũ/ });
      assert.equal(await link.evaluate((el) => el.href), resumeURL);
      await link.focus();
      await page.keyboard.press("Enter");
      await page
        .locator("#loginMod.open .vi-intro")
        .filter({ hasText: "Chatbot V10" })
        .waitFor();
      assert.equal(page.url(), resumeURL);
      assert.equal(await saved(), original);
      assert.equal(await page.locator("#botZ .botk").count(), 0);
      // Simulate an already signed-in fixture inside this disposable browser only.
      await page.evaluate(() => sessionStorage.setItem("vk_static_login", "1"));
      await page.reload({ waitUntil: "commit" });
      await page.waitForURL(centerURL);
      await panel.getByText(/Đang xem bản lưu/).waitFor();
      assert.equal(await saved(), original);
      assert.equal(
        await panel
          .getByRole("link", { name: /Mở bản gốc/ })
          .getAttribute("href"),
        "index.html#legacy-adv",
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await page.evaluate(() => sessionStorage.removeItem("vk_static_login"));
    }
    assert.deepEqual(errors, []);
  },
);
