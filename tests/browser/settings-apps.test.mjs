import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { sampleAccount } from "./sample-account.mjs";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Ứng dụng · kéo thả, lưu và phạm vi lịch sử ở bốn cấp",
  { timeout: 360000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    for (const width of [1280, 390])
      await t.test(String(width), async (sub) => {
        const mobile = width === 390;
        const p = await browser.newPage({
          viewport: { width, height: 880 },
          locale: "vi-VN",
          isMobile: mobile,
          hasTouch: mobile,
          serviceWorkers: "block",
        });
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message));
        p.setDefaultTimeout(18000);
        await p.route(/^https?:/, (r) => r.abort());
        const shot = async (key) => {
          if (process.env.VK_MENU_SHOTS)
            await p.screenshot({
              path:
                process.env.VK_MENU_SHOTS + "/" + key + "-" + width + ".png",
            });
        };
        sub.after(async () => {
          if (!sub.passed) {
            await shot("apps-fail");
            console.log(
              errors,
              (await p.locator("body").innerText()).slice(-1120),
            );
          }
          await p.close();
        });
        const b = (name) => p.getByRole("button", { name, exact: true });
        const nav = (id) =>
          p
            .locator('.lv-nav a[href="#roles' + (id ? "/" + id : "") + '"]')
            .click();
        const account = async (who) => {
          await p.evaluate(sampleAccount, who);
          await p.reload();
        };
        const noOver = async () =>
          assert.equal(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            true,
          );
        const store = () =>
          p.evaluate(() => localStorage.getItem("vk.settings.simulation.1"));
        const lane = (on) => p.locator('[data-lane="' + on + '"]');
        const to = async (on) => {
          const src = lane(on ? "off" : "on").locator('[data-app="sales"]');
          if (mobile) await src.getByRole("button").tap();
          else {
            await src.evaluate((e) =>
              e.scrollIntoView({ block: "center", behavior: "instant" }),
            );
            await src.dragTo(lane(on ? "on" : "off").locator("h3"), {
              sourcePosition: { x: 16, y: 24 },
            });
          }
          await lane(on ? "on" : "off")
            .locator('[data-app="sales"]')
            .waitFor();
        };
        const url = pathToFileURL("settings.html").href;
        await p.goto(url + "#roles/apps");
        await b("Thử kéo thả").click();
        const old = await store();
        await to(false);
        await p.getByText(/1 người đang hoạt động bị ảnh hưởng/).waitFor();
        await noOver();
        await shot("practice");
        await b("Lưu thay đổi").click();
        await p.locator(".lv-log summary").waitFor();
        await b("Thoát bản thử").click();
        assert.equal(old, await store());
        await account("operator");
        await b("Tạo bản riêng").click();
        await p.locator('.ab-review [name="code"]').fill("VT-CHECK");
        await b("Lưu bản riêng").click();
        await p.locator(".ab-card[draggable=true]").first().waitFor();
        const saved = await store();
        await to(false);
        assert.equal(await store(), saved);
        await to(true);
        assert.equal(await b("Lưu thay đổi").count(), 0);
        await to(false);
        await b("Hủy").click();
        assert.equal(await store(), saved);
        await nav("");
        async function link(id, code, role) {
          await p.locator(".lv-wrap th button").filter({ hasText: id }).click();
          await b("Sửa và phân bổ").click();
          const dialog = p.locator("dialog[open].lv-drawer");
          if (role)
            await dialog
              .locator("label")
              .filter({ hasText: /^Vai trò/ })
              .locator("select")
              .selectOption(role);
          await dialog.locator('select[name="profile"]').selectOption(code);
          await b("Lưu thay đổi").click();
          await dialog.waitFor({ state: "hidden" });
        }
        await link("TK-KD", "NV01", "VT-CHECK");
        await link("TK-GD", "GD");
        await nav("apps");
        await lane("on").locator('[data-app="sales"] summary').click();
        await noOver();
        await shot("apps");
        await to(false);
        await p.getByText(/1 người đang hoạt động bị ảnh hưởng/).waitFor();
        await b("Lưu thay đổi").click();
        await p.locator(".ab-review").waitFor({ state: "hidden" });
        await p.reload();
        await lane("off").locator('[data-app="sales"]').waitFor();
        await to(true);
        await b("Lưu thay đổi").click();
        await p.locator(".ab-review").waitFor({ state: "hidden" });
        await nav("changes");
        await p.locator(".lv-log summary").first().waitFor();
        await p.getByLabel("Lọc lịch sử theo cấp").selectOption("board");
        assert.equal(await p.locator(".lv-log summary").count(), 1);
        await account("sale");
        await p.locator(".ab-feed").getByText(/TK-KD/).first().waitFor();
        assert.doesNotMatch(
          await p.locator(".ab-feed").innerText(),
          /TK-VH|TK-GD/,
        );
        assert.equal(await p.locator(".lv-log").count(), 0);
        await p.goto(url + "#roles/apps");
        await lane("on").locator('[data-app="sales"]').waitFor();
        assert.equal(await p.locator(".ab-card button").count(), 0);
        await p.goto(pathToFileURL("business.html").href + "#crm-all");
        await p.goto(url + "#roles/changes");
        await p
          .locator(".ab-feed")
          .getByText("CRM Kinh doanh")
          .first()
          .waitFor();
        await account("director");
        await p.locator(".ab-chart").waitFor();
        assert.equal(await p.locator(".ab-feed,.lv-log").count(), 0);
        assert.doesNotMatch(await p.locator(".ab-pane").innerText(), /TK-/);
        await nav("");
        const download = p.waitForEvent("download");
        await p
          .locator(".lv-wrap")
          .getByRole("button", { name: "Xuất Excel", exact: true })
          .click();
        await (await download).delete();
        await nav("changes");
        await p
          .locator(".ab-chart")
          .getByText(/BLĐ · Xuất tệp/)
          .waitFor();
        await account("operator");
        await b("Sử dụng").click();
        await p.locator(".ab-feed").getByText(/TK-VH/).first().waitFor();
        await p.locator(".ab-feed").getByText(/TK-KD/).first().waitFor();
        await noOver();
        await shot("usage");
        await p.getByLabel("Lọc lịch sử theo cấp").selectOption("employee");
        assert.doesNotMatch(
          await p.locator(".ab-feed").innerText(),
          /TK-VH|TK-GD/,
        );
        assert.deepEqual(errors, []);
      });
  },
);
