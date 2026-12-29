import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  timeout: 110000,
});
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 850 },
  locale: "vi-VN",
  reducedMotion: "reduce",
});
const p = await ctx.newPage(),
  errors = [];
const url = process.argv[2] || pathToFileURL(resolve("payroll.html")).href;
const base = url + "?tab=components";
const btn = (label, parent = p) =>
  parent.getByRole("button", { name: label, exact: true }).first();
const dialog = p.locator("dialog[open]").last();
const shot = async (name) => {
  if (process.env.PAY_SHOTS)
    await p.screenshot({
      path: resolve(process.env.PAY_SHOTS, "tp12-" + name + ".png"),
    });
};
p.setDefaultTimeout(35000);
p.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
p.on("response", (r) => {
  if (r.status() >= 400)
    errors.push(r.status() + " " + new URL(r.url()).pathname);
});
try {
  await p.goto(base);
  await p.locator(".p-work .p-pages").waitFor();
  for (const width of [1280, 1024, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 850 });
    await p.waitForTimeout(200);
    await shot(width);
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          document.querySelector(".pay12-content").scrollWidth <=
            document.querySelector(".pay12-content").clientWidth + 1,
      ),
      "Tràn trang " + width,
    );
    assert.match(await p.locator(".p-pages").first().innerText(), /202/);
  }
  await btn("Trang sau").click();
  assert.match(await p.locator(".p-pages").first().innerText(), /26 - 50/);
  await btn("Trang đầu").click();
  await btn("Dữ liệu tính lương").focus();
  await p.keyboard.press("ArrowRight");
  await p.getByRole("link", { name: "Chấm công", exact: true }).waitFor();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+k");
  await dialog.getByRole("searchbox").fill("cham cong");
  assert.equal(await dialog.getByRole("link").first().innerText(), "Chấm công");
  await p.keyboard.press("Escape");
  await btn("Thiết lập").click();
  assert.equal(await dialog.getByRole("link").count(), 8);
  await p.keyboard.press("Escape");
  await btn("Giao diện tối").click();
  await shot("night");
  await btn("Giao diện sáng").click();
  console.log("OK · 5 cỡ, 202 dòng, phân trang, bàn phím, menu, sáng và tối");
  if (process.env.PAY_EDIT === "1") {
    assert(
      url.startsWith("file:") || url === "http://127.0.0.1:39964/payroll.html",
      "Chỉ thao tác trên bản thử tạm.",
    );
    const box = (name) => dialog.getByRole("combobox", { name, exact: true });
    const closeDialog = () =>
      p.locator("dialog[open]").first().waitFor({ state: "detached" });
    const click = async (name) => btn(name, dialog).click();
    const row = (code) =>
      p
        .locator(".p-grid tbody tr")
        .filter({ has: p.getByRole("button", { name: code, exact: true }) })
        .first();
    const search = p.getByLabel("Tìm thành phần", { exact: true });
    const name = dialog.locator("[data-first]").first(),
      code = dialog.getByPlaceholder("Nhập mã viết liền");
    await p.setViewportSize({ width: 1024, height: 768 });
    await btn("Thêm").click();
    await name.waitFor();
    assert.equal(
      await name.evaluate((e) => e === document.activeElement),
      true,
    );
    await click("Lưu");
    assert.equal(
      await dialog.getByText("Không được để trống", { exact: true }).count(),
      2,
    );
    await name.fill("Khoản thử UI");
    assert.equal(await code.inputValue(), "KHOAN_THU_UI");
    await box("Tính chất *").selectOption({ label: "Khác" });
    assert.equal(await box("Định mức").count(), 0);
    await box("Kiểu giá trị").selectOption({ label: "Ngày" });
    assert.equal(
      await dialog
        .getByText("Tự động cộng tổng giá trị của các nhân viên")
        .count(),
      0,
    );
    await box("Tính chất *").selectOption({ label: "Thu nhập" });
    assert(await box("Kiểu giá trị").isDisabled());
    assert.equal(await box("Kiểu giá trị").inputValue(), "Tiền tệ");
    await dialog.getByLabel("Miễn thuế một phần").check();
    await box("Phần miễn thuế").fill("=5");
    assert(await box("Phần chịu thuế").isDisabled());
    await box("Giá trị").fill("=luong co ban");
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("ArrowUp");
    await p.keyboard.press("Tab");
    assert.equal(await box("Giá trị").inputValue(), "=LUONG_CO_BAN");
    await box("Giá trị").fill("=10+8");
    await box("Định mức").fill("=12");
    await shot("editor");
    await click("Hủy bỏ");
    await click("Ở lại");
    await click("Lưu và thêm");
    await row("KHOAN_THU_UI").waitFor({ state: "attached" });
    await name.waitFor();
    assert.equal(await name.inputValue(), "");
    await click("Hủy bỏ");
    await closeDialog();
    console.log(
      "OK · bắt buộc, mã, tính chất, thuế, công thức, thoát, lưu và thêm",
    );
    await row("KHOAN_THU_UI").click();
    await click("Sửa nhanh đơn vị");
    await dialog.getByLabel("Văn phòng").check();
    await click("Lưu");
    await closeDialog();
    await row("KHOAN_THU_UI").click();
    await click("Sửa");
    await dialog.getByLabel("Tên tiếng Anh", { exact: true }).fill("UI test");
    await click("Lưu");
    await closeDialog();
    await p.reload();
    await row("KHOAN_THU_UI").click();
    await shot("detail");
    await dialog.getByText("UI test", { exact: true }).waitFor();
    await dialog.getByText("Văn phòng", { exact: true }).waitFor();
    await dialog.locator("summary").click();
    await click("Nhân bản");
    assert.equal(await code.inputValue(), "");
    await code.fill("PC_BAN_SAO");
    await click("Lưu");
    await closeDialog();
    await btn("Lọc Mã thành phần").click();
    const pop = p.locator(".p-popover");
    assert(await btn("Áp dụng", pop).isDisabled());
    await pop.getByPlaceholder("Nhập giá trị").fill("PC_BAN_SAO");
    await shot("filter");
    await btn("Áp dụng", pop).click();
    await row("PC_BAN_SAO").waitFor();
    assert.equal(await p.locator(".p-grid tbody tr").count(), 1);
    await btn("Bỏ lọc").click();
    await search.fill("pc ban sao");
    await row("PC_BAN_SAO").getByRole("checkbox").check();
    const batch = p.locator(".p-batch");
    const download = p.waitForEvent("download");
    await btn("Xuất khẩu", batch).click();
    assert((await download).suggestedFilename().endsWith(".xlsx"));
    await btn("Ngừng theo dõi", batch).click();
    await click("Ngừng theo dõi");
    await closeDialog();
    await btn("Trạng thái").click();
    await btn("Ngừng theo dõi", p.locator(".p-select")).click();
    await row("PC_BAN_SAO").waitFor();
    await row("PC_BAN_SAO").hover();
    await btn("Xóa PC_BAN_SAO", row("PC_BAN_SAO")).click();
    await click("Xóa");
    await closeDialog();
    await p.getByText("Không có kết quả", { exact: true }).waitFor();
    await btn("Bỏ lọc").first().click();
    await btn("Thùng rác").click();
    await row("PC_BAN_SAO").waitFor();
    await btn("Thành phần lương", p.locator(".p-title")).click();
    console.log(
      "OK · sửa nhanh, lưu lại, chi tiết, nhân bản, lọc, Excel, dừng, xóa mềm",
    );
    await btn("Tùy chỉnh cột").click();
    await dialog.getByLabel("Tìm cột").fill("tiếng Anh");
    await dialog.locator(".p-col-item input[type=checkbox]").first().check();
    await click("Lưu");
    await p.reload();
    await p.locator("th").getByText("Tên tiếng Anh", { exact: true }).waitFor();
    await btn("Bộ lọc").click();
    await p.locator(".p-filter").getByLabel("Tìm trường lọc").fill("loai");
    await shot("panel");
    await btn("Đóng bộ lọc").click();
    await btn("Danh mục của hệ thống").click();
    assert.equal(await p.locator(".p-grid thead th").count(), 8);
    await btn("Thành phần lương", p.locator(".p-title")).click();
    await btn("Cách thêm").click();
    await btn("Chọn từ danh mục của hệ thống").click();
    await dialog.locator("table").waitFor();
    await shot("picker");
    assert.equal(await dialog.locator("tbody tr").count(), 2);
    assert(await btn("Đồng ý", dialog).isDisabled());
    await dialog.getByLabel("Chọn TONG_LUONG_NAM").check();
    await click("Đồng ý");
    await closeDialog();
    await row("TONG_LUONG_NAM").waitFor();
    await row("BHXH").click();
    await click("Sửa");
    assert(await code.isDisabled());
    assert(await box("Tính chất *").isDisabled());
    await click("Hủy bỏ");
    await closeDialog();
    await p.goto(
      url.startsWith("file:")
        ? base + "&role=director"
        : base.replace("39964", "39965") + "&role=finance",
    );
    await p.locator(".p-work .p-pages").waitFor();
    assert.equal(await btn("Thêm").count(), 0);
    if (!url.startsWith("file:")) await row("TONG_LUONG_NAM").waitFor();
    console.log(
      "OK · cột, lọc, danh mục hệ thống, khóa mã gốc và quyền chỉ xem",
    );
  }
  assert.deepEqual(errors, []);
} catch (e) {
  await shot("error");
  console.log(errors);
  throw e;
} finally {
  await browser.close();
}
