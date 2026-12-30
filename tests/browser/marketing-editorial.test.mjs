import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Studio CRM Marketing trên máy tính và điện thoại",
  { timeout: 180000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    for (const width of [1366, 390]) {
      await t.test(String(width), async (sub) => {
        const p = await browser.newPage({
          viewport: { width, height: 840 },
          locale: "vi-VN",
          isMobile: width < 500,
          hasTouch: width < 500,
          serviceWorkers: "block",
        });
        sub.after(() => p.close());
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message));
        p.setDefaultTimeout(15000);
        await p.route(/^https?:/, (r) => r.abort());
        const url = pathToFileURL("marketing-v10.html").href;
        const post = {
          id: "sample-a",
          title: "Bài nháp mới",
          noi_dung: "Bộ sưu tập cửa",
          channels: ["web:test"],
          cluster_id: "Cửa kính",
          status: "PUBLISHED",
        };
        const src = JSON.stringify([post, { ...post, id: "sample-b" }]);
        const snap = async (name) => {
          if (process.env.VK_MENU_SHOTS)
            await p.screenshot({
              path:
                process.env.VK_MENU_SHOTS + "/" + name + "-" + width + ".png",
            });
        };
        const fits = async () =>
          assert.ok(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            p.url(),
          );
        await p.goto(url + "#studio");
        await p.locator(".ed-list").waitFor();
        await snap("studio");
        await fits();
        await p.locator('.ed-tabs a[href="#studio-import"]').click();
        const scan = p.getByRole("button", { name: "Kiểm tra dữ liệu cũ" });
        await scan.click();
        await p.locator('.ed a[href="index.html"]').waitFor();
        await p.evaluate((source) => {
          sessionStorage.setItem("vk_static_login", "1");
          localStorage.setItem("vk_cc_posts_v2", source);
          localStorage.setItem(
            "vk_cc_seo",
            JSON.stringify({
              snaps: {
                site: [
                  {
                    date: "2026-10-15",
                    rows: [
                      { q: "từ khóa thử", u: "/kinh", i: 100, c: 7, p: 3 },
                    ],
                  },
                ],
              },
            }),
          );
        }, src);
        await scan.click();
        const boxes = p.locator(".ed-import input");
        assert.equal(await boxes.count(), 3);
        assert.ok(await boxes.nth(1).isDisabled());
        assert.ok(await p.getByText("Xác nhận nhập (0)").isDisabled());
        await boxes.first().check();
        await boxes.nth(2).check();
        await snap("import");
        await fits();
        await p.getByText("Xác nhận nhập (2)").click();
        await p
          .locator(".ed [role=status]")
          .filter({ hasText: "Đã nhập 2 mục" })
          .waitFor();
        assert.equal(
          await p.evaluate(() => localStorage.getItem("vk_cc_posts_v2")),
          src,
        );
        await p.reload();
        await scan.click();
        assert.equal(await p.locator(".ed-import input:disabled").count(), 3);
        await p.locator(".ed-file summary").click();
        await p.locator(".ed-file input[name=site]").fill("site");
        await p.locator('.ed-file input[type=file]').setInputFiles({
          name: "bao-cao.csv",
          mimeType: "text/csv",
          buffer: Buffer.from("Ngày,Từ khóa,URL,Lượt nhấp,Lượt hiển thị,Vị trí\n2026-10-15,từ khóa thử,/kinh,7,100,3\n2026-10-15,cửa lùa,/cua,6,91,2"),
        });
        await p.getByText("Kiểm tra tệp", { exact: true }).click();
        await p.locator(".ed-import").filter({hasText:"cửa lùa"}).waitFor();
        assert.ok(await boxes.first().isDisabled());
        await boxes.nth(1).check();
        await p.getByText("Xác nhận nhập (1)").click();
        await p.locator(".ed [role=status]").filter({hasText:"Đã nhập 1 mục"}).waitFor();
        await p.locator('.ed-tabs a[href="#studio-board"]').click();
        await p.locator(".ed-tile").filter({ hasText: post.title }).click();
        await p
          .locator(".ed-detail")
          .filter({ hasText: post.noi_dung })
          .waitFor();
        await fits();
        await p.locator('.ed-tabs a[href="#studio-topics"]').click();
        await p
          .locator(".ed-grid h3")
          .filter({ hasText: post.cluster_id })
          .waitFor();
        await p.locator('.ed-tabs a[href="#studio-media"]').click();
        await p
          .locator(".ed input[type=file]")
          .setInputFiles({
            name: "thu.png",
            mimeType: "image/png",
            buffer: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXTkAAAAASUVORK5CYII=",
              "base64",
            ),
          });
        await p.locator(".ed-media").click();
        await p.locator(".ed-form input[name=title]").fill("Mẫu cửa mới");
        await p.locator(".ed-form textarea").fill("Bài viết thử");
        await snap("compose");
        await fits();
        await p.locator(".ed-form button.primary").click();
        await p
          .locator("button.ed-line")
          .filter({ hasText: "Mẫu cửa mới" })
          .click();
        await p.locator('.ed-detail img[alt="thu.png"]').waitFor();
        await p.locator('.ed a[href="#calendar"]').click();
        await p.locator(".ed-month").waitFor();
        assert.equal(await p.locator(".ed-month button").count(), 30);
        await p.locator(".ed-month button").first().click();
        await fits();
        await snap("calendar");
        await p.goto(url + "#reports-seo");
        await p
          .locator(".ed-table")
          .filter({ hasText: "từ khóa thử" })
          .waitFor();
        assert.match(await p.locator(".ed-table").innerText(), /cửa lùa/);
        await p.locator('.ed-tabs a[href="#reports-analytics"]').click();
        await p.locator(".ed-traffic").first().waitFor();
        await fits();
        assert.deepEqual(errors, []);
      });
    }
  },
);
