import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { sampleAccount } from "./sample-account.mjs";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Thiết lập · bốn cấp, thêm, ghép hồ sơ và phân bổ",
  { timeout: 360000 },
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
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message));
        p.setDefaultTimeout(12500);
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
            await shot("failure");
            console.log(
              "errors",
              errors,
              (await p.locator("body").innerText()).slice(-900),
            );
          }
          await p.close();
        });
        const b = (name) => p.getByRole("button", { name, exact: true });
        const link = (name) =>
          p.locator(".lv-nav").getByRole("link", { name, exact: true });
        const dialog = p.locator("dialog[open].lv-drawer");
        const field = (name) => dialog.getByLabel(name, { exact: true });
        const choose = (name) =>
          dialog
            .locator("label")
            .filter({ hasText: new RegExp("^" + name) })
            .locator("select");
        const close = async () => {
          await b("Đóng bảng").click();
          await dialog.waitFor({ state: "hidden" });
        };
        const noOver = async () =>
          assert.equal(
            await p.evaluate(
              () =>
                document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
            true,
          );
        await p.goto(pathToFileURL("settings.html").href + "#roles");
        assert.equal(await p.locator('select[aria-label="Vai trò thử"]').count(), 0);
        await p.evaluate(sampleAccount, "operator");
        await p.reload();
        await b("Thêm người").waitFor();
        await noOver();
        await shot("settings");
        assert.equal(await p.locator(".lv-ranks button").count(), 4);
        await b("Thêm người").click();
        await close();
        await link("Cấp và quyền").click();
        await b("Tạo quyền").click();
        await field("Mã bộ quyền").fill("VT-CS");
        await field("Tên bộ quyền").fill("Chăm sóc khách");
        const contacts = dialog.getByRole("group", {
          name: "Khách hàng",
          exact: true,
        });
        await contacts.getByLabel("Xem", { exact: true }).check();
        assert.equal(
          await contacts.getByLabel("Xuất", { exact: true }).count(),
          0,
        );
        await contacts.getByLabel("Khách mới", { exact: true }).uncheck();
        await shot("role");
        await b("Lưu bộ quyền").click();
        await dialog.waitFor({ state: "hidden" });
        await link("Người dùng").click();
        await b("Thêm người").click();
        await field("Mã tài khoản").fill("TK-01");
        await field("Họ và tên").fill("Người thử");
        await field("Email mẫu").fill("new@example.test");
        await choose("Phòng ban chính").selectOption("CT");
        await choose("Quản lý trực tiếp").selectOption("TK-GD");
        await choose("Vai trò").selectOption("VT-CS");
        await shot("add");
        await b("Lưu người dùng").click();
        await dialog.waitFor({ state: "hidden" });
        const user = p
          .locator(".lv-wrap th button")
          .filter({ hasText: "TK-01" });
        await user.click();
        assert.match(await dialog.innerText(), /Hồ sơ được giao/);
        assert.doesNotMatch(await dialog.innerText(), /Khách mới/);
        await close();
        await b("Thêm người").click();
        await choose("Hồ sơ nhân sự").selectOption({ index: 1 });
        assert.ok(await field("Họ và tên").inputValue());
        await field("Mã tài khoản").fill("TK-02");
        await field("Email mẫu").fill("new@example.test");
        await choose("Phòng ban chính").selectOption("CT");
        await choose("Vai trò").selectOption("VT-SALE");
        await b("Lưu người dùng").click();
        await dialog
          .locator('[role="alert"]')
          .filter({ hasText: "đã có" })
          .waitFor();
        await field("Email mẫu").fill("other@example.test");
        await b("Lưu người dùng").click();
        await dialog.waitFor({ state: "hidden" });
        for (const id of ["TK-01", "TK-02"])
          await p
            .locator(".lv-wrap tr")
            .filter({ hasText: id })
            .getByRole("checkbox")
            .check();
        await b("Phân bổ (2)").click();
        await choose("Phòng ban chính").selectOption("VP");
        await choose("Cấp quyền").selectOption("department");
        await choose("Vai trò").selectOption("VT-MANAGER");
        await b("Xác nhận phân bổ").click();
        await dialog.waitFor({ state: "hidden" });
        await p.reload();
        await user.click();
        assert.match(await dialog.innerText(), /Đội phụ trách/);
        await b("Sửa và phân bổ").click();
        await field("Họ và tên").fill("Chưa lưu");
        await b("Đóng bảng").click();
        await b("Bỏ thay đổi").click();
        await link("Lịch sử").click();
        await p.locator(".lv-log summary").first().waitFor();
        assert.equal(await p.locator(".lv-log summary").count(), 5);
        await p.locator(".lv-log summary").first().click();
        await noOver();
        await link("Người dùng").click();
        await p.evaluate(sampleAccount, "director");
        await p.reload();
        await p.locator(".lv-ranks").waitFor();
        assert.equal(await b("Thêm người").count(), 0);
        await noOver();
        assert.deepEqual(errors, []);
      });
    }
  },
);
