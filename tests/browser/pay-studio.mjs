import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const web = process.argv[2];
if (web)
  assert.equal(
    web,
    "http://127.0.0.1:39964/payroll.html",
    "Chỉ ghi vào dịch vụ tạm",
  );
const base =
  (web || pathToFileURL(resolve("payroll.html")).href) + "?tab=components";
const b = await chromium.launch({
  channel: "chrome",
  headless: true,
  timeout: 100000,
});
const p = await b.newPage({
    viewport: { width: 1280, height: 880 },
    locale: "vi-VN",
  }),
  errors = [];
p.setDefaultTimeout(30000);
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message.slice(0, 200));
});
p.on("response", (r) => {
  if (r.status() >= 400)
    errors.push(new URL(r.url()).pathname + " " + r.status());
});
const btn = (name, root = p) =>
    root.getByRole("button", { name, exact: true }).first(),
  click = async (name) => btn(name).click(),
  lab = (name) => p.getByLabel(name, { exact: true }).first(),
  tab = (name) =>
    p.locator(".pa-tabs button").filter({ hasText: name }).click(),
  shot = async (n) => {
    if (process.env.PAY_SHOTS)
      await p.screenshot({
        path: resolve(process.env.PAY_SHOTS, "abc-" + n + ".png"),
      });
  };
const file = async (name) => {
  const event = p.waitForEvent("download");
  await click(name);
  const d = await event;
  return {
    name: d.suggestedFilename(),
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await readFile(await d.path()),
  };
};
const fit = async (selector, width) => {
  const issue = await p
    .locator(selector)
    .evaluateAll((list) =>
      list
        .filter((x) => x.scrollWidth > x.clientWidth + 2)
        .map((x) => [x.className, x.scrollWidth, x.clientWidth]),
    );
  assert.deepEqual(
    issue,
    [],
    width + " px " + selector + " " + JSON.stringify(issue),
  );
};
try {
  await p.goto(base);
  await btn("Mô phỏng").waitFor();
  await shot("dashboard");
  await click("Mô phỏng");
  const total = p.locator(".pa-num");
  assert.match(await total.innerText(), /••/);
  await click("Hiện số tiền");
  assert.match(await total.innerText(), /6.000.000/);
  await shot("simulation");
  for (const width of [1024, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 850 });
    await p.waitForTimeout(210);
    await fit(
      ".pay12-content,.pa-impact,.pa-view,dialog[open]>.p-scroll",
      width,
    );
    if (width === 390) await shot("phone");
  }
  await p.setViewportSize({ width: 1280, height: 900 });
  await p
    .locator(".pa-trace summary")
    .filter({ hasText: "Chấm công" })
    .first()
    .click();
  await p
    .locator(".pa-detail summary")
    .filter({ hasText: "Xem 31 ngày" })
    .first()
    .click();
  assert.equal(await p.locator(".pa-daily>div").count(), 31);
  await click("Về mức gốc");
  assert.match(await total.innerText(), /4.500.000/);
  await p.locator("#pa-rate").press("ArrowRight");
  assert.match(await total.innerText(), /4.650.000/);
  await tab("Phiếu lương mẫu");
  const rows = p.locator(".rk-statement tbody tr");
  await rows.first().waitFor();
  assert.equal(await rows.count(), 31);
  await shot("slip");
  await tab("Trợ lý");
  await click("Gợi ý công thức KPI");
  await click("Xem thử gợi ý");
  await lab("Công thức KPI thử").fill("=1/0");
  assert(await btn("Dùng thử công thức").isDisabled());
  await lab("Công thức KPI thử").fill("=DIEM_KPI*20000");
  const start = lab("Ngày hiệu lực");
  await start.fill("2027-01-01");
  assert(await btn("Dùng thử công thức").isDisabled());
  await start.fill("2026-12-01");
  await p.locator(".pa-slip-live summary").first().click();
  assert.equal(
    await p.locator(".pa-slip-live .rk-statement tbody tr").first().isVisible(),
    true,
  );
  await shot("formula");
  await click("Dùng thử công thức");
  await tab("Cảnh báo");
  await p.locator(".pa-alert").first().click();
  await click("Nhập Excel");
  const pack = await file("Tải mẫu 5 trang");
  await lab("Chọn tệp dữ liệu").setInputFiles(pack);
  const emp = lab("Mã NV dòng 3"),
    original = await emp.inputValue();
  await emp.fill(await lab("Mã NV dòng 2").inputValue());
  assert.equal(
    await p.locator('.pa-grid-scroll tr[data-bad="true"]').count(),
    2,
  );
  assert(await btn("Xem trước").isDisabled());
  await emp.fill(original);
  await p.getByLabel(/Nạp đồng thời/).check();
  await shot("import");
  await click("Xem trước");
  await click("Dùng để mô phỏng");
  await click("Hiện số tiền");
  await tab("Kế toán");
  assert((await file("Lập đề nghị kỳ sau")).buffer.length > 100);
  const exportFile = await file("Xuất bảng đối chiếu");
  await lab("Tệp đối chiếu").setInputFiles(exportFile);
  await p.getByText(/Khớp đủ 3 nhân viên/).waitFor();
  await p.locator("#pa-rate").press("ArrowRight");
  await p.getByText(/khoản chênh lệch/).waitFor();
  await click("Ẩn số tiền");
  assert(!/4[.,]650[.,]000/.test(await p.locator(".pa-impact").innerText()));
  await click("Đóng mô phỏng");
  console.log("OK · mô phỏng, 31 dòng, AI, KPI, nguồn, tệp, đối chiếu");
  await click("Thêm");
  await click("Lưu");
  assert(
    await p
      .locator("input[data-first]")
      .first()
      .evaluate((x) => document.activeElement === x),
  );
  await p.locator(".pa-formulas summary").first().click();
  const token = p.locator(".pa-formulas button").first(),
    dest = p.getByRole("combobox", { name: "Giá trị", exact: true });
  await token.dragTo(dest);
  assert.equal(await dest.inputValue(), "=" + (await token.innerText()));
  await p.reload();
  await click("Cá nhân hóa");
  await click("Nhẹ");
  await p.getByLabel(/Bảng gọn/).check();
  await lab("Tên bộ lọc hiện tại").fill("Đã lưu");
  await click("Lưu bộ lọc");
  await p.locator(".pa-choices button").first().click();
  await p.locator(".pa-choices button").first().click();
  await p.locator(".pa-pin").first().dragTo(p.locator(".pa-pin").last());
  await click("Xong");
  await p.reload();
  await p
    .locator('.p-work[data-dense="true"][data-motion="Nhẹ"] .pa-shortcuts')
    .waitFor();
  assert.equal(await p.locator(".pa-shortcuts button").count(), 3);
  await p.locator(".pa-shortcuts button").last().click();
  await p.locator(".pc12-detail").waitFor();
  await shot("detail");
  await p.keyboard.press("Escape");
  const checks = p.locator(".p-grid tbody input[type=checkbox]");
  await checks.first().check();
  await checks.nth(1).check();
  await click("Sửa hàng loạt");
  await lab("Chế độ hiển thị").selectOption("Khi khác 0");
  await click("Xem thay đổi");
  await click("Cập nhật");
  await p.locator(".p-toast").waitFor();
  await p.reload();
  await click("Lịch sử phiên bản");
  await p.locator(".pa-compare").first().waitFor();
  await shot("history");
  await click("Khôi phục thành bản nháp");
  await p.locator(".p-editor").waitFor();
  console.log("OK · cá nhân hóa, ghim, sửa hàng loạt, phục hồi bản nháp");
  await p.goto(
    (web
      ? base.replace("39964", "39965") + "&role=finance"
      : base + "&role=director") +
      "&studio=" +
      encodeURIComponent("Nguồn dữ liệu"),
  );
  await p.locator(".pa-channels").waitFor();
  assert.equal(await btn("Nhập Excel").count(), 0);
  await tab("Kế toán");
  assert.equal(await btn("Xuất bảng đối chiếu").count(), 0);
  await click("Hiện số tiền");
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await click("Quay lại bản thử");
  assert.match(await total.innerText(), /••/);
  await click("Đóng mô phỏng");
  assert.equal(await btn("Thêm").count(), 0);
  assert.deepEqual(errors, []);
  console.log("OK · quyền giám đốc");
} catch (e) {
  await shot("error");
  console.error(
    (
      await p
        .locator("dialog[open]")
        .last()
        .innerText({ timeout: 600 })
        .catch(() => "")
    ).slice(-300),
  );
  throw e;
} finally {
  await b.close();
}
