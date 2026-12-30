import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import test from "node:test";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);

// Dùng cùng một origin để kiểm tra ghim giữa các trang như trên web.
test("Menu 9 ô của CRM trên Marketing và Mail", { timeout: 150000 }, async (t) => {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname.slice(1));
    if (path === "favicon.ico") return res.writeHead(204).end();
    const type = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
      ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".ttf": "font/ttf",
      ".woff": "font/woff", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".gif": "image/gif" }[extname(path)];
    const file = resolve(path);
    if (!type || !file.startsWith(process.cwd() + sep)) return res.writeHead(404).end();
    try {
      const data = await readFile(file);
      res.writeHead(200, { "Content-Type": type }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  for (const width of [390, 1280]) {
    await t.test(width + "px · tìm, ghim, chuyển trang, ẩn theo Thiết lập", async (ctx) => {
      const page = await browser.newPage({ viewport: {width, height: 844},
        isMobile: width < 500, hasTouch: width < 500, serviceWorkers: "block" });
      ctx.after(() => page.close());
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
      page.on("console", e => { if (e.type() === "error") errors.push(e.text()); });
      await page.route(/^https?:/, route => {
        const url = new URL(route.request().url());
        if (url.origin === base) return route.continue();
        errors.push(url.origin);
        return route.abort();
      });
      page.setDefaultTimeout(5000);
      const picker = page.locator("#vk-picker");
      const hit = target => width < 500 ? target.tap() : target.click();
      const open = async () => {
        const trigger = page.locator("button.vk-switch:visible").first();
        if (!await trigger.isVisible() && await page.locator('[aria-label="Mở menu"]:visible').count())
          await hit(page.locator('[aria-label="Mở menu"]:visible').first());
        await hit(trigger);
        await picker.waitFor();
        assert.equal(await picker.count(), 1);
        assert.equal(await picker.locator(".vk-app-group:visible").count(), 2);
        assert.ok(await picker.evaluate(e => e.clientWidth >= e.scrollWidth && e.getBoundingClientRect().right <= innerWidth));
        assert.equal(await picker.locator(".vk-manage-page:visible").count(), 0);
        if (process.env.VK_MENU_SHOTS && await picker.locator(".vk-directory [data-app]:visible").count() === 8) {
          const name = new URL(page.url()).pathname.slice(1).split(".")[0];
          await page.screenshot({path: resolve(process.env.VK_MENU_SHOTS, name + "-" + width + ".png")});
        }
      };
      const search = picker.getByRole("searchbox");
      const pins = picker.locator(".vk-pins [data-app]");
      const ids = () => pins.evaluateAll(nodes => nodes.map(n => n.dataset.app));
      await page.goto(base + "/marketing-v10.html");
      await open();
      assert.equal(await picker.locator('.vk-directory [aria-current="true"]').getAttribute("data-app"), "marketing");
      await hit(picker.locator(".vk-edit"));
      await hit(pins.first());
      await hit(picker.locator('.vk-directory [data-app="business"]'));
      await hit(picker.locator(".vk-edit"));
      const saved = await ids();
      assert.equal(saved.length, 4);
      assert.ok(saved.includes("business"));
      await search.fill("kinh doanh");
      assert.equal(await picker.locator(".vk-directory [data-app]:visible").count(), 1);
      await hit(picker.locator(".vk-close"));
      await picker.waitFor({state:"hidden"});
      await open();
      assert.equal(await search.inputValue(), "");
      await search.fill("mail");
      await hit(picker.locator('a[href="mail.html?from=marketing-v10"]:visible'));
      await page.waitForURL("**/mail.html?from=marketing-v10");
      await open();
      assert.deepEqual(await ids(), saved);
      assert.equal(await picker.locator('.vk-directory [aria-current="true"]').count(), 0);
      await search.fill("kinh doanh");
      await search.press("Enter");
      await page.waitForURL("**/business.html*");
      await open();
      assert.deepEqual(await ids(), saved);
      await page.keyboard.press("Escape");
      await picker.waitFor({state:"hidden"});
      for (const file of ["home.html", "settings.html#overview"]) {
        await page.goto(base + "/" + file);
        await open();
        assert.deepEqual(await ids(), saved);
        assert.equal(await picker.locator(".vk-directory [data-app]:visible").count(), 8);
        await search.fill("xyz-khong-co");
        assert.equal(await picker.locator(".vk-desk-links a:visible").count(), 0);
        assert.equal(await picker.locator('.vk-suite-links, .vk-legacy-marketing, a[href="index.html"], a[href*="#suite-"], a[href$="#map"]').count(), 0);
        await page.keyboard.press("Escape");
        assert.equal(await search.inputValue(), "");
        await hit(picker.locator(".vk-close"));
      }
      const apps = ["marketing","business","chat","hr","people","workflow","payroll","settings"]
        .map(id => ({id, name: id === "hr" ? "Ca trực" : id, hidden: ["marketing","business","workflow"].includes(id)}));
      const current = {apps, brand:"VinaKIN", palette:"blue", logo:"", density:"personal"};
      await page.evaluate(current => localStorage.setItem("vk.settings.appearance.preview.1",
        JSON.stringify({version:1, current, history:[]})), current);
      for (const file of ["mail.html", "marketing.html?archive=1", "marketing-v10.html"]) {
        await page.goto(base + "/" + file);
        await open();
        assert.equal(await picker.locator('.vk-directory [data-app="hr"] strong').textContent(), "Ca trực");
        const blocked = picker.locator('[data-app="business"]:visible, [data-app="workflow"]:visible, [href*="workflow"]:visible, [href^="marketing"]:visible, .vk-legacy-marketing:visible');
        assert.deepEqual(await blocked.allTextContents(), [], file);
        assert.ok(!(await ids()).includes("business"));
        await hit(picker.locator(".vk-close"));
      }
      await open();
      const initial = await picker.locator(".vk-pins [data-app]:visible").count();
      await search.fill("Ca trực");
      await hit(picker.locator(".vk-close"));
      await open();
      assert.equal(await picker.locator(".vk-pins [data-app]:visible").count(), initial);
      await page.goto(base + "/v5/permissions.html#3.2");
      await hit(page.locator(".sys-top .vk-switch"));
      if (process.env.VK_MENU_SHOTS)
        await page.screenshot({path: resolve(process.env.VK_MENU_SHOTS, "permissions-" + width + ".png")});
      const authorized = await page.locator(".sys-apps a").evaluateAll(nodes => nodes.map(n => n.getAttribute("href")));
      const listed = await picker.locator(".vk-directory a").evaluateAll(nodes => nodes.map(n => n.getAttribute("href")));
      assert.ok(authorized.length > 0);
      assert.deepEqual(listed.sort(), authorized.sort());
      for (const link of await picker.locator("a").evaluateAll(nodes => nodes.map(n => n.getAttribute("href"))))
        assert.ok(link === "home.html" || authorized.includes(link), link);
      await hit(picker.locator(".vk-close"));
      assert.deepEqual(errors, []);
    });
  }
});
