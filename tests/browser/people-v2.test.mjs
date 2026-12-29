import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Thông tin nhân sự · dùng hai sổ độc lập và kiểm tra thao tác trên bản tĩnh",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
      headless: true,
    });
    t.after(() => browser.close());
    const context = await browser.newContext({
      viewport: { width: 1440, height: 930 },
      locale: "vi-VN",
      serviceWorkers: "block",
    });
    await context.route(/^https?:/, (r) => r.abort());
    const errors = [];
    context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
    context.setDefaultTimeout(6500);
    const p = await context.newPage();
    const base = pathToFileURL("people.html").href + "?sample=248";
    const button = (name, root = p) =>
      root.getByRole("button", { name, exact: true });
    const click = async (name, root = p) => button(name, root).click();
    const dialog = p.locator("dialog[open]").last();
    const more = p.getByLabel("Thêm tab hồ sơ");
    const data = () =>
      p.evaluate(() =>
        JSON.parse(localStorage.getItem("vk.people.presentation.1")),
      );
    await p.goto(base);
    await p.locator(".pp-kpis").waitFor();
    await click("Chuyển ứng dụng");
    const hr = p.locator(".vk-directory [data-app=hr] strong");
    await hr.waitFor();
    assert.equal(await hr.innerText(), "Chấm công & Đơn từ");
    assert.equal(
      await p.locator(".vk-directory [data-app=hr]").getAttribute("href"),
      "hr.html",
    );
    assert.equal(
      await p.locator(".vk-directory [data-app=people] b").innerText(),
      "Thông tin nhân sự",
    );
    await p.keyboard.press("Escape");
    await p.locator(".pp-kpis button").nth(2).click();
    const rows = p.locator(".pp-list tbody tr");
    await rows.first().waitFor();
    assert.equal(await rows.count(), 8);
    await rows.first().locator(".pp-user").click();
    await click("Hợp đồng & Phụ lục", dialog);
    await p.locator(".pp-paper").waitFor();
    assert.match(await p.locator(".pp-paper").innerText(), /HD-NS00[1-8]/);
    await more.selectOption("3");
    await click("Cấp phát", dialog);
    await dialog.locator("[name=item]").fill("Áo mẫu");
    await click("Xác nhận", dialog);
    await click("Xác nhận nhận", p.locator(".pp-content"));
    await click("Xác nhận", dialog);
    await click("Thu hồi", p.locator(".pp-content"));
    await click("Xác nhận", dialog);
    await p
      .locator(".pp-content")
      .getByText(/Trả \d/)
      .waitFor();
    const book = await data();
    assert.equal(book.rev, 3);
    for (const tab of [4, 5, 6, 7, 8]) {
      await more.selectOption(String(tab));
      await p.locator(".pp-content h3").first().waitFor();
    }
    await p.keyboard.press("Escape");
    await p.locator("dialog[open]").waitFor({ state: "hidden" });
    assert.equal(await rows.count(), 8);
    await p.goto(base + "&tab=import");
    await p.getByText("Dán bảng từ Excel").click();
    await p
      .getByLabel("Bảng từ Excel")
      .fill(
        "Mã NV\tHọ tên\tBộ phận\tChức danh\tNgày vào làm\tCa làm việc\nNVTEST\tHồ sơ mẫu\tVP\tVăn phòng\t2026-01-01\tHC\nNS015\tHồ sơ trùng\tVP\tVăn phòng\t2026-01-01\tHC",
      );
    await click("Đọc bảng");
    await click("Kiểm tra dữ liệu");
    await click("Xác nhận nhập 1 dòng");
    await rows.first().waitFor();
    assert.equal((await data()).staff.length, 249);
    assert.equal(
      await p.evaluate(() => localStorage.getItem("vk.teamspace.preview.1")),
      null,
    );
    await p.goto(base + "&tab=list&view=NS015");
    await click("Sửa hồ sơ", dialog);
    const q = await context.newPage();
    await q.goto(base + "&tab=list&view=NS015");
    await click("Sửa hồ sơ", q.locator("dialog[open]").last());
    await q.locator("input[name=name]").fill("Tên đã cập nhật");
    await click("Lưu hồ sơ", q);
    await p.getByText(/Dữ liệu đã thay đổi ở tab khác/).waitFor();
    await dialog.locator("input[name=name]").fill("Tên cũ");
    await click("Lưu hồ sơ", dialog);
    await dialog.getByText(/Đã có thay đổi ở trang khác/).waitFor();
    assert.equal(
      (await data()).staff.find((x) => x.id === "NS015").name,
      "Tên đã cập nhật",
    );
    await q.close();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(base + "&tab=list&role=NS015&view=NS016");
    await dialog.getByText(/không có trong phạm vi/).waitFor();
    assert.equal(await p.locator(".pp-banner").count(), 0);
    assert.equal(await rows.count(), 1);
    assert.equal(await button("Thêm nhân viên").count(), 0);
    await p.goto(base + "&tab=list&role=NS015&view=NS015");
    await p.locator(".pp-banner").waitFor();
    assert.equal(await button("Sửa hồ sơ").count(), 0);
    for (const width of [360, 390, 430]) {
      await p.setViewportSize({ width, height: 844 });
      const name = await p.locator(".pp-banner h2").boundingBox();
      assert.ok(name.width >= width / 2, "Tên cần đủ chỗ bên cạnh ảnh");
      assert.ok(name.height <= 54, "Tên mẫu không vượt quá hai dòng");
    }
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    assert.deepEqual(errors, []);
  },
);
