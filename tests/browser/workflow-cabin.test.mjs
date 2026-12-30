import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
const { chromium } = createRequire(import.meta.url)(
  process.env.VK_PLAYWRIGHT || "playwright-core",
);
const address =
  (process.env.VK_WORKFLOW_BASE
    ? new URL("/workflow", process.env.VK_WORKFLOW_BASE).href
    : pathToFileURL(resolve("workflow.html")).href) + "?studio=map";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const click = (page, name) => button(page, name).first().click();
const visit = async (p, url = address) => {
  p.setDefaultTimeout(10500);
  await p.goto(url);
  await p.locator(".bp-main h1").waitFor();
};
test(
  "CABIN TẮM · chuyển và trả phiếu, nháp, tải tệp, menu, báo cáo và vai trò",
  { timeout: 105000 },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    const p = await (
      await browser.newContext({
        viewport: { width: 1440, height: 860 },
        reducedMotion: "reduce",
      })
    ).newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const shot = async (name) => {
      if (process.env.BP_SHOTS)
        await p.screenshot({
          path: resolve(process.env.BP_SHOTS, name + ".png"),
        });
    };
    const modal = p.locator(".bp-dialog");
    const action = (name) => click(p, name);
    const dismiss = () => modal.waitFor({ state: "detached" });
    const card = (id) => p.locator(".bp-card").filter({ hasText: id });
    const columns = p.locator(".bp-column");
    const check = async (id, i) =>
      columns
        .nth(i)
        .locator(".bp-card")
        .filter({ hasText: id })
        .waitFor({ state: "attached" });
    await visit(p);
    assert.equal(await columns.count(), 13);
    assert.equal(await p.locator(".bp-card").count(), 22);
    await shot("cabDesktop");
    await action("Thao tác quy trình");
    assert.equal(await p.locator(".bp-pop>button").count(), 10);
    await action("Nhập & xuất Excel");
    assert.equal(await p.locator(".bp-fly button").count(), 9);
    await shot("cabMenu");
    await action("Xuất nhiệm vụ ra Excel");
    const event = p.waitForEvent("download");
    await click(modal, "Tải Excel");
    const file = await (await event).path();
    await action("Thao tác quy trình");
    await action("Nhập & xuất Excel");
    await action("Nhập nhiều nhiệm vụ từ file Excel");
    await modal.locator("input[type=file]").setInputFiles({
      name: "cabin.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: await (await import("node:fs/promises")).readFile(file),
    });
    await modal.getByText(/22 dòng/).waitFor();
    await p.keyboard.press("Escape");
    if (await modal.getByText("Bỏ thay đổi chưa lưu?").count())
      await click(modal, "Bỏ thay đổi");
    await dismiss();
    await p.getByLabel("Tìm nhiệm vụ", { exact: true }).fill("CT-001");
    assert.equal(await p.locator(".bp-card").count(), 1);
    await p.locator(".bp-count").click();
    const other = await p.context().newPage();
    await visit(other);
    await p.bringToFront();
    await card("CT-001").dragTo(columns.nth(2));
    await modal.getByText(/Chỉ chuyển/).waitFor();
    await p.keyboard.press("Escape");
    await check("CT-001", 0);
    await card("CT-001").dragTo(columns.nth(1));
    await click(modal, "Xác nhận chuyển");
    await dismiss();
    await check("CT-001", 1);
    await click(other, "Đánh dấu quan trọng");
    await other
      .locator(".bp-toast")
      .getByText(/thẻ khác/)
      .waitFor();
    await other.close();
    await p.reload();
    await check("CT-001", 1);
    await card("CT-001").click();
    await action("Thao tác nhiệm vụ");
    await action("Chuyển về giai đoạn trước");
    await click(modal, "Xác nhận chuyển");
    await modal.getByRole("alert").waitFor();
    await modal.locator("textarea").last().fill("Cần khảo sát lại");
    await click(modal, "Xác nhận chuyển");
    await dismiss();
    await action("Quay lại");
    await check("CT-001", 0);
    await card("CT-003").click();
    await p.locator(".bp-detail input[type=checkbox]").last().click();
    await p.locator(".bp-detail input[type=checkbox]:checked").nth(1).waitFor();
    await action("Chuyển bước");
    await click(modal, "Xác nhận chuyển");
    await modal.getByText(/Cần bổ sung/).waitFor();
    await modal.locator("input[type=file]").setInputFiles({
      name: "test.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("ban ve"),
    });
    await modal.locator("select").last().selectOption({ index: 1 });
    await click(modal, "Xác nhận chuyển");
    await dismiss();
    await p.reload();
    await p.locator(".bp-detail").getByText("test.txt").waitFor();
    await shot("cabDetail");
    await action("Quay lại");
    await check("CT-003", 3);
    await action("Tạo nhiệm vụ");
    await modal.getByLabel("Tên nhiệm vụ").fill("Bản thử nhập mới");
    await click(modal, "Lưu nháp");
    await dismiss();
    await action("Bản thử nhập mới");
    await click(modal, "Tạo nhiệm vụ");
    await modal.getByText(/Cần bổ sung Sales/).waitFor();
    await modal.getByLabel("Sales").fill("Nhóm thử");
    for (const name of [
      "Số báo giá",
      "Chu kì",
      "Báo giá của khách",
      "Bản vẽ của khách",
    ])
      await modal.getByLabel(name).selectOption({ index: 1 });
    await modal.getByLabel("Thông tin sản phẩm").selectOption("GERTIO");
    await modal.getByLabel("Diện tích").fill("6,5");
    await modal.getByLabel("Thông tin khách hàng").fill("Căn thử");
    await click(modal, "Tạo nhiệm vụ");
    await dismiss();
    await action("Quay lại");
    assert.equal(await p.locator(".bp-card").count(), 23);
    for (const tab of [
      "Danh sách",
      "Trường tuỳ chỉnh",
      "Mẫu in",
      "Cài đặt",
      "Báo cáo",
    ]) {
      await click(p.locator(".bp-tabs"), tab);
      await p.locator(".bp-page").waitFor();
    }
    for (const item of [
      "Theo giai đoạn",
      "Người thực thi từng giai đoạn",
      "Người nhận của quy trình",
      "Dashboard",
      "Tổng quan",
    ])
      await click(p.locator(".bp-page"), item);
    await shot("cabReports");
    await action("Dạng bảng");
    await p.setViewportSize({ width: 390, height: 824 });
    await shot("cabPhone");
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await action("Thao tác quy trình");
    await action("Chỉnh sửa nâng cao");
    await action("Quản lý nhãn quy trình");
    await p.keyboard.press("Escape");
    await visit(p, address + "&role=director");
    assert.equal(await button(p, "Tạo nhiệm vụ").count(), 0);
    await card("CT-001").click();
    assert.equal(await button(p, "Chuyển bước").count(), 0);
    await visit(p);
    await p.locator(".gw-sections select").selectOption("studio");
    await p.locator(".aw .hero").waitFor();
    await p.locator(".gw-sections select").selectOption("process");
    await card("CT-001").waitFor();
    assert.deepEqual(errors, []);
    await p.setViewportSize({ width: 1280, height: 800 });
    await action("Cuộn phải");
    await p.waitForFunction(
      () => document.querySelector(".bp-board").scrollLeft > 0,
    );
    await action("Cuộn trái");
    await p.waitForFunction(
      () => document.querySelector(".bp-board").scrollLeft === 0,
    );
    await action("Tùy chọn · 2. Kiểm tra ban đầu");
    await action("Quản lý tùy chọn kéo ngược");
    await modal.locator("select").selectOption({ index: 0 });
    await click(modal, "Cập nhật");
    await dismiss();
    await action("Thao tác quy trình");
    await action("Nhân bản quy trình");
    await modal.getByLabel("Tên quy trình").fill("Lắp đặt thử");
    await click(modal, "Cập nhật");
    await dismiss();
    await p.locator(".bp-name").getByText("Lắp đặt thử").waitFor();
    assert.equal(await p.locator(".bp-card").count(), 0);
    assert.equal(await columns.count(), 13);
    await click(p.locator(".bp-side"), "CABIN TẮM");
    await action("Thao tác quy trình");
    await action("Chỉnh sửa nâng cao");
    await action("Cài đặt chuyển tiếp quy trình");
    await modal.getByLabel("Lắp đặt thử").check();
    await click(modal, "Cập nhật");
    await dismiss();
    await card("CT-001").click();
    await action("Thao tác nhiệm vụ");
    await action("Chuyển tiếp");
    await action("Chuyển tiếp đến quy trình khác");
    await modal.locator("select").selectOption({ label: "Lắp đặt thử" });
    await click(modal, "Xác nhận");
    await dismiss();
    await click(p.locator(".bp-side"), "Lắp đặt thử");
    await action("Danh sách nháp");
    await p
      .locator(".bp-grid")
      .getByText(/Cabin kính góc/)
      .waitFor();
    await click(p.locator(".bp-side"), "CABIN TẮM");
    await check("CT-001", 0);
    await action("Thao tác quy trình");
    await action("Đóng quy trình");
    await click(modal, "Cập nhật");
    await dismiss();
    assert.equal(await button(p, "Tạo nhiệm vụ").count(), 0);
    await action("Thao tác quy trình");
    await action("Mở lại quy trình");
    await click(modal, "Cập nhật");
    await dismiss();
    for (const width of [768, 390, 1440]) {
      await p.setViewportSize({ width, height: 820 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.goto(address.replace("studio=map", "studio=diagram"));
    await p.locator(".aw").waitFor();
    await p.locator(".aw .board.box .canvas .tree").waitFor();
    await p.locator(".aw").getByText("Tạo sơ đồ", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  },
);
