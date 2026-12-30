import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
test(
  "Q80 · tiếp nhận, tìm liên hệ, sửa và nhập lại Excel trên hồ sơ mẫu",
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
      headless: true,
    });
    t.after(() => browser.close());
    const p = await browser.newPage({
      locale: "vi-VN",
      viewport: { width: 1440, height: 920 },
    });
    p.setDefaultTimeout(6500);
    await p.route(/^https?:/, (r) => r.abort());
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const base = pathToFileURL("people.html").href + "?sample=248&tab=";
    const nav = async (tab) => {
      await p.goto(base + tab);
      await p.locator(".pp-main").waitFor();
    };
    const btn = (name) => p.getByRole("button", { name, exact: true });
    const dlg = p.locator("dialog[open]").last();
    const field = (k) => dlg.locator("[name=" + k + "]");
    const state = () =>
      p.evaluate(() =>
        JSON.parse(localStorage.getItem("vk.people.presentation.1")),
      );
    const openImport = async () => {
      await nav("import");
      await p.getByText("Dán bảng từ Excel").click();
    };
    const paste = async (s) => {
      await p.getByLabel("Bảng từ Excel").fill(s);
      await btn("Đọc bảng").click();
    };
    const snap = async (name) => {
      if (process.env.VK_INTAKE_SHOTS)
        await p.screenshot({
          path: process.env.VK_INTAKE_SHOTS + "/" + name + ".png",
          animations: "disabled",
        });
    };
    await nav("list&view=new");
    await field("phone").waitFor();
    await snap("intake-add");
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(await dlg.evaluate((el) => el.scrollWidth <= el.clientWidth));
    assert.ok(await field("workEmail").evaluate((el) => el.clientWidth > 205));
    await snap("intake-mobile-add");
    await p.setViewportSize({ width: 1440, height: 920 });
    for (const [k, v] of Object.entries({
      id: "UV-N1",
      name: "Người thử",
      title: "Chuyên viên",
      position: "Thiết kế",
      department: "Phòng mẫu",
      joined: "2026-10-15",
      phone: "123",
      workEmail: "uv@example.test",
      candidateCode: "UV-91",
      appliedPosition: "Kiến trúc",
      appliedOn: "2026-10-01",
      source: "Website",
      skills: "Thiết kế",
    }))
      await field(k).fill(v);
    await field("org").selectOption("VP");
    await field("manager").selectOption("NS001");
    await field("team").fill("Tổ thiết kế");
    await btn("Lưu hồ sơ").click();
    await dlg.getByText(/Nhập số Việt Nam/).waitFor();
    await field("phone").fill("+84 900 000 109");
    await btn("Lưu hồ sơ").click();
    await p.locator(".pp-list").waitFor();
    assert.equal(
      (await state()).directory.profiles["UV-N1"].details.phone,
      "0900000109",
    );
    for (const q of ["+84 900 000 109", "uv@example.test", "UV-91"]) {
      await p.getByLabel("Tìm nhân viên", { exact: true }).fill(q);
      assert.equal(await p.locator(".pp-list tbody tr").count(), 1);
    }
    await p.locator(".pp-user").first().click();
    await dlg.locator('a[href="mailto:uv@example.test"]').waitFor();
    await dlg.getByText("Kiến trúc", { exact: true }).waitFor();
    await dlg.getByText("Tổ thiết kế", { exact: true }).waitFor();
    await dlg.getByText("Đã cấp", { exact: true }).first().waitFor();
    await dlg.getByRole("button", { name: "Sao chép email cơ quan" }).waitFor();
    await dlg.getByRole("button", { name: "Sửa hồ sơ" }).click();
    await field("shift").selectOption("CA_KHO");
    await field("branch").selectOption("Hà Nội");
    await field("appliedOn").fill("2026-10-23");
    await btn("Lưu hồ sơ").click();
    await dlg.getByText(/Ngày ứng tuyển phải sau/).waitFor();
    await field("appliedOn").fill("2026-10-01");
    await field("experience").fill("Ba năm");
    await btn("Lưu hồ sơ").click();
    await dlg.getByText("Ba năm", { exact: true }).waitFor();
    await p.reload();
    await dlg.getByText("Ba năm", { exact: true }).waitFor();
    for (const width of [390, 768, 1280, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      await dlg.locator(".pi-summary").scrollIntoViewIfNeeded();
      const summaryWidth = await dlg
        .locator(".pi-summary")
        .evaluate(
          (el) =>
            el.clientWidth / el.parentElement.closest(".pf-grid").clientWidth,
        );
      assert.ok(
        summaryWidth > 0.95,
        "Thông tin mở rộng phải dùng đủ chiều rộng hồ sơ ở " + width,
      );
      assert.ok(await dlg.evaluate((el) => el.scrollWidth <= el.clientWidth));
      const colWidth = await dlg
        .locator(".pi-summary .pp-box")
        .first()
        .evaluate((el) => el.clientWidth);
      assert.ok(
        colWidth > 245,
        "Bề rộng khối liên hệ ở " + width + "px chỉ có " + colWidth + "px",
      );
      await snap("intake-" + width);
    }
    await p.keyboard.press("Escape");
    await p.getByLabel("Tìm nhân viên", { exact: true }).fill("UV-91");
    await btn("Bộ lọc").click();
    const gaps = p.getByLabel("Thông tin cần bổ sung", { exact: true });
    await gaps.selectOption("application");
    assert.equal(await p.locator(".pp-list tbody tr").count(), 0);
    await gaps.selectOption("emergencyPhone");
    assert.equal(await p.locator(".pp-list tbody tr").count(), 1);
    await gaps.selectOption("");
    const wait = p.waitForEvent("download");
    await btn("Xuất để cập nhật").click();
    const file = await wait;
    const buffer = await readFile(await file.path());
    await nav("import");
    await btn("Cập nhật theo mã").click();
    await p.locator(".pp-main input[type=file]").setInputFiles({
      name: "test.xlsx",
      mimeType: "application/octet-stream",
      buffer,
    });
    await btn("Kiểm tra dữ liệu").click();
    await p
      .getByLabel("Số điện thoại dòng 3", { exact: true })
      .fill("0900000110");
    await p.getByLabel("Email cơ quan dòng 3", { exact: true }).fill("");
    await btn("Xác nhận cập nhật 1 dòng").click();
    await p.locator(".pp-list").waitFor();
    const saved = await state();
    assert.equal(saved.staff.length, 249);
    assert.equal(saved.directory.profiles["UV-N1"].details.phone, "0900000110");
    assert.equal(
      saved.directory.profiles["UV-N1"].details.workEmail,
      "uv@example.test",
    );
    assert.equal(saved.directory.profiles["UV-N1"].base.branch, "Hà Nội");
    await openImport();
    await paste(
      "Mã nhân viên\tHọ và tên\tSố điện thoại\tCăn cước công dân\tĐơn vị công tác\tVị trí công việc\tNgày bắt đầu làm việc\tLoại hợp đồng\tEmail công việc\nNV02\tTên mẫu\t0900000102\t000000000000\tVP\tThiết kế\t01/12/2026\tThử việc\tnv2@example.test",
    );
    assert.equal(await btn("Kiểm tra dữ liệu").isDisabled(), true);
    assert.equal(
      await p
        .locator(".pp-main")
        .getByText("000000000000", { exact: true })
        .count(),
      0,
    );
    await snap("intake-map");
    await p.getByLabel("Tôi đồng ý bỏ qua các cột trên").check();
    await btn("Kiểm tra dữ liệu").click();
    await btn("Xác nhận nhập 1 dòng").click();
    await p.locator(".pp-list").waitFor();
    const last = await state();
    assert.equal(last.staff.length, 250);
    assert.equal(last.directory.profiles.NV02.details.contractType, "Thử việc");
    assert.equal(
      last.directory.profiles.NV02.details.workEmail,
      "nv2@example.test",
    );
    assert.ok(!JSON.stringify(last).includes("000000000000"));
    await nav("import");
    const csv =
      "Mã NV;Họ tên;Khối;Chức danh;Ngày vào làm;Ca;SĐT;Email công việc;Loại HĐ;CCCD\nNV03;Người thử;VP;Kỹ thuật;01/12/2026;HC;0900000124;nv3@example.test;Thử việc;000000000000";
    await p
      .locator(".pp-main input[type=file]")
      .setInputFiles({
        name: "test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("\ufeff" + csv),
      });
    await p.getByText(/Đã ghép 9\/10 cột nguồn/).waitFor();
    assert.equal(await btn("Kiểm tra dữ liệu").isDisabled(), true);
    await p.getByLabel("Tôi đồng ý bỏ qua các cột trên").check();
    await btn("Kiểm tra dữ liệu").click();
    await btn("Xác nhận nhập 1 dòng").evaluate((b) => {
      b.click();
      b.click();
    });
    await p.locator(".pp-list").waitFor();
    const ten = await state();
    assert.equal(ten.staff.length, 251);
    assert.equal(
      ten.directory.profiles.NV03.details.workEmail,
      "nv3@example.test",
    );
    assert.ok(!JSON.stringify(ten).includes("000000000000"));
    assert.deepEqual(errors, []);
  },
);
