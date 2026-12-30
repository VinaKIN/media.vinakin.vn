import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { sampleAccount } from "./sample-account.mjs";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

test(
  "Đổi vai trò, chuyển Marketing và bấm đúng nút",
  { timeout: 240000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const errors = [];
    async function start(ctx, file, width = 1280, hash = "") {
      const p = await browser.newPage({
        viewport: { width, height: 844 },
        locale: "vi-VN",
        isMobile: width < 500,
        hasTouch: width < 500,
        serviceWorkers: "block",
      });
      ctx.after(() => p.close());
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(4500);
      await p.route(/^https?:/, (r) => r.abort());
      await p.goto(pathToFileURL(file + ".html").href + hash, {
        timeout: 20000,
      });
      return p;
    }
    await t.test(
      "Đổi vai trò khi rời trang phân quyền rồi tải lại",
      async (ctx) => {
        const p = await start(ctx, "settings", 1280, "#desk");
        const as = async (name) => {
          assert.equal(await p.locator('select[aria-label="Vai trò thử"]').count(), 0);
          await p.evaluate(sampleAccount, name);
          await p.reload();
          await p.locator(".sc-content").waitFor();
        };
        await as("admin");
        await p.locator('.sc-nav a[href="#desk/grants"]').click();
        await p
          .locator("h1")
          .filter({ hasText: "Phân quyền địa bàn" })
          .first()
          .waitFor();
        await as("director");
        await as("deputy");
        await p.locator(".sc-content").getByText(/chưa được cấp quyền/).waitFor();
        await p.locator('.sc-content a[href="#desk"]').click();
        await p.waitForURL("**#desk");
        await p.locator('.sc-nav a[href="#desk/clients"]').click();
        await p.locator(".op-split").waitFor();
        for (const reload of [false, true]) {
          if (reload) await p.reload();
          await p.locator(".op-split").waitFor();
          assert.equal(await p.evaluate(() =>
            JSON.parse(sessionStorage.getItem("vk.settings.preview.person.v1")).actor), "deputy");
          assert.equal(await p.locator(".op-list button").count(), 0);
          assert.equal(await p.locator('a[href="#desk/finance"]').count(), 0);
        }
        await as("director");
        await p.locator(".op-list button").first().click();
        await p
          .getByRole("button", { name: "Tài chính", exact: true })
          .waitFor();
        await as("deputy");
        assert.equal(await p.locator(".op-list button").count(), 0);
        assert.equal(
          await p
            .getByRole("button", { name: "Tài chính", exact: true })
            .count(),
          0,
        );
      },
    );
    for (const width of [360, 390, 430, 768, 1280]) {
      await t.test(
        "Gắn và bỏ sao tại " + width + " px, không mở thư",
        async (ctx) => {
          const p = await start(ctx, "mail", width);
          const star = p.locator(".vm-star").nth(1);
          const initial = await star.getAttribute("aria-pressed");
          const unread = await p
            .locator(".vm-letter")
            .nth(1)
            .getAttribute("data-new");
          for (const expected of [String(initial !== "true"), initial]) {
            if (width < 500) await star.tap();
            else await star.click();
            assert.equal(await star.getAttribute("aria-pressed"), expected);
            assert.equal(
              await p.locator(".vm-letter").nth(1).getAttribute("data-new"),
              unread,
            );
          }
        },
      );
    }
    await t.test("Chat và trợ lý Marketing có vùng bấm riêng", async (ctx) => {
      const p = await start(ctx, "index");
      await p.waitForTimeout(1500);
      if (await p.locator(".welx:visible").count())
        await p.locator(".welx:visible").first().click();
      for (const width of [1280, 1440, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        const head = p.locator(".vh-head:visible").last();
        await head.click();
        await p.locator('.vh-window[aria-label="VINAKIN CHAT nhanh"]:visible').waitFor();
        await p.locator('[aria-label="Thu nhỏ chat"]:visible').first().click();
        await p.locator(".vkaib").click({ trial: true });
      }
    });
    await t.test(
      "Hai lối vào CRM Marketing, vẫn truy cập trang đăng nhập trực tiếp",
      async (ctx) => {
        const p = await start(ctx, "home", 390);
        const main = p
          .locator(".vh-apps a")
          .filter({ hasText: "CRM Marketing" });
        assert.equal(await main.getAttribute("href"), "marketing-v10.html");
        await main.tap();
        await p.waitForURL("**/marketing-v10.html*");
        await p.locator(".gridicon:visible").first().tap();
        await p.locator("#vk-picker input[type=search]:visible").waitFor();
        assert.equal(await p.locator('#vk-picker .vk-suite-links, #vk-picker a[href="index.html"]').count(), 0);
        await p.goto(pathToFileURL("index.html").href);
        await p.waitForTimeout(1500);
        if (await p.locator(".welx:visible").count())
          await p.locator(".welx:visible").first().tap();
        await p.locator(".vk-switch:visible").first().tap();
        await p
          .locator('#vk-picker a[data-app="marketing"]:visible')
          .first()
          .tap();
        await p.waitForURL("**/marketing-v10.html*");
      },
    );
    await t.test("Tìm CRM Marketing bằng bàn phím trên Bàn Làm Việc", async (ctx) => {
      const p = await start(ctx, "home");
      await p.locator(".vk-switch:visible").first().click();
      const search = p.locator("#vk-picker input[type=search]");
      await search.fill("CRM Marketing");
      await p.locator('#vk-picker a[href="marketing-v10.html"]:visible').first().waitFor();
      await search.press("Enter");
      await p.waitForURL("**/marketing-v10.html*");
    });
    assert.deepEqual(errors, []);
  },
);
