import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test("Bàn Làm Việc và sơ đồ Marketing", { timeout: 180000 }, async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
  });
  t.after(() => browser.close());
  const host = "http://localhost:3055/";
  const p = await browser.newPage({
    viewport: { width: 1366, height: 820 },
    serviceWorkers: "block",
    locale: "vi-VN",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 140)));
  p.setDefaultTimeout(12000);
  await p.route("**/*", (route) => {
    const url = route.request().url();
    const file = new URL(url).pathname.slice(1) || "index.html";
    if (
      url.startsWith(host) &&
      /^(?:[\w-]+\.html|(?:assets|styles|fonts)\/[\w./-]+)$/.test(file) &&
      !file.includes("..") &&
      existsSync(file)
    )
      return route.fulfill({ path: file });
    return route.abort();
  });
  const open = (path) => p.goto(host + path, { waitUntil: "domcontentloaded" });
  await t.test(
    "Giữ cửa đăng nhập và chuyển dấu trang V10B, bảo toàn bản cũ",
    async () => {
      await open("");
      await p
        .locator("#loginMod.open .vi-intro")
        .filter({ hasText: "Bàn Làm Việc" })
        .waitFor();
      await open("index.html");
      await p
        .locator("#loginMod.open .vi-intro")
        .filter({ hasText: "Bản cũ" })
        .waitFor();
      await open("marketing.html#email");
      await p.waitForURL("**/marketing-v10.html#email");
      await p.locator(".em-hero").waitFor();
      await open("marketing.html?archive=1");
      await p.locator('a[href="marketing-v10.html"]').first().waitFor();
      assert.ok(p.url().includes("archive=1"));
    },
  );
  await t.test(
    "Mỗi nút có chi tiết và mở đúng màn hình, cả 28 mục",
    async () => {
      await open("marketing-v10.html#map");
      const buttons = p.locator(".op-group button");
      await buttons.first().waitFor();
      const tags = await buttons.allTextContents();
      assert.equal(tags.length, 28);
      const banner = p.locator(".op-intro");
      assert.ok(
        await banner.evaluate((el) =>
          getComputedStyle(el).backgroundImage.includes("gradient"),
        ),
      );
      for (const tag of tags) {
        await p
          .locator(".op-group")
          .getByRole("button", { name: tag, exact: true })
          .click();
        assert.equal(await p.locator(".op-selected h2").textContent(), tag);
        await p.locator(".op-selected .op-btn").click();
        await p
          .locator(".content>header strong[title='" + tag + "']")
          .waitFor();
        await p.locator(".op-toggle").click();
      }
      await p.setViewportSize({ width: 375, height: 812 });
      await p.locator(".op-filter input").fill("chi phi");
      await p
        .locator(".op-group")
        .getByRole("button", { name: "Chi phí", exact: true })
        .click();
      assert.equal(await p.locator(".op-selected h2").textContent(), "Chi phí");
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      );
      await p.setViewportSize({ width: 1366, height: 820 });
    },
  );
  await t.test(
    "Chọn nhu cầu mới từ V10B và kiểm tra lại trùng sau khi nhập",
    async () => {
      await p.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open("vinakin.marketing.preview.v10b");
            req.onsuccess = () => {
              const db = req.result,
                tx = db.transaction("review", "readwrite");
              const store = tx.objectStore("review"),
                read = store.get("room");
              tx.oncomplete = () => {
                db.close();
                resolve(true);
              };
              tx.onabort = () => reject(Error("Không ghi được dữ liệu mẫu"));
              read.onsuccess = () => {
                const room = read.result;
                room.data.leads.push({
                  id: "NK-00099",
                  intake: {
                    brand: "GERTIO",
                    name: "An",
                    source: "Website",
                    interest: "Cửa nhôm kính",
                    email: "map@example.test",
                    phone: "",
                  },
                });
                store.put(room, "room");
              };
            };
          }),
      );
      await p.locator(".op-archive summary").click();
      const check = p.getByRole("button", { name: "Kiểm tra V10B" });
      await check.click();
      await p.locator(".op-rows input:enabled").check();
      await p.getByRole("button", { name: "Xác nhận nhập 1 nhu cầu" }).click();
      await p
        .locator(".op-archive [role=status]")
        .filter({ hasText: "Đã thêm 1" })
        .waitFor();
      await check.click();
      await p.locator(".op-rows input:disabled").waitFor();
      assert.match(await p.locator(".op-rows").innerText(), /Trùng liên hệ/);
    },
  );
  await t.test(
    "Menu chung mở đúng tài khoản, cảnh báo và nhu cầu từ Kinh doanh",
    async () => {
      await open("business.html#crm-customers");
      const group = p
        .locator("details")
        .filter({ hasText: "Marketing · Nhu cầu đã bàn giao" });
      await group.locator("summary").click();
      await group.locator('a[href*="ticket="]').first().waitFor();
      await p.locator(".vk-switch:visible").first().click();
      assert.equal(await p.locator('#vk-picker a[href*="suite-"], #vk-picker a[href$="#map"]').count(), 0);
      await p.locator('#vk-picker .vh-home-link').click();
      await p.locator('[aria-label="Tài khoản cá nhân"]').click();
      await p.locator('dialog[open][aria-label="Tài khoản"]').waitFor();
      await p.locator('dialog button[aria-label="Đóng"]').click();
      await p.locator(".vh-pages button").filter({hasText:"Cảnh báo"}).click();
      await p
        .locator('.vh-pages button[aria-pressed="true"]')
        .filter({ hasText: "Cảnh báo" })
        .waitFor();
    },
  );
  await t.test(
    "Tìm qua Bàn Làm Việc, mở đúng mã, chặn vai trò không có phạm vi",
    async () => {
      await open("home.html#suite-search");
      const entry = p
        .locator('dialog a[href^="marketing-v10.html?ticket="]')
        .first();
      await entry.waitFor();
      const target = await entry.getAttribute("href");
      await entry.click();
      await p
        .locator(".content>header strong[title='CRM Kinh doanh']")
        .waitFor();
      assert.equal(p.url(), host + target);
      await p.evaluate(() =>
        sessionStorage.setItem("vk.group.position", "sale"),
      );
      await open("marketing-v10.html#map");
      await p.locator(".op-map").waitFor();
      assert.equal(await p.locator(".op-archive").count(), 0);
      assert.equal(
        await p
          .locator(".op-group")
          .getByRole("button", { name: "Email", exact: true })
          .count(),
        0,
      );
      await open("marketing-v10.html#email");
      await p.locator('.content>header strong[title="Dashboard"]').waitFor();
      assert.equal(await p.locator(".em-hero").count(), 0);
      await p.evaluate(() =>
        sessionStorage.setItem("vk.group.position", "dealer"),
      );
      await open("marketing-v10.html#sales");
      await p.getByText("Chưa có quyền Marketing").waitFor();
      assert.equal(await p.locator("table").count(), 0);
    },
  );
  assert.deepEqual(errors, []);
});
