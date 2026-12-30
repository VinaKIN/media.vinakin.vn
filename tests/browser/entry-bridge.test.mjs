import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Tiếp nhận theo dõi đúng nhân viên cần phân công và giữ bộ lọc khi xem hồ sơ",
  { timeout: 90000 },
  async (t) => {
    const b = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    t.after(() => b.close());
    const p = await b.newPage({
      viewport: { width: 1440, height: 930 },
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(11000);
    await p.route(/^https?:/, (r) => r.abort());
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const base =
      pathToFileURL(process.cwd() + "/people.html").href + "?sample=248";
    await p.goto(base + "&tab=import");
    const btn = (name) => p.getByRole("button", { name, exact: true }).last();
    await p.getByText("Dán bảng từ Excel").click();
    await p
      .getByLabel("Bảng từ Excel")
      .fill(
        [
          "Mã nhân viên\tHọ và tên\tKhối\tChức danh\tNgày vào làm\tCa làm việc\tChi nhánh",
          "UX-01\tNhân viên An\tVP\tTư vấn\t05/10/2026\tHC\t",
          "UX-02\tNhân viên Bình\tCT\tKỹ thuật\t06/10/2026\t\tHà Nội",
        ].join("\n"),
      );
    await btn("Đọc bảng").click();
    await btn("Kiểm tra dữ liệu").click();
    const warning = p.getByText(/1 hồ sơ mới chưa có chi nhánh/);
    await warning.waitFor();
    assert.match(await warning.innerText(), /Ghi nhận quyết định/);
    await btn("Xác nhận nhập 2 dòng").click();
    const q = p.getByLabel("Tìm nhân viên", { exact: true }).first();
    await q.fill("UX-0");
    const rows = p.locator(".pp-list tbody tr");
    await rows.filter({ hasText: "UX-02" }).waitFor();
    const needs = p.getByRole("group", { name: "Việc cần bổ sung" });
    const click = async (name) =>
      needs.getByRole("button", { name, exact: true }).click();
    assert.match(await needs.innerText(), /Đang xét 2 hồ sơ/);
    await click("Thiếu chi nhánh · 1");
    assert.equal(await rows.count(), 1);
    await rows.filter({ hasText: "UX-01" }).locator(".pp-user").click();
    await p
      .locator(".pp-banner")
      .getByText(/Chưa xác định/)
      .first()
      .waitFor();
    await btn("Sửa hồ sơ").click();
    await p.locator('select[name="branch"]:visible').waitFor();
    assert.equal(await p.locator('select[name="manager"]:visible').count(), 0);
    await p.keyboard.press("Escape");
    await btn("Ghi nhận quyết định").click();
    await p.locator('select[name="manager"]:visible').waitFor();
    await p.keyboard.press("Escape");
    await btn("Sửa hồ sơ").click();
    await p.locator('select[name="branch"]:visible').selectOption("Hà Nội");
    await btn("Lưu hồ sơ").click();
    await p.locator(".pp-banner").getByText(/Hà Nội/).first().waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".pp-banner").waitFor({ state: "hidden" });
    await needs.getByText("Thiếu chi nhánh · 0").waitFor();
    assert.equal(await rows.filter({ hasText: "UX-01" }).count(), 0);
    await click("Thiếu ca · 1");
    await rows.filter({ hasText: "UX-02" }).waitFor();
    assert.equal(await rows.count(), 1);
    await click("Thiếu quản lý · 2");
    assert.equal(await rows.count(), 2);
    await click("Thiếu quản lý · 2");
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await p.goto(base + "&tab=list&role=NS015&gap=manager");
    await p.locator(".pp-list").waitFor();
    assert.equal(await needs.count(), 0);
    assert.equal(await p.getByText(/Nhân viên An|Nhân viên Bình/).count(), 0);
    assert.deepEqual(errors, []);
  },
);
